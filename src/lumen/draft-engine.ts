import { MAX_POWER_SCORE, MIN_POWER_SCORE } from "../cards/power-harmonizer.ts";
import { evaluatePack } from "../domain/coaching/dynamic-score.ts";
import { missingColors, readPoolColors } from "../domain/coaching/graded-colors.ts";
import {
  findPackCalibration,
  PACK_EVALUATION_VERSION,
  type PackCalibration,
} from "../domain/coaching/pack-calibration.ts";
import type {
  CardEvaluation,
  CardEvaluationInput,
  DeckSynergyArchetypeProfile,
  MtGColor,
} from "../domain/coaching/types.ts";

/** Version of the messages exchanged with Lumen (specs/027-moteur-draft-commun/contracts). */
const CONTRACT_VERSION = 1;
const MAX_ITEMS = 100;
const MAX_CARDS = 500;
/** Lumen grades from 0 to 10; a straight conversion keeps its best cards apart. */
const MAX_NOTE = 10;
const POINTS_PER_NOTE = (MAX_POWER_SCORE - MIN_POWER_SCORE) / MAX_NOTE;
/** An archetype is a plan from two cards of the pool worth three points: a key card counts for three. */
const PLAN_CARDS = 2;
const PLAN_POINTS = 3;

export type DraftEngineErrorCode =
  "INVALID_REQUEST" | "UNKNOWN_CALIBRATION" | "UNKNOWN_GUIDE" | "UNSUPPORTED_VERSION";

export class DraftEngineError extends Error {
  readonly code: DraftEngineErrorCode;
  constructor(code: DraftEngineErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

/** The part of an Arena cube guide the ranking needs. */
export interface CubeGuide {
  readonly archetypes: readonly {
    readonly id: string;
    readonly name: string;
    readonly key: Readonly<Record<string, string>>;
    readonly support: readonly string[];
  }[];
}

export interface DraftReason {
  /** `other` holds what the calibration or the end of the scale adds or removes. */
  readonly code: "color" | "fixing" | "curve" | "plan" | "other";
  readonly value: number;
  readonly role?: "key" | "support";
}

export interface RankedCard {
  readonly id: number;
  readonly raw: number;
  readonly score: number;
  readonly missing: readonly MtGColor[];
  readonly reasons: readonly DraftReason[];
}

export interface DraftSituation {
  readonly deck: { readonly colors: readonly MtGColor[]; readonly playable: readonly number[] };
  readonly ranked: readonly RankedCard[];
}

export interface DraftEngineResponse {
  readonly v: typeof CONTRACT_VERSION;
  readonly id: string;
  readonly engine: string;
  readonly calibration: string;
  readonly items: readonly DraftSituation[];
}

type Fields = Readonly<Record<string, unknown>>;

function refuse(message: string): never {
  throw new DraftEngineError("INVALID_REQUEST", message);
}

function readFields(value: unknown, what: string): Fields {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    refuse(`${what} : objet attendu`);
  return value as Fields;
}

function readList(value: unknown, what: string, max: number): readonly unknown[] {
  if (!Array.isArray(value) || value.length > max)
    refuse(`${what} : liste de ${String(max)} éléments au plus attendue`);
  return value as readonly unknown[];
}

function readNumber(value: unknown, what: string, min: number, max: number): number {
  if (typeof value !== "number" || !(value >= min && value <= max))
    refuse(`${what} hors de ${String(min)} à ${String(max)}`);
  return value;
}

function readColors(value: unknown, what: string): readonly MtGColor[] {
  const colors = readList(value, what, 5);
  if (!colors.every((color) => typeof color === "string" && /^[WUBRG]$/u.test(color)))
    refuse(`${what} : couleurs parmi W, U, B, R et G attendues`);
  return colors as readonly MtGColor[];
}

/** Front face, without case or typographic apostrophes, as in Lumen's `normalized`. */
function cardKey(name: string): string {
  return (name.split(" // ")[0] ?? name)
    .normalize("NFKC")
    .replaceAll("’", "'")
    .toLowerCase()
    .trim();
}

function toScore(note: number): number {
  return MIN_POWER_SCORE + note * POINTS_PER_NOTE;
}

function toNote(score: number): number {
  return (score - MIN_POWER_SCORE) / POINTS_PER_NOTE;
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function readCard(value: unknown): CardEvaluationInput {
  const card = readFields(value, "carte");
  if (typeof card.name !== "string" || card.name === "") refuse("carte sans nom");
  if (typeof card.manaCost !== "string") refuse("coût de mana absent");
  if (typeof card.land !== "boolean") refuse("land : vrai ou faux attendu");
  return {
    id: String(readNumber(card.id, "identifiant de carte", 1, Number.MAX_SAFE_INTEGER)),
    name: card.name,
    // Lumen only knows names: they stand for the identity the archetype profile matches on.
    oracleId: cardKey(card.name),
    staticScore: toScore(readNumber(card.note, "note", 0, MAX_NOTE)),
    cmc: readNumber(card.cmc, "coût converti", 0, 1000),
    manaCost: card.manaCost,
    colors: readColors(card.colors, "couleurs"),
    producesColors: readColors(card.produces, "couleurs produites"),
    isLand: card.land,
  };
}

function toArchetypes(guide: CubeGuide): readonly DeckSynergyArchetypeProfile[] {
  return guide.archetypes.map(({ id, name, key, support }) => ({
    id,
    name,
    keyCards: [],
    supportCards: [],
    affinities: [
      ...Object.keys(key).map((card) => ({ card, strength: "key" as const })),
      ...support.map((card) => ({ card, strength: "support" as const })),
    ].map(({ card, strength }) => ({
      oracleId: cardKey(card),
      name: card,
      strength,
      roles: [],
      families: [],
      evidence: [],
      confidence: "A" as const,
    })),
  }));
}

/** The archetype closest to the pool, or none while a single card points to it. */
function findPlan(
  archetypes: readonly DeckSynergyArchetypeProfile[],
  pool: readonly CardEvaluationInput[],
): DeckSynergyArchetypeProfile | undefined {
  let best: { readonly plan: DeckSynergyArchetypeProfile; readonly points: number } | undefined;
  for (const plan of archetypes) {
    const strengths = new Map(plan.affinities?.map((card) => [card.oracleId, card.strength]));
    const owned = pool.flatMap((card) => strengths.get(card.oracleId ?? "") ?? []);
    const points = owned.reduce((sum, strength) => sum + (strength === "key" ? 3 : 1), 0);
    if (owned.length >= PLAN_CARDS && points >= PLAN_POINTS && points > (best?.points ?? 0))
      best = { plan, points };
  }
  return best?.plan;
}

function explain({ breakdown, staticScore }: CardEvaluation): readonly DraftReason[] {
  const color = -breakdown.colorPenalty;
  const plan = breakdown.archetypeSynergyBonus ?? 0;
  const named = color + breakdown.manaFixingBonus + breakdown.curveBonus + plan;
  const other = breakdown.rawDynamicScore - staticScore - named;
  const strength = breakdown.archetypeMatches?.[0]?.strength;
  const reasons: readonly (readonly [DraftReason["code"], number])[] = [
    ["color", color],
    ["fixing", breakdown.manaFixingBonus],
    ["curve", breakdown.curveBonus],
    ["plan", plan],
    // The breakdown is rounded to a tenth: a smaller gap is not a reason.
    ["other", Math.abs(other) > 0.1 ? other : 0],
  ];
  return reasons
    .filter(([, points]) => points !== 0)
    .map(([code, points]) => ({
      code,
      value: round(points / POINTS_PER_NOTE),
      ...(code === "plan" && strength ? { role: strength } : {}),
    }))
    .sort((left, right) => Math.abs(right.value) - Math.abs(left.value));
}

function assess(
  value: unknown,
  calibration: PackCalibration,
  archetypes: readonly DeckSynergyArchetypeProfile[],
): DraftSituation {
  const item = readFields(value, "situation");
  const offered = readList(item.offered, "booster", MAX_CARDS).map(readCard);
  const pool = readList(item.pool, "pool", MAX_CARDS).map(readCard);
  const isDraft = item.pack !== null || item.pick !== null;
  const pack = isDraft ? readNumber(item.pack, "numéro de booster", 1, 10) : 3;
  const pick = isDraft ? readNumber(item.pick, "numéro de choix", 1, 30) : 15;
  const deck = readPoolColors(pool);
  const plan = findPlan(archetypes, pool);
  const evaluated = evaluatePack({
    // Without a pool there is no deck to judge a card against, whatever the pick.
    packNumber: pool.length === 0 ? 1 : pack,
    pickNumber: pool.length === 0 ? 1 : pick,
    // Two copies share an Arena id: their position tells them apart.
    offeredCards: offered.map((card, index) => ({ ...card, id: String(index) })),
    priorPool: pool,
    calibration,
    synergyProfile: plan ? { archetypes: [plan] } : undefined,
  });
  const ranked = evaluated
    .map((evaluation) => ({ evaluation, position: Number(evaluation.id) }))
    .sort(
      (left, right) =>
        right.evaluation.breakdown.rawDynamicScore - left.evaluation.breakdown.rawDynamicScore ||
        right.evaluation.staticScore - left.evaluation.staticScore ||
        left.position - right.position,
    )
    .flatMap(({ evaluation, position }) => {
      const card = offered[position];
      if (!card) return [];
      return {
        id: Number(card.id),
        raw: round(toNote(evaluation.staticScore)),
        score: round(toNote(evaluation.breakdown.rawDynamicScore)),
        missing: deck.colors.length === 0 ? [] : missingColors(card, deck.colors),
        reasons: explain(evaluation),
      };
    });
  return {
    deck: { colors: deck.colors, playable: deck.playable.map(({ id }) => Number(id)) },
    ranked,
  };
}

/** Ranks boosters for Lumen with the site's engine. Pure: guides are handed in, already read. */
export function answerDraftRequest(
  input: unknown,
  findGuide: (key: string) => CubeGuide | undefined,
): DraftEngineResponse {
  const request = readFields(input, "demande");
  if (request.v !== CONTRACT_VERSION)
    throw new DraftEngineError("UNSUPPORTED_VERSION", "version de message inconnue");
  if (typeof request.id !== "string" || request.id === "") refuse("identifiant de demande absent");
  const calibration =
    typeof request.calibration === "string" ? findPackCalibration(request.calibration) : undefined;
  if (!calibration) throw new DraftEngineError("UNKNOWN_CALIBRATION", "calibration inconnue");
  let archetypes: readonly DeckSynergyArchetypeProfile[] = [];
  if (request.guide !== undefined) {
    const guide = typeof request.guide === "string" ? findGuide(request.guide) : undefined;
    if (!guide) throw new DraftEngineError("UNKNOWN_GUIDE", "fiche de cube inconnue");
    archetypes = toArchetypes(guide);
  }
  return {
    v: CONTRACT_VERSION,
    id: request.id,
    engine: PACK_EVALUATION_VERSION,
    calibration: calibration.id,
    items: readList(request.items, "situations", MAX_ITEMS).map((item) =>
      assess(item, calibration, archetypes),
    ),
  };
}

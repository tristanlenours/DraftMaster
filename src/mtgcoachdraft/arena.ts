import links from "./links.json" with { type: "json" };
import { MAX_POWER_SCORE, MIN_POWER_SCORE } from "../cards/power-harmonizer.ts";
import {
  analyzeDraftMindset,
  type DraftMindsetAnalysis,
} from "../domain/coaching/draft-mindset.ts";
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
  readonly label: string;
  readonly role?: "key" | "support";
}

export interface RankedCard {
  readonly id: number;
  readonly raw: number;
  readonly score: number;
  readonly missing: readonly MtGColor[];
  readonly why: string;
  readonly detail?: string;
  readonly reasons: readonly DraftReason[];
}

export interface DraftSituation {
  readonly plan?: {
    readonly id: string;
    readonly name: string;
    readonly keys: readonly number[];
    readonly support: readonly number[];
  };
  readonly deck: { readonly colors: readonly MtGColor[]; readonly playable: readonly number[] };
  readonly ranked: readonly RankedCard[];
  readonly mindset?: DraftMindsetAnalysis | undefined;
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

type ArenaCard = CardEvaluationInput & {
  readonly display: string;
  readonly tags: readonly string[];
  readonly tactics: Pick<CardEvaluationInput, "roles" | "types" | "oracleText">;
};
/** Keep optional tactical facts separate from the existing numeric calibration. */
function tacticalCard(card: ArenaCard): CardEvaluationInput {
  return { ...card, ...card.tactics };
}
function readCard(value: unknown): ArenaCard {
  const card = readFields(value, "carte");
  if (typeof card.name !== "string" || card.name === "") refuse("carte sans nom");
  if (typeof card.manaCost !== "string") refuse("coût de mana absent");
  if (typeof card.land !== "boolean") refuse("land : vrai ou faux attendu");
  return {
    id: String(readNumber(card.id, "identifiant de carte", 1, Number.MAX_SAFE_INTEGER)),
    name: card.name,
    tactics: {
      roles: card.removal === true ? ["removal"] : [],
      types: typeof card.creature === "boolean" ? [card.creature ? "Creature" : "Noncreature"] : [],
      oracleText: typeof card.rules === "string" ? card.rules : "",
    },
    display: typeof card.display === "string" ? card.display : card.name,
    tags: readList(card.tags ?? [], "tags", 100).filter(
      (tag): tag is string => typeof tag === "string",
    ),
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
) {
  let best:
    | {
        readonly profile: DeckSynergyArchetypeProfile;
        readonly points: number;
        readonly view: NonNullable<DraftSituation["plan"]>;
      }
    | undefined;
  for (const plan of archetypes) {
    const strengths = new Map(plan.affinities?.map((card) => [card.oracleId, card.strength]));
    const ids = (role: string) =>
      pool.filter((c) => strengths.get(c.oracleId ?? "") === role).map((c) => Number(c.id));
    const keys = ids("key"),
      support = ids("support");
    const points = 3 * keys.length + support.length;
    if (
      keys.length + support.length >= PLAN_CARDS &&
      points >= PLAN_POINTS &&
      points > (best?.points ?? 0)
    )
      best = { profile: plan, points, view: { id: plan.id, name: plan.name, keys, support } };
  }
  return best;
}

const colorNames = { W: "blanc", U: "bleu", B: "noir", R: "rouge", G: "vert" };
function explain(
  { breakdown, staticScore }: CardEvaluation,
  card: CardEvaluationInput,
  pair: readonly MtGColor[],
  planName?: string,
) {
  const missing = pair.length ? missingColors(card, pair) : [];
  const overlap = card.colors.filter((c) => pair.includes(c)).length;
  const match = breakdown.archetypeMatches?.[0];
  const labels = {
    color: card.isLand
      ? overlap
        ? "Une seule de tes couleurs"
        : "Hors de tes couleurs"
      : missing.length
        ? "Demande du " + missing.map((c) => colorNames[c]).join(" et du ")
        : "Couleur encore secondaire",
    fixing: overlap > 1 ? "Donne accès à tes deux couleurs" : "Aide ton mana",
    curve:
      "Comble ta courbe à " + String(card.cmc ?? 0) + " mana" + ((card.cmc ?? 0) > 1 ? "s" : ""),
    plan:
      (match?.strength === "key" ? "Carte clé du plan " : "Soutien du plan ") + (planName ?? ""),
    other: "Limite de la note",
  };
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
  const parts: DraftReason[] = reasons
    .filter(([, points]) => points !== 0)
    .map(([code, points]) => ({
      code,
      label: labels[code],
      value: round(points / POINTS_PER_NOTE),
      ...(code === "plan" && strength ? { role: strength } : {}),
    }))
    .sort((left, right) => Math.abs(right.value) - Math.abs(left.value));
  const facts = parts.filter((p) => Math.abs(p.value) >= 0.05).map((p) => p.label);
  if (toNote(staticScore) >= 7.5) facts.push("Puissance brute élevée");
  if (!card.colors.length) facts.push(card.isLand ? "Terrain utilitaire" : "Jouable partout");
  else if (!card.isLand && pair.length && !missing.length && !color)
    facts.push("Dans tes couleurs");
  return {
    missing,
    reasons: parts,
    why: facts.slice(0, 2).join(" · ") || "Compare le coût et l’impact immédiat",
  };
}

function detail(
  card: ArenaCard,
  playable: readonly ArenaCard[],
  guide?: CubeGuide["archetypes"][number],
) {
  const key = guide && Object.keys(guide.key).find((name) => cardKey(name) === card.oracleId);
  if (guide && key) return guide.name + " · " + String(guide.key[key]);
  for (const { x, y, text } of links) {
    for (const ally of playable) {
      if (ally.oracleId === card.oracleId) continue;
      const [a, b] = card.tags.includes(x) ? [card, ally] : [ally, card];
      if (a.tags.includes(x) && b.tags.includes(y))
        return text.replace("{a}", a.display).replace("{b}", b.display);
    }
  }
  return "";
}

function assess(
  value: unknown,
  calibration: PackCalibration,
  archetypes: readonly DeckSynergyArchetypeProfile[],
  guide: CubeGuide | undefined,
  includeMindset: boolean,
): DraftSituation {
  const item = readFields(value, "situation");
  const offered = readList(item.offered, "booster", MAX_CARDS).map(readCard);
  const pool = readList(item.pool, "pool", MAX_CARDS).map(readCard);
  const isDraft = item.pack !== null || item.pick !== null;
  const pack = isDraft ? readNumber(item.pack, "numéro de booster", 1, 10) : 3;
  const pick = isDraft ? readNumber(item.pick, "numéro de choix", 1, 30) : 15;
  const deck = readPoolColors(pool);
  const plan = findPlan(archetypes, pool);
  const selected = guide?.archetypes.find((a) => a.id === plan?.view.id);
  const playable = pool.filter((c) => deck.playable.includes(c));
  const indexedOffered = offered.map((card, index) => ({ ...card, id: String(index) }));
  const evaluated = evaluatePack({
    // Without a pool there is no deck to judge a card against, whatever the pick.
    packNumber: pool.length === 0 ? 1 : pack,
    pickNumber: pool.length === 0 ? 1 : pick,
    // Two copies share an Arena id: their position tells them apart.
    offeredCards: indexedOffered,
    priorPool: pool,
    calibration,
    synergyProfile: plan ? { archetypes: [plan.profile] } : undefined,
  });
  const ordered = evaluated
    .map((evaluation) => ({ evaluation, position: Number(evaluation.id) }))
    .sort(
      (left, right) =>
        right.evaluation.breakdown.rawDynamicScore - left.evaluation.breakdown.rawDynamicScore ||
        right.evaluation.staticScore - left.evaluation.staticScore ||
        left.position - right.position,
    );
  const ranked = ordered.flatMap(({ evaluation, position }) => {
    const card = offered[position];
    if (!card) return [];
    const reason = explain(evaluation, card, deck.colors, plan?.view.name);
    const extra = reason.missing.length ? "" : detail(card, playable, selected);
    return {
      ...(extra ? { detail: extra } : {}),
      id: Number(card.id),
      raw: round(toNote(evaluation.staticScore)),
      score: round(toNote(evaluation.breakdown.rawDynamicScore)),
      ...reason,
    };
  });
  const situation: DraftSituation = {
    ...(plan ? { plan: plan.view } : {}),
    deck: { colors: deck.colors, playable: deck.playable.map(({ id }) => Number(id)) },
    ranked,
  };
  if (!includeMindset) return situation;
  const rawMindset = analyzeDraftMindset({
    deckColors: deck.colors,
    priorPool: pool.map(tacticalCard),
    offeredCards: indexedOffered.map(tacticalCard),
    evaluated: ordered.map(({ evaluation }) => evaluation),
    packNumber: isDraft ? pack : 1 + Math.floor(pool.length / 15),
    pickNumber: isDraft ? pick : 1 + (pool.length % 15),
  });
  const remapIds = (ids?: readonly string[]) =>
    ids?.map((index) => offered[Number(index)]?.id ?? index);
  const mapSignal = (signal: NonNullable<DraftMindsetAnalysis["primaryCue"]>) => ({
    ...signal,
    ...(signal.cardIds ? { cardIds: remapIds(signal.cardIds) } : {}),
  });
  const signals = rawMindset.signals.map(mapSignal);
  return { ...situation, mindset: { primaryCue: signals[0] ?? null, signals } };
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
  let guide: CubeGuide | undefined;
  if (request.guide !== undefined) {
    guide = typeof request.guide === "string" ? findGuide(request.guide) : undefined;
    if (!guide) throw new DraftEngineError("UNKNOWN_GUIDE", "fiche de cube inconnue");
    archetypes = toArchetypes(guide);
  }
  const includeMindset = request.mindset === true;
  return {
    v: CONTRACT_VERSION,
    id: request.id,
    engine: PACK_EVALUATION_VERSION,
    calibration: calibration.id,
    items: readList(request.items, "situations", MAX_ITEMS).map((item) =>
      assess(item, calibration, archetypes, guide, includeMindset),
    ),
  };
}

/** Portable code only. No account, I/O, network, private cube data or language model. */
export { answerDraftRequest, DraftEngineError } from "./arena.ts";
export {
  CUBE_DRAFT_PRINCIPLES,
  analyzeDraftMindset,
  formatMindsetPromptBlock,
} from "../domain/coaching/draft-mindset.ts";
import { analyzeDraftMindset } from "../domain/coaching/draft-mindset.ts";
import { rankDraft, alternatives } from "./ranking.ts";
import {
  PACK_EVALUATION_VERSION,
  COMMUNITY_CUBES_CALIBRATION,
} from "../domain/coaching/pack-calibration.ts";
import type {
  CardEvaluation,
  CardEvaluationInput,
  DeckSynergyProfile,
} from "../domain/coaching/types.ts";

interface Cube {
  readonly cubeKey: string;
  readonly scoringProfile: unknown;
  readonly cards: readonly (CardEvaluationInput & { readonly analysis?: unknown })[];
  readonly synergyProfile: DeckSynergyProfile;
}

/** Short form for a narrow panel. Only use contributions from the shared evaluation. */
function compact(
  ev: CardEvaluation,
  card: CardEvaluationInput,
  blocked: boolean,
  single: boolean,
  bestRaw: boolean,
) {
  if (single) return "Dernière carte du paquet";
  if (blocked) return "Hors des tribus de votre deck";
  const b = ev.breakdown;
  const cost = (card.cmc ?? 0) >= 5 ? "5+" : String(card.cmc ?? 0);
  const factors: readonly [string, number][] = [
    ["Couleurs", -b.colorPenalty],
    ["Mana", b.manaFixingBonus],
    ["Courbe à " + cost, b.curveBonus],
    ["Synergies", b.synergyBonus ?? 0],
    ["Cube", b.cubeScoreModifier ?? 0],
    ["Tribu", (b.tribalBonus ?? 0) - (b.tribalPenalty ?? 0)],
    [b.archetypeMatches?.[0]?.archetypeName.slice(0, 22) ?? "Plan", b.archetypeSynergyBonus ?? 0],
  ];
  const parts = factors
    .filter(([, v]) => Math.abs(v) >= 0.05)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .map(
      ([name, value]) =>
        name + (value < 0 ? " −" : " +") + Math.abs(value).toFixed(1).replace(".", ","),
    );
  const both = parts.slice(0, 2).join(" · ");
  if (both) return both.length <= 37 ? both : parts[0];
  return bestRaw
    ? "Meilleure puissance brute"
    : card.colors.length
      ? "Puissance brute"
      : "Aucune couleur exigée";
}

function buildContext(cube: Cube) {
  const { cubeKey, cards, synergyProfile } = cube;
  const rows = new Map(
    cards.map((c) => [c.oracleId, { powerScore: {}, cubeAnalyses: { [cubeKey]: c.analysis } }]),
  );
  const catalog = {
    getCardByOracleId: (id: string) => rows.get(id),
    getCardByName: () => undefined,
  };
  const cubeMeta = { cubeKey, meta: { scoringProfile: cube.scoringProfile } };
  function at(index: number) {
    const card = cards[index];
    if (card?.id !== String(index)) throw new Error("Unknown card");
    return card;
  }
  function evaluate(prior: number[], pack: number[]) {
    const input = {
      priorPool: prior.map(at),
      offeredCards: pack.map(at),
      packNumber: 1 + Math.floor(prior.length / 15),
      pickNumber: 1 + (prior.length % 15),
    };
    return { input, ...rankDraft({ catalog, cubeMeta, cubeKey, synergyProfile, ...input }) };
  }
  return { at, evaluate };
}

/** Assemble a local catalog once per table. Card names are replaced by stable oracle ids. */
export function table(cube: Cube) {
  const { at, evaluate } = buildContext(cube);
  return (prior: number[], pack: number[]) => {
    const { input, evaluated, blocked, rankedForAdvice } = evaluate(prior, pack);
    const top = rankedForAdvice[0];
    if (!top) return [];
    const cue = analyzeDraftMindset({ ...input, evaluated: rankedForAdvice }).primaryCue?.title;
    const order = [top, ...alternatives(rankedForAdvice, top.id, top.name)];
    return pack.map((card) => {
      const ev = evaluated.find((e) => e.id === String(card));
      if (!ev) throw new Error("Missing evaluation");
      const b = ev.breakdown;
      const plan = cube.synergyProfile.archetypes.findIndex(
        (a) => a.id === b.archetypeMatches?.[0]?.archetypeId,
      );
      return {
        card,
        ...(cue && ev === top ? { cue } : {}),
        engine: PACK_EVALUATION_VERSION,
        calibration: COMMUNITY_CUBES_CALIBRATION.id,
        why: compact(
          ev,
          at(card),
          blocked.has(ev.id) && !order.includes(ev),
          pack.length === 1,
          evaluated.every((other) => other.staticScore <= ev.staticScore),
        ),
        explanation: ev.explanation,
        raw: ev.staticScore,
        score: ev.dynamicScore,
        rank: order.indexOf(ev) + 1 || null,
        incompatible: blocked.has(ev.id),
        color_loss: b.colorPenalty,
        fixing: b.manaFixingBonus,
        curve: b.curveBonus,
        synergy: b.synergyBonus ?? 0,
        modifier: b.cubeScoreModifier ?? 0,
        plan: plan < 0 ? null : [plan, b.archetypeSynergyBonus],
      };
    });
  };
}

/** Tactical Cube mindset signals for the same local table contract used by Veillée / MTGClient. */
export function tableMindset(cube: Cube) {
  const { evaluate } = buildContext(cube);
  return (prior: number[], pack: number[]) => {
    const { input, rankedForAdvice } = evaluate(prior, pack);
    return analyzeDraftMindset({ ...input, evaluated: rankedForAdvice });
  };
}

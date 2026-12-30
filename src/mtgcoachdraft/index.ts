/** Portable code only. No account, I/O, network, private cube data or language model. */
export { answerDraftRequest, DraftEngineError } from "../lumen/draft-engine.ts";
import { rankDraft, alternatives } from "./ranking.ts";
import type { CardEvaluationInput, DeckSynergyProfile } from "../domain/coaching/types.ts";

interface Cube {
  readonly cubeKey: string;
  readonly scoringProfile: unknown;
  readonly cards: readonly (CardEvaluationInput & { readonly analysis?: unknown })[];
  readonly synergyProfile: DeckSynergyProfile;
}

/** Assemble a local catalog once per table. Card names are replaced by stable oracle ids. */
export function table(cube: Cube) {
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
  return (prior: number[], pack: number[]) => {
    const { evaluated, blocked, rankedForAdvice } = rankDraft({
      catalog,
      cubeMeta,
      cubeKey,
      synergyProfile,
      priorPool: prior.map(at),
      offeredCards: pack.map(at),
      packNumber: 1 + Math.floor(prior.length / 15),
      pickNumber: 1 + (prior.length % 15),
    });
    const top = rankedForAdvice[0];
    if (!top) return [];
    const order = [top, ...alternatives(rankedForAdvice, top.id, top.name)];
    return pack.map((card) => {
      const ev = evaluated.find((e) => e.id === String(card));
      if (!ev) throw new Error("Missing evaluation");
      const b = ev.breakdown;
      const plan = synergyProfile.archetypes.findIndex(
        (a) => a.id === b.archetypeMatches?.[0]?.archetypeId,
      );
      return {
        card,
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

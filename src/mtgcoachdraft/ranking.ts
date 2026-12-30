import { evaluatePack } from "../domain/coaching/dynamic-score.ts";
import {
  detectDraftedTribalContext,
  isCardTriballyIncompatible,
} from "../domain/coaching/tribal-compatibility.ts";
import type { CardEvaluation, PackEvaluationContext } from "../domain/coaching/types.ts";

/** Keep every score visible, even when tribal commitment excludes a recommendation. */
export function rankDraft(context: PackEvaluationContext) {
  const tribalContext = detectDraftedTribalContext(
    context.priorPool,
    context.cubeKey,
    context.cubeMeta,
  );
  const evaluated = evaluatePack(context);
  const blocked = new Set(
    context.offeredCards
      .filter((card) => isCardTriballyIncompatible(card, tribalContext))
      .map((card) => card.id),
  );
  const compatibleEvaluated = evaluated.filter((card) => !blocked.has(card.id));
  const rankedForAdvice = compatibleEvaluated.length ? compatibleEvaluated : evaluated;
  return { tribalContext, evaluated, blocked, compatibleEvaluated, rankedForAdvice };
}

export function alternatives(cards: readonly CardEvaluation[], id: string, name: string) {
  const excluded = name.trim().toLowerCase();
  return cards
    .filter((card) => card.id !== id && card.name.trim().toLowerCase() !== excluded)
    .slice(0, 2);
}

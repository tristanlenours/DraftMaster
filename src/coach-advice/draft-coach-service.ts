import { forcedPickReason } from "./forced-pick.ts";
import type {
  CardEvaluation,
  CardEvaluationInput,
  MidDraftReview,
  MtGColor,
  PackEvaluationContext,
} from "../domain/coaching/types.ts";
import { rankDraft, alternatives as selectAlternatives } from "../mtgcoachdraft/ranking.ts";
import { getEffectiveProducingColors } from "../domain/coaching/dynamic-score.ts";
import {
  analyzeDraftMindset,
  isEarlyRamp,
  type DraftMindsetAnalysis,
} from "../domain/coaching/draft-mindset.ts";
import { detectArchetype } from "../domain/coaching/deck-archetypes.ts";
import type { CoachLanguageModel } from "./coach-language-model.ts";
import { buildDraftAdvicePrompt } from "./draft-advice-prompt.ts";
import { validateDraftInteractions, correctInteractionConflict } from "./draft-interactions.ts";
import { checkDraftClaim, qualifyDraftContext } from "./draft-facts.ts";
import type { CompanionCard } from "../companion/card-resolver.ts";
import type { CubeMetaDefinition } from "../cubes/cube-meta-types.ts";
import {
  detectDraftedTribalContext,
  isCardTriballyIncompatible,
} from "../domain/coaching/tribal-compatibility.ts";
import { chooseWithJevBot } from "../bots/jev/jev-bot-decision.ts";
import type { WheelSignalAnalysis } from "../domain/coaching/wheel-signals.ts";

export interface DraftCoachAlternative {
  readonly id: string;
  readonly name: string;
  readonly reason: string;
}

export interface DraftCoachAdvice {
  readonly topPickId: string;
  readonly topPickName: string;
  readonly reason: string;
  readonly alternatives: readonly DraftCoachAlternative[];
  readonly provider: string;
  readonly packReview?: MidDraftReview | undefined;
  readonly wheelSignals?: WheelSignalAnalysis | undefined;
  readonly mindset?: DraftMindsetAnalysis | undefined;
}

export interface DraftCoachOptions {
  readonly packCards: readonly (CardEvaluationInput | CompanionCard)[];
  readonly priorPool: readonly (CardEvaluationInput | CompanionCard)[];
  readonly packNumber: number;
  readonly pickNumber: number;
  readonly evaluationContext?: Pick<
    PackEvaluationContext,
    "cubeKey" | "catalog" | "cubeMeta" | "synergyProfile"
  >;
  readonly llmRouter?: CoachLanguageModel | undefined;
  readonly skipLlm?: boolean | undefined;
  readonly wheelSignals?: WheelSignalAnalysis | undefined;
  readonly isPrefetch?: boolean | undefined;
  readonly timeoutMs?: number | undefined;
}

function toCardEvaluationInput(c: CardEvaluationInput | CompanionCard): CardEvaluationInput {
  if ("grpId" in c) {
    return {
      id: String(c.grpId),
      name: c.name,
      staticScore: c.powerScore ?? (c.rarity === 4 ? 35 : 25),
      colors: c.colors as MtGColor[],
      cmc: c.cmc,
      manaCost: c.manaCost,
      oracleId: c.oracleId,
      typeLine: c.typeLine,
      oracleText: c.oracleText,
      producesColors: c.producesColors as MtGColor[] | undefined,
      isLand: c.isLand,
      powerScore: c.powerScore,
      tier: c.tier,
      roles: c.roles,
    };
  }
  return c;
}

function toCompanionCard(
  c: CardEvaluationInput | CompanionCard,
  dynamicScore?: number,
): CompanionCard {
  if ("grpId" in c) {
    return {
      ...c,
      powerScore: dynamicScore ?? c.powerScore,
    };
  }
  return {
    grpId: parseInt(c.id, 10) || 0,
    oracleId: c.oracleId,
    name: c.name,
    manaCost: c.manaCost ?? "",
    cmc: c.cmc ?? 0,
    rarity: 2,
    colors: c.colors,
    isLand: Boolean(c.isLand),
    imageUrl: "",
    oracleText: c.oracleText,
    typeLine: c.typeLine,
    producesColors: c.producesColors,
    powerScore: dynamicScore ?? c.powerScore ?? c.staticScore,
    tier: c.tier,
    roles: c.roles,
  };
}

/**
 * Deterministic mid-draft review generated at Pack 2 Pick 1 and Pack 3 Pick 1.
 * Analyzes drafted pool, curve, mana fixing proportion, archetype priorities, and reading signals.
 */
export function buildMidDraftReview(
  priorPool: readonly CardEvaluationInput[],
  packNumber: number,
  cubeKey?: string,
  cubeMeta?: unknown,
): MidDraftReview {
  const spells = priorPool.filter((c) => !c.isLand);
  const lands = priorPool.filter((c) => Boolean(c.isLand));

  const oneDrops = spells.filter((c) => (c.cmc ?? 0) <= 1).length;
  const twoDrops = spells.filter((c) => (c.cmc ?? 0) === 2).length;
  const threeDrops = spells.filter((c) => (c.cmc ?? 0) === 3).length;
  const fourPlusDrops = spells.filter((c) => (c.cmc ?? 0) >= 4).length;
  const totalCmc = spells.reduce((acc, c) => acc + (c.cmc ?? 0), 0);
  const avgCmc = spells.length > 0 ? totalCmc / spells.length : 0;

  const archetype = detectArchetype(priorPool);
  const primaryColors = archetype.primaryColors;
  const splashColors = archetype.splashColors;
  const allDeckColors = new Set<MtGColor>([...primaryColors, ...splashColors]);

  const tribalCtx = detectDraftedTribalContext(priorPool, cubeKey, cubeMeta);
  const archetypeLabel = tribalCtx.isTribalEngaged
    ? `${archetype.label} (${tribalCtx.dominantTribes.join(" & ")})`
    : archetype.label;

  // Fixers evaluation
  const fixers = priorPool.filter((c) => {
    const produces = getEffectiveProducingColors(c);
    const text = (c.oracleText ?? "").toLowerCase();
    const isMultiColorProducer = produces.length >= 2;
    const isAnyColor = /any color|search your library for (?:a|an) [^.]+ land/i.test(text);
    return isMultiColorProducer || isAnyColor;
  });

  const fixersCount = fixers.length;
  const numColors = allDeckColors.size;

  let isProportionGood = true;
  let targetRecommendation = "";
  let fixingAnalysis = "";

  if (numColors <= 1) {
    targetRecommendation = "0 fixeur (deck mono-couleur)";
    isProportionGood = true;
    fixingAnalysis =
      "Mono-couleur : ta base de terrains basiques suffit amplement. Pas besoin de sacrifier des choix sur des fixeurs, concentre-toi sur les sorts d'impact !";
  } else if (numColors === 2) {
    const minTarget = packNumber === 2 ? 1 : 2;
    const idealTarget = packNumber === 2 ? "1 à 2" : "3 à 4";
    targetRecommendation = `${idealTarget} fixeurs (${archetype.label})`;
    if (fixersCount < minTarget) {
      isProportionGood = false;
      fixingAnalysis = `⚠️ Déficit de fixeurs (${String(fixersCount)} fixeur). En bicolore, il est vivement conseillé de sécuriser 1 à 2 terrains doubles dans tes couleurs pour éviter les blocages de couleur (color screw).`;
    } else {
      isProportionGood = true;
      fixingAnalysis = `👍 Stabilité de mana en bonne voie (${String(fixersCount)} fixeur${fixersCount > 1 ? "s" : ""}). Un terrain double supplémentaire dans tes couleurs reste toujours une excellente valeur sûre.`;
    }
  } else {
    const minTarget = packNumber === 2 ? 2 : 4;
    const idealTarget = packNumber === 2 ? "2 à 3" : "4 à 6";
    targetRecommendation = `${idealTarget} fixeurs (${String(numColors)} couleurs)`;
    if (fixersCount < minTarget) {
      isProportionGood = false;
      fixingAnalysis = `🚨 Manabase fragile (${String(fixersCount)} fixeur${fixersCount > 1 ? "s" : ""} pour ${String(numColors)} couleurs) ! Pour supporter 3 couleurs ou un splash, les bilands, fetchlands et fixeurs doivent être une priorité absolue dans ce pack.`;
    } else {
      isProportionGood = true;
      fixingAnalysis = `✨ Manabase solide (${String(fixersCount)} fixeurs pour ${String(numColors)} couleurs) ! Ta base est suffisante pour alimenter tes couleurs sans encombre.`;
    }
  }

  const curveStats = {
    oneDrops,
    twoDrops,
    threeDrops,
    fourPlusDrops,
    landsCount: lands.length,
    avgCmc: Math.round(avgCmc * 10) / 10,
  };

  const poolSummary = `Pool actuel : ${String(priorPool.length)} cartes (${String(spells.length)} sorts, ${String(lands.length)} terrains). Archétype profilé : ${archetypeLabel}.`;

  const earlyDrops = oneDrops + twoDrops;
  let curveAnalysis = "";
  const priorities: string[] = [];

  // 1. Fixing Priority (if deficit)
  if (!isProportionGood) {
    const colorsLabel = [...allDeckColors].join("/") || archetype.label;
    priorities.push(
      `Sécuriser 1 à 2 fixeurs ou terrains doubles dans tes couleurs (${colorsLabel}) pour stabiliser ta manabase.`,
    );
  }

  // 2. Curve Diagnosis & Priority
  const rampCount = spells.filter(isEarlyRamp).length;
  const minEarlyDropsTarget = packNumber === 2 ? 4 : 7;
  if (fourPlusDrops >= 4 && rampCount < 2) {
    curveAnalysis = `⚠️ Haut de courbe chargé (${String(fourPlusDrops)} sorts à 4+ manas sans accélération). En cube, baisse la courbe vers des sorts à 1-2 manas pour pouvoir faire double sort.`;
    priorities.push(
      "Arrêter d'empiler les cartes à 4+ manas sans accélération : privilégier les sorts à 1-2 manas, l'interaction rapide et les cartes gratuites.",
    );
  } else if (threeDrops >= 5) {
    curveAnalysis = `⚠️ Créneau à 3 manas saturé (${String(threeDrops)} tours 3). Les tours 3 se remplacent facilement en cube : cherche plus bas sur la courbe pour faire double sort.`;
    priorities.push(
      "Éviter d'ajouter des tours 3 ordinaires : viser des 1-2 drops, des cartes gratuites ou des fixeurs non engagés.",
    );
  } else if (earlyDrops < minEarlyDropsTarget) {
    curveAnalysis = `⚠️ Courbe trop lourde (${String(earlyDrops)} drop${earlyDrops > 1 ? "s" : ""} 1-2). Tu risques de te faire déborder sans départs rapides ! Il faut impérativement faire baisser la courbe.`;
    priorities.push(
      "Privilégier les drops 1 et 2 pour faire baisser la courbe et garantir des sorties proactives.",
    );
  } else if (fourPlusDrops < (packNumber === 2 ? 2 : 4)) {
    curveAnalysis = `👍 Début de courbe solide (${String(earlyDrops)} drops 1-2). Il te manque toutefois quelques finisseurs ou menaces d'impact (CMC 4+) pour sceller les parties.`;
    priorities.push(
      "Sécuriser 2 à 3 menaces d'impact ou bombes de fin de courbe (CMC 4+) pour convertir tes sorties.",
    );
  } else {
    curveAnalysis = `⚖️ Courbe harmonieuse (${String(earlyDrops)} drops 1-2, ${String(threeDrops)} drops 3, ${String(fourPlusDrops)} CMC 4+). Conserve cette cadence sans encombrer le haut de courbe.`;
    priorities.push(
      "Combler les derniers manques de la courbe tout en maximisant la qualité individuelle des cartes.",
    );
  }

  // 3. Archetype Key Card & Tribal Priority
  if (tribalCtx.isTribalEngaged) {
    priorities.push(
      `⚔️ Synergie tribale (${tribalCtx.dominantTribes.join(" & ")}) : Renforcer la tribu ou ses alliés compatibles (${tribalCtx.compatibleTribes.join(", ")}). Éviter les créatures d'autres tribus non compatibles.`,
    );
  } else {
    priorities.push(
      `Drafter une carte clé dans l'archétype initié (${archetype.label}) : payoff puissant, removal premium ou enabler synergique.`,
    );
  }

  // 4. Bingo Card Priority
  priorities.push(
    "🌟 Et si on choppe une carte recherchée (bombe mythique ou staple majeur de tes couleurs), c'est bingo !",
  );

  const signalTip =
    "🔄 Plan & roue : engage-toi sur un plan cohérent au lieu de courir deux plans à la fois. Prends tôt ce que toute la table veut (mana rapide, fetchs, cartes gratuites, interactions à 1 mana) et observe le deuxième passage des cartes (picks 9+ / roue) pour lire les couleurs ouvertes.";

  return {
    packNumber,
    poolSummary,
    archetypeLabel,
    curveStats,
    curveAnalysis,
    fixingStats: {
      fixersCount,
      isProportionGood,
      targetRecommendation,
    },
    fixingAnalysis,
    priorities,
    signalTip,
  };
}

/**
 * Unified Draft Coach Service
 *
 * Combines:
 * 1. The deterministic MTG mathematical dynamic score engine (`evaluatePack`).
 * 2. The Pro Tour AI persona prompt (DeepSeek, Gemini as backup) via `LlmRouter`.
 * 3. Graceful fallback to `evaluatePack` rankings and tactical explanations when offline or in tests.
 */
export async function getUnifiedDraftAdvice(options: DraftCoachOptions): Promise<DraftCoachAdvice> {
  const advice = await selectDraftAdvice(options);
  if (advice.provider === "engine") return advice;
  const check = (id: string, text: string) => {
    const card = options.packCards.find((c) => ("grpId" in c ? String(c.grpId) : c.id) === id);
    if (!card || typeof text !== "string" || !text.trim())
      return "Vérifie le coût et le rôle de cette carte dans ta courbe.";
    const correction = checkDraftClaim(text, card, options.priorPool);
    return correction ?? qualifyDraftContext(text, options.packCards.length);
  };
  const review = advice.packReview;
  const checkReview = (text: string) => check(advice.topPickId, text);
  return {
    ...advice,
    reason: check(advice.topPickId, advice.reason),
    alternatives: advice.alternatives.map((a) => ({ ...a, reason: check(a.id, a.reason) })),
    packReview: review
      ? {
          ...review,
          poolSummary: checkReview(review.poolSummary),
          curveAnalysis: checkReview(review.curveAnalysis),
          fixingAnalysis: checkReview(review.fixingAnalysis),
          priorities: review.priorities.map(checkReview),
          signalTip: checkReview(review.signalTip),
        }
      : undefined,
  };
}

async function selectDraftAdvice(options: DraftCoachOptions): Promise<DraftCoachAdvice> {
  const { packCards, priorPool, packNumber, pickNumber, evaluationContext, skipLlm } = options;

  if (packCards.length === 0) {
    throw new Error("Cannot get pick advice: booster is empty");
  }

  // 1. Convert to CardEvaluationInput for mathematical evaluation
  const offeredInputs = packCards.map(toCardEvaluationInput);
  const priorInputs = priorPool.map(toCardEvaluationInput);

  const evalContext: PackEvaluationContext = {
    ...evaluationContext,
    packNumber,
    pickNumber,
    offeredCards: offeredInputs,
    priorPool: priorInputs,
  };

  const cubeKey = evaluationContext?.cubeKey;
  const cubeMetaRegistry = evaluationContext?.cubeMeta as
    { readonly meta: Readonly<CubeMetaDefinition> } | undefined;
  const { tribalContext, evaluated, compatibleEvaluated, rankedForAdvice } = rankDraft(evalContext);
  const mindset = analyzeDraftMindset({
    priorPool: priorInputs,
    offeredCards: offeredInputs,
    evaluated: rankedForAdvice,
    packNumber,
    pickNumber,
  });
  const llmEligibleIds = new Set(rankedForAdvice.slice(0, 3).map((card) => card.id));

  const topEvaluated = compatibleEvaluated[0] ?? evaluated[0];
  if (!topEvaluated) {
    throw new Error("Evaluation returned no scored cards");
  }

  // Deterministic mid-draft review at Pack 2 Pick 1 and Pack 3 Pick 1
  const isMidDraftStart = packNumber >= 2 && pickNumber === 1;
  const deterministicReview = isMidDraftStart
    ? buildMidDraftReview(priorInputs, packNumber, cubeKey, evaluationContext?.cubeMeta)
    : undefined;

  const originalTop = packCards.find(
    (c) => ("grpId" in c ? String(c.grpId) : c.id) === topEvaluated.id,
  );
  const topId = originalTop
    ? "grpId" in originalTop
      ? String(originalTop.grpId)
      : originalTop.id
    : topEvaluated.id;

  // Ensure topPick explanation is framed as top pick.
  // evaluatePack already populates explanation for rank-1 cards; use it directly.
  const topReason =
    topEvaluated.explanation.length > 0
      ? topEvaluated.explanation
      : `Meilleur score dynamique : ${String(topEvaluated.dynamicScore)}`;

  // Default deterministic advice
  const deterministicAlternatives = getDeterministicAlternatives(
    rankedForAdvice,
    packCards,
    topId,
    topEvaluated.name,
  );

  const deterministicAdvice: DraftCoachAdvice = {
    topPickId: topId,
    topPickName: topEvaluated.name,
    reason:
      topReason.length > 0
        ? topReason
        : `Meilleur score dynamique : ${String(topEvaluated.dynamicScore)}`,
    alternatives: deterministicAlternatives,
    provider: "engine",
    packReview: deterministicReview,
    wheelSignals: options.wheelSignals,
    mindset,
  };

  if (offeredInputs.length === 1 && offeredInputs[0]) {
    return {
      ...deterministicAdvice,
      reason: forcedPickReason(offeredInputs[0], priorInputs),
      alternatives: [],
    };
  }
  const router = options.llmRouter;
  if (skipLlm || !router || compatibleEvaluated.length === 0) {
    return deterministicAdvice;
  }

  // 2. Invoke LLM Coach if configured
  try {
    if (!router.hasConfiguredKeys()) {
      return deterministicAdvice;
    }

    // Map cards to CompanionCard enriched with the calculated dynamic scores
    const evalMap = new Map<string, CardEvaluation>();
    for (const ev of rankedForAdvice) {
      evalMap.set(ev.id, ev);
    }

    const compPackCards = packCards.flatMap((c) => {
      const id = "grpId" in c ? String(c.grpId) : c.id;
      const ev = evalMap.get(id);
      return ev ? [toCompanionCard(c, ev.dynamicScore)] : [];
    });

    const compPoolCards = priorPool.map((c) => toCompanionCard(c));
    const interactions = offeredInputs
      .filter((c) => llmEligibleIds.has(c.id))
      .map((c) => ({
        card: c.name,
        facts: validateDraftInteractions(c, priorInputs, tribalContext.dominantTribes),
      }));

    const checkedReason = (name: string, text: string) => {
      const evidence = interactions.find((item) => item.card === name);
      return evidence ? (correctInteractionConflict(text, evidence.facts) ?? text) : text;
    };
    const { system, user } = buildDraftAdvicePrompt(
      compPackCards,
      compPoolCards,
      packNumber,
      pickNumber,
      {
        cubeKey,
        cubeMeta: cubeMetaRegistry?.meta,
        tribalContext,
        packReview: deterministicReview,
        candidateEvidence: rankedForAdvice,
        interactions,
        remainingCards: packCards.length,
        wheelSignals: options.wheelSignals,
        mindset,
      },
    );

    // Live picks give the LLM 5 000 ms before falling back to JEV / engine (coach-first-round-regression).
    const coachTimeoutMs = options.timeoutMs ?? (options.isPrefetch ? 12000 : 5000);

    let timeoutId: NodeJS.Timeout | undefined;
    const llmTimeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => {
        reject(new Error(`Draft coach overall timeout (> ${String(coachTimeoutMs)}ms)`));
      }, coachTimeoutMs);
    });

    let res;
    try {
      res = await Promise.race([
        router.generateJson<{
          topPick: string;
          reason: string;
          alternatives?: { name: string; reason: string }[];
          packReview?: {
            summary?: string;
            curveAdvice?: string;
            fixingAdvice?: string;
            priorities?: string[];
            signalsTip?: string;
          };
        }>(system, user, {
          profile: "draft-pick@1",
          maxTokens: 1024,
          timeoutMs: coachTimeoutMs,
        }),
        llmTimeoutPromise,
      ]);
    } finally {
      clearTimeout(timeoutId);
    }

    if (res.success && res.content?.topPick) {
      const topPickName = res.content.topPick.trim();
      // The eligibility check rejects the card and its explanation together.
      const matchedTop = findBestCardMatch(topPickName, packCards);

      if (matchedTop) {
        const matchedTopId = "grpId" in matchedTop ? String(matchedTop.grpId) : matchedTop.id;
        if (!llmEligibleIds.has(matchedTopId)) {
          return deterministicAdvice;
        }

        const alternatives: DraftCoachAlternative[] = [];
        if (Array.isArray(res.content.alternatives)) {
          for (const alt of res.content.alternatives) {
            if (!alt.name) continue;
            const matchedAlt = findBestCardMatch(alt.name.trim(), packCards);
            if (matchedAlt) {
              if (
                tribalContext.isTribalEngaged &&
                isCardTriballyIncompatible(matchedAlt, tribalContext)
              ) {
                continue; // Filter out incompatible tribal card!
              }
              const matchedAltId = "grpId" in matchedAlt ? String(matchedAlt.grpId) : matchedAlt.id;
              const matchedAltName = matchedAlt.name.trim().toLowerCase();
              if (
                matchedAltId !== matchedTopId &&
                matchedAltName !== matchedTop.name.trim().toLowerCase() &&
                llmEligibleIds.has(matchedAltId) &&
                !alternatives.some(
                  (a) => a.id === matchedAltId || a.name.trim().toLowerCase() === matchedAltName,
                )
              ) {
                alternatives.push({
                  id: matchedAltId,
                  name: matchedAlt.name,
                  reason: checkedReason(matchedAlt.name, alt.reason),
                });
              }
            }
          }
        }

        const fallbackAlternatives = getDeterministicAlternatives(
          rankedForAdvice,
          packCards,
          matchedTopId,
          matchedTop.name,
        );

        let finalReview = deterministicReview;
        if (deterministicReview && res.content.packReview) {
          finalReview = {
            packNumber,
            poolSummary: res.content.packReview.summary ?? deterministicReview.poolSummary,
            archetypeLabel: deterministicReview.archetypeLabel,
            curveStats: deterministicReview.curveStats,
            curveAnalysis: res.content.packReview.curveAdvice ?? deterministicReview.curveAnalysis,
            fixingStats: deterministicReview.fixingStats,
            fixingAnalysis:
              res.content.packReview.fixingAdvice ?? deterministicReview.fixingAnalysis,
            priorities:
              Array.isArray(res.content.packReview.priorities) &&
              res.content.packReview.priorities.length > 0
                ? res.content.packReview.priorities
                : deterministicReview.priorities,
            signalTip: res.content.packReview.signalsTip ?? deterministicReview.signalTip,
          };
        }

        return {
          topPickId: matchedTopId,
          topPickName: matchedTop.name,
          reason: checkedReason(matchedTop.name, res.content.reason),
          alternatives: alternatives.length > 0 ? alternatives : fallbackAlternatives,
          provider: res.provider,
          packReview: finalReview,
          wheelSignals: options.wheelSignals,
          mindset,
        };
      }
    }

    const jevAdvice = await tryJevAdvice(
      router,
      options,
      cubeKey,
      cubeMetaRegistry?.meta,
      deterministicReview,
      rankedForAdvice,
      tribalContext,
    );
    if (jevAdvice) {
      return { ...jevAdvice, mindset };
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn("[DraftCoachService] LLM coach query failed, attempting JEV fallback:", message);
    const jevAdvice = await tryJevAdvice(
      router,
      options,
      cubeKey,
      cubeMetaRegistry?.meta,
      deterministicReview,
      rankedForAdvice,
      tribalContext,
    );
    if (jevAdvice) {
      return { ...jevAdvice, mindset };
    }
  }

  return deterministicAdvice;
}

async function tryJevAdvice(
  router: CoachLanguageModel,
  options: DraftCoachOptions,
  cubeKey?: string,
  cubeMeta?: CubeMetaDefinition,
  deterministicReview?: MidDraftReview,
  rankedForAdvice: readonly CardEvaluation[] = [],
  tribalContext?: ReturnType<typeof detectDraftedTribalContext>,
): Promise<DraftCoachAdvice | null> {
  if (!router.hasJevKey()) {
    return null;
  }

  try {
    const evalInputCards = options.packCards.map(toCardEvaluationInput);
    const evalInputPool = options.priorPool.map(toCardEvaluationInput);

    let jevTimeoutId: NodeJS.Timeout | undefined;
    const jevTimeoutPromise = new Promise<never>((_, reject) => {
      jevTimeoutId = setTimeout(() => {
        reject(new Error("JEV coach timeout (> 2000ms)"));
      }, 2000);
    });

    const jevResult = await Promise.race([
      chooseWithJevBot({
        router,
        cubeMeta,
        cubeKey,
        packNumber: options.packNumber,
        pickNumber: options.pickNumber,
        offeredCards: evalInputCards,
        priorPool: evalInputPool,
        timeoutMs: 2000,
      }),
      jevTimeoutPromise,
    ]).finally(() => {
      clearTimeout(jevTimeoutId);
    });

    if (jevResult.usedJev && jevResult.cardInstanceId) {
      let matchedTop = findBestCardMatch(jevResult.cardName, options.packCards);
      matchedTop ??= options.packCards.find(
        (c) => ("grpId" in c ? String(c.grpId) : c.id) === jevResult.cardInstanceId,
      );

      if (
        matchedTop &&
        tribalContext?.isTribalEngaged &&
        isCardTriballyIncompatible(matchedTop, tribalContext)
      ) {
        const safeFallback = options.packCards.find(
          (c) => !isCardTriballyIncompatible(c, tribalContext),
        );
        if (safeFallback) {
          matchedTop = safeFallback;
        }
      }

      if (matchedTop) {
        const chosenTop = matchedTop;
        const matchedTopId = "grpId" in chosenTop ? String(chosenTop.grpId) : chosenTop.id;
        const topName = chosenTop.name.trim().toLowerCase();

        const alternatives: DraftCoachAlternative[] = [];
        const sortedProbEntries = Object.entries(jevResult.probabilities)
          .filter(([name]) => name.trim().toLowerCase() !== topName)
          .sort(([, a], [, b]) => b - a);

        for (const [name, prob] of sortedProbEntries) {
          const matchedAlt = findBestCardMatch(name, options.packCards);
          if (matchedAlt) {
            const altId = "grpId" in matchedAlt ? String(matchedAlt.grpId) : matchedAlt.id;
            if (
              altId !== matchedTopId &&
              !alternatives.some((a) => a.id === altId || a.name === matchedAlt.name)
            ) {
              const altEv = rankedForAdvice.find((c) => c.id === altId);
              const altExplanation =
                altEv?.explanation && altEv.explanation.length > 5
                  ? altEv.explanation
                  : "Alternative synergique solide dans vos couleurs.";
              alternatives.push({
                id: altId,
                name: matchedAlt.name,
                reason: `${altExplanation} (Alternative JEV ${(prob * 100).toFixed(0)}% probabilité)`,
              });
            }
          }
          if (alternatives.length >= 2) break;
        }

        if (alternatives.length < 2) {
          const detAlts = getDeterministicAlternatives(
            rankedForAdvice,
            options.packCards,
            matchedTopId,
            chosenTop.name,
          );
          for (const da of detAlts) {
            if (!alternatives.some((a) => a.id === da.id || a.name === da.name)) {
              alternatives.push(da);
            }
            if (alternatives.length >= 2) break;
          }
        }

        const topEv = rankedForAdvice.find((c) => c.id === matchedTopId);
        const topExplanation =
          topEv?.explanation && topEv.explanation.length > 5
            ? topEv.explanation
            : "Recommandation tactique majeure selon l'équilibre de courbe et de couleurs.";
        const reason = jevResult.reason
          ? `${topExplanation} (${jevResult.reason})`
          : `${topExplanation} (Choix IA JEV Système 1, ${(jevResult.choiceProb * 100).toFixed(0)}% probabilité)`;

        return {
          topPickId: matchedTopId,
          topPickName: chosenTop.name,
          reason,
          alternatives,
          provider: "JEV (OpenRouter)",
          packReview: deterministicReview,
          wheelSignals: options.wheelSignals,
        };
      }
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn("[DraftCoachService] JEV fallback failed:", message);
  }

  return null;
}

function getDeterministicAlternatives(
  evaluatedCards: readonly CardEvaluation[],
  packCards: readonly (CardEvaluationInput | CompanionCard)[],
  excludeId: string,
  excludeName: string,
): DraftCoachAlternative[] {
  return selectAlternatives(evaluatedCards, excludeId, excludeName).map((alt) => {
    const original = packCards.find((c) => ("grpId" in c ? String(c.grpId) : c.id) === alt.id);
    const id = original ? ("grpId" in original ? String(original.grpId) : original.id) : alt.id;
    return {
      id,
      name: alt.name,
      reason:
        alt.explanation.length > 0
          ? alt.explanation
          : `Score dynamique : ${String(alt.dynamicScore)}`,
    };
  });
}

function findBestCardMatch(
  targetName: string,
  cards: readonly (CardEvaluationInput | CompanionCard)[],
): (CardEvaluationInput | CompanionCard) | undefined {
  const normTarget = targetName.toLowerCase().replace(/[^a-z0-9]/g, "");
  // Exact match
  const exact = cards.find((c) => c.name.toLowerCase().replace(/[^a-z0-9]/g, "") === normTarget);
  if (exact) return exact;

  // Substring match
  const sub = cards.find((c) => {
    const normCard = c.name.toLowerCase().replace(/[^a-z0-9]/g, "");
    return normCard.includes(normTarget) || normTarget.includes(normCard);
  });
  return sub;
}

import type {
  CardEvaluation,
  CardEvaluationInput,
  CoachingScoreBreakdown,
  MtGColor,
  PackEvaluationContext,
} from "./types.ts";
import type { CardCatalog } from "../../cards/card-catalog.ts";
import { MAX_POWER_SCORE, MIN_POWER_SCORE } from "../../cards/power-harmonizer.ts";
import type { CubeMetaRegistry } from "../../cubes/cube-meta.ts";
import { generateCoachingExplanation } from "./coaching-explainer.ts";
import { analyzeArchetypePick } from "./archetype-pick-analysis.ts";
import { gradeColorFit, gradeLand, weighPoolColors } from "./graded-colors.ts";
import { COMMUNITY_CUBES_CALIBRATION, type PackCalibration } from "./pack-calibration.ts";
import {
  isTribalCube,
  detectDraftedTribalContext,
  isCardTriballyIncompatible,
  getCardRelevantTribes,
  isChangeling,
} from "./tribal-compatibility.ts";
import {
  buildColorProfile,
  getEffectiveProducingColors,
  parseManaCostPips,
} from "./color-profile.ts";

export {
  ALL_COLORS,
  buildColorProfile,
  computeColorFrequencies,
  extractFetchedColors,
  getEffectiveProducingColors,
  parseManaCostPips,
  type ColorProfileResult,
} from "./color-profile.ts";

/**
 * Computes the commitment factor (between 0.0 and 0.95) based on current pick progression.
 * At P1P1 (t=1), commitment is 0.0 (no prejudice).
 * Advances smoothly through Pack 1 (~0.35 at P1P5) to Pack 3 (~0.85+ to 0.95).
 */
export function computeCommitment(packNumber: number, pickNumber: number): number {
  const t = (packNumber - 1) * 15 + pickNumber;
  if (t <= 1) {
    return 0;
  }
  const progress = Math.min(1, Math.max(0, (t - 1) / 44));
  return Math.min(0.95, 0.15 + 0.8 * Math.pow(progress, 0.65));
}

/** Share of an off-color card's value at stake, and how settled the pool is, both from 0 to 1. */
function readCommitment(
  calibration: PackCalibration,
  { packNumber, pickNumber, priorPool }: PackEvaluationContext,
): { readonly commitment: number; readonly progress: number } {
  const rule = calibration.commitment;
  if (rule.kind === "pick-progress") {
    const commitment = computeCommitment(packNumber, pickNumber);
    return { commitment, progress: commitment };
  }
  const spells = priorPool.filter((card) => !card.isLand).length;
  const progress = Math.min(1, spells / rule.settledAt);
  const commitment = spells === 0 ? 0 : rule.open + (rule.settled - rule.open) * progress;
  return { commitment, progress };
}

/**
 * Returns the top 2 dominant colors in the player's drafted pool.
 */
export function getDominantColors(counts: Record<MtGColor, number>): readonly MtGColor[] {
  const sorted = (Object.entries(counts) as [MtGColor, number][])
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1]);

  return sorted.slice(0, 2).map(([c]) => c);
}

const CURVE_TARGET_SHARE: Readonly<Record<number, number>> = {
  1: 0.12,
  2: 0.3,
  3: 0.28,
  4: 0.18,
  5: 0.12,
};

function computeCurveBonus(
  card: Readonly<CardEvaluationInput>,
  priorPool: readonly Readonly<CardEvaluationInput>[],
  cubeMeta: Readonly<CubeMetaRegistry> | undefined,
): number {
  if (card.isLand || card.cmc === undefined || card.cmc <= 0) return 0;
  const spellPool = priorPool.filter((candidate) => !candidate.isLand && (candidate.cmc ?? 0) > 0);
  if (spellPool.length < 4) return 0;

  const bucket = Math.min(5, Math.max(1, Math.ceil(card.cmc)));
  const currentCount = spellPool.filter(
    (candidate) => Math.min(5, Math.max(1, Math.ceil(candidate.cmc ?? 0))) === bucket,
  ).length;
  const targetCount = (spellPool.length + 1) * (CURVE_TARGET_SHARE[bucket] ?? 0);
  const deficit = Math.max(0, targetCount - currentCount);
  const strictness = cubeMeta?.meta.scoringProfile.curveStrictness ?? 1;
  return Math.round(Math.min(4, deficit * strictness) * 10) / 10;
}

/**
 * Calculates how well a card matches the player's dominant draft colors and splash.
 * Returns a factor between 0.0 (totally off-color) and 1.0 (perfect match / colorless).
 */
export function calculateColorOverlap(
  card: CardEvaluationInput,
  dominantColors: readonly (MtGColor | undefined)[],
  totalColorCardsInPool: number,
  splashColor?: MtGColor,
  supportedColors: readonly MtGColor[] = [],
): number {
  if (totalColorCardsInPool === 0) {
    return 1.0;
  }

  const [c1, c2] = dominantColors;
  const activeSet = new Set<MtGColor>(
    [c1, c2, splashColor].filter((c): c is MtGColor => Boolean(c)),
  );
  const dominantSet = new Set<MtGColor>([c1, c2].filter((c): c is MtGColor => Boolean(c)));
  const supportedSet = new Set(supportedColors);

  // If card is a Land (or mana fixer rock)
  if (card.isLand) {
    const effective = getEffectiveProducingColors(card);
    if (effective.length === 0) {
      return 1.0; // Colorless utility land (e.g. Strip Mine, Wasteland, Mishra's Workshop)
    }
    if (effective.length >= 5) {
      return 1.0; // Rainbow fetch / land (Fabled Passage, Mana Confluence)
    }

    const dominantMatches = effective.filter((col) => dominantSet.has(col));
    const splashMatches = splashColor && effective.includes(splashColor) ? 1 : 0;

    if (dominantMatches.length >= 2) return 1.0; // Perfect on-color dual
    if (dominantMatches.length === 1 && splashMatches > 0) return 0.85; // Fixes main + splash
    if (dominantMatches.length === 1) {
      // If already committed to 2 dominant colors without a splash for the other color,
      // a half-color land has an unusable off-color component
      if (dominantSet.size >= 2 && totalColorCardsInPool >= 4) {
        return 0.45;
      }
      return 0.75; // Half-color dual when flexible / exploring a 2nd color
    }
    if (splashMatches > 0) return 0.4; // Only fixes splash
    return 0.0; // Off-color land (e.g. UG fetch in RW pool)
  }

  // For Spells & Creatures: check pips (hybrid aware)
  const pips = parseManaCostPips(card);
  if (pips.length === 0) {
    // Truly colorless spells (no colored mana requirements) fit in any deck
    if (card.colors.length === 0) {
      return 1.0;
    }
    if (card.colors.length === 1) {
      const col = card.colors[0];
      if (col && dominantSet.has(col)) return 1.0;
      if (col && col === splashColor) return 0.65;
      if (col && supportedSet.has(col)) return 0.65;
      return 0.0;
    }
    const matchingColors = card.colors.filter((col) => activeSet.has(col));
    const offColors = card.colors.filter((col) => !activeSet.has(col));
    if (offColors.length === 0) return 1.0;
    if (matchingColors.length > 0) return 0.45;
    return 0.0;
  }

  let totalScore = 0;
  for (const options of pips) {
    let bestForPip = 0;
    for (const color of options) {
      if (dominantSet.has(color)) {
        bestForPip = Math.max(bestForPip, 1.0);
      } else if (splashColor && color === splashColor) {
        bestForPip = Math.max(bestForPip, 0.65);
      } else if (supportedSet.has(color)) {
        bestForPip = Math.max(bestForPip, 0.65);
      } else {
        bestForPip = Math.max(bestForPip, 0.0);
      }
    }
    totalScore += bestForPip;
  }

  const pipAffinity = totalScore / pips.length;

  // If every pip can be fully cast with dominant colors (e.g. hybrid R/W with R in pool)
  if (pipAffinity === 1.0) {
    return 1.0;
  }

  // Fallback for card colors array check
  if (card.colors.length === 1) {
    const col = card.colors[0];
    if (col && dominantSet.has(col)) return 1.0;
    if (col && col === splashColor) return 0.65;
    if (col && supportedSet.has(col)) return 0.65;
    return 0.0;
  }

  const matchingColors = card.colors.filter((col) => activeSet.has(col));
  const offColors = card.colors.filter((col) => !activeSet.has(col));

  if (offColors.length === 0) {
    return pipAffinity;
  }

  if (matchingColors.length > 0) {
    return Math.min(pipAffinity, 0.45);
  }

  return 0.0;
}

/**
 * Evaluates a single card in the context of the current draft state.
 */
export function evaluateCard(
  card: CardEvaluationInput,
  context: PackEvaluationContext,
): CardEvaluation {
  const { packNumber, pickNumber, priorPool } = context;
  const calibration = context.calibration ?? COMMUNITY_CUBES_CALIBRATION;
  const isP1P1 = packNumber === 1 && pickNumber === 1;

  // Referentials: Master Card Catalog & Cube Meta
  const catalog = context.catalog as CardCatalog | undefined;
  const cubeMeta = context.cubeMeta as CubeMetaRegistry | undefined;
  const cubeKey = context.cubeKey ?? cubeMeta?.cubeKey;

  let cubeScoreModifier = 0;
  let synergyBonus = 0;
  let powerSource: string | undefined;
  let harmonizationConfidence: number | undefined;

  if (catalog) {
    const cardInCat =
      (card.oracleId ? catalog.getCardByOracleId(card.oracleId) : undefined) ??
      catalog.getCardByName(card.name);
    if (cardInCat) {
      powerSource = cardInCat.powerScore.source;
      harmonizationConfidence = cardInCat.powerScore.confidence;

      if (cubeKey && cardInCat.cubeAnalyses[cubeKey]) {
        const cubeAnalysis = cardInCat.cubeAnalyses[cubeKey];
        cubeScoreModifier = cubeAnalysis.scoreModifier;

        if (!isP1P1 && priorPool.length > 0 && cubeAnalysis.synergyTags.length > 0) {
          const cardTags = new Set(
            cubeAnalysis.synergyTags.filter((tag) =>
              /^(?:archetype|combo|package|tribe):/u.test(tag),
            ),
          );
          let matchCount = 0;
          for (const priorCard of priorPool) {
            const priorInCat =
              (priorCard.oracleId ? catalog.getCardByOracleId(priorCard.oracleId) : undefined) ??
              catalog.getCardByName(priorCard.name);
            if (priorInCat && cubeKey && priorInCat.cubeAnalyses[cubeKey]) {
              const priorTags = priorInCat.cubeAnalyses[cubeKey].synergyTags.filter((tag) =>
                /^(?:archetype|combo|package|tribe):/u.test(tag),
              );
              for (const tag of priorTags) {
                if (cardTags.has(tag)) {
                  matchCount++;
                }
              }
            }
          }
          const tribalMult = cubeMeta?.meta.scoringProfile.tribalSynergyMultiplier ?? 1.5;
          const comboMult = cubeMeta?.meta.scoringProfile.comboSynergyMultiplier ?? 1.0;
          const hasTribal = [...cardTags].some((t) => t.startsWith("tribe:"));
          const mult = hasTribal ? tribalMult : comboMult;
          synergyBonus = Math.min(15.0, Math.round(matchCount * 0.8 * mult * 10) / 10);
        }
      }
    }
  }

  if (isP1P1) {
    const dynamicP1P1 =
      cubeScoreModifier !== 0
        ? Math.max(MIN_POWER_SCORE, Math.min(MAX_POWER_SCORE, card.staticScore + cubeScoreModifier))
        : card.staticScore;
    const breakdown: CoachingScoreBreakdown = {
      colorAffinityFactor: 1.0,
      colorPenalty: 0,
      manaFixingBonus: 0,
      curveBonus: 0,
      rawDynamicScore: dynamicP1P1,
      cubeScoreModifier: cubeScoreModifier !== 0 ? cubeScoreModifier : undefined,
      synergyBonus: 0,
      powerSource,
      harmonizationConfidence,
    };
    return {
      id: card.id,
      name: card.name,
      staticScore: card.staticScore,
      dynamicScore: dynamicP1P1,
      delta: Math.round((dynamicP1P1 - card.staticScore) * 10) / 10,
      breakdown,
      explanation: "",
    };
  }

  const { commitment, progress } = readCommitment(calibration, context);
  const graded = calibration.colorFit.kind === "graded" ? calibration.colorFit : undefined;
  const profile = buildColorProfile(priorPool);
  const dominantColors = profile.dominant;
  const totalColorPicks = profile.totalColorCards;

  const overlap =
    graded && !card.isLand
      ? gradeColorFit(card, weighPoolColors(priorPool), graded.furtherColorWeight)
      : calculateColorOverlap(
          card,
          dominantColors,
          profile.totalCommittedColorCards,
          profile.splashColor,
          profile.supportedColors,
        );

  // 1. Color Affinity & Penalty
  let colorAffinityFactor = 1.0;
  if (overlap < 1.0) {
    colorAffinityFactor = Math.max(0.05, 1.0 - commitment * (1.0 - overlap));
  }

  // 1-drops with colored mana requirements cannot be splashed; if off-color from pool, heavily penalize
  const isColoredOneDrop = (card.cmc ?? 0) <= 1 && !card.isLand && card.colors.length > 0;
  const oneDropCap = calibration.offColorOneDropCap;
  if (oneDropCap !== null && isColoredOneDrop && overlap < 0.5 && dominantColors.length > 0) {
    colorAffinityFactor = Math.min(colorAffinityFactor, oneDropCap);
  }

  // Colored lands that produce zero mana in the player's colors are completely unplayable.
  // A player drafting U/B should never pick or splash a R/W tapped land.
  const isOffColorLand = !graded && Boolean(card.isLand) && overlap === 0.0 && totalColorPicks > 0;
  if (isOffColorLand) {
    colorAffinityFactor = 0.05;
  }

  const gradedLand =
    graded && card.isLand
      ? gradeLand(card, priorPool, {
          commitment,
          progress,
          strayLandShare: graded.strayLandShare,
        })
      : undefined;
  if (gradedLand) colorAffinityFactor = gradedLand.factor;

  // Natural decay factor for being in early packs vs locked in
  const { firstPack, later } = calibration.onColorFactor;
  const naturalDecay = packNumber === 1 && pickNumber > 1 ? firstPack : later;
  const effectiveMultiplier = overlap === 1.0 && !gradedLand ? naturalDecay : colorAffinityFactor;

  const floor = Math.min(calibration.valueFloor, card.staticScore);
  const valueAtStake = card.staticScore - floor;
  const colorPenalty = Math.max(0, valueAtStake * (1 - colorAffinityFactor));
  const scoreAfterColor = floor + valueAtStake * effectiveMultiplier;

  // 2. Mana Fixing Bonus
  let manaFixingBonus = 0;
  if (graded) {
    manaFixingBonus = gradedLand?.makesBothColors ? graded.dualLandBonus * progress : 0;
  } else if (card.isLand && totalColorPicks > 0) {
    const produced = getEffectiveProducingColors(card);
    const [c1, c2] = dominantColors;
    const producesBoth = c1 && c2 && produced.includes(c1) && produced.includes(c2);

    if (producesBoth) {
      manaFixingBonus = 3.5; // Dual land of exact colors (e.g. Floodfarm Verge for WU)
    } else if (produced.length >= 5) {
      manaFixingBonus = 3.0; // Prismatic / Rainbow (Fabled Passage)
    } else if (
      profile.splashColor &&
      produced.includes(profile.splashColor) &&
      ((c1 && produced.includes(c1)) || (c2 && produced.includes(c2)))
    ) {
      manaFixingBonus = 2.5; // Main + splash dual
    } else if (
      dominantColors.filter(Boolean).length < 2 &&
      ((c1 && produced.includes(c1)) || (c2 && produced.includes(c2)))
    ) {
      manaFixingBonus = 1.0; // Half-color dual when flexible / exploring a 2nd color
    }
  }
  if (!graded && manaFixingBonus > 0) {
    manaFixingBonus =
      Math.round(
        (manaFixingBonus + (cubeMeta?.meta.scoringProfile.fixingPriorityBonus ?? 0)) * 10,
      ) / 10;
  }

  // 3. Curve Bonus: reward the mana-value bucket that is actually missing from the pool.
  const curveBonus =
    overlap >= 0.5 || card.colors.length === 0
      ? computeCurveBonus(card, priorPool, cubeMeta) * calibration.curveWeight
      : 0;

  const archetypeAnalysis = analyzeArchetypePick(card, priorPool, context.synergyProfile);
  const archetypeSynergyBonus = Math.min(
    archetypeAnalysis.bonus,
    calibration.planBonusCap ?? Number.POSITIVE_INFINITY,
  );

  // 4. Tribal Synergy & Incompatibility (on tribal cubes like Titou Tribal)
  // When a synergyProfile is present, archetype scoring handles tribal guidance.
  // Tribal penalty/bonus is only applied in direct tribal mode (no archetype profile).
  let tribalPenalty = 0;
  let tribalBonus = 0;
  const effectiveArchetypeSynergyBonus = archetypeSynergyBonus;
  if (!context.synergyProfile && isTribalCube(cubeKey, cubeMeta)) {
    const tribalCtx = detectDraftedTribalContext(priorPool, cubeKey, cubeMeta);
    if (tribalCtx.isTribalEngaged) {
      if (isCardTriballyIncompatible(card, tribalCtx)) {
        tribalPenalty = 15.0;
      } else {
        const cardTribes = getCardRelevantTribes(card);
        const isTribalMatch =
          isChangeling(card) || cardTribes.some((t) => tribalCtx.dominantTribes.includes(t));
        const isCompatibleMatch =
          !isTribalMatch && cardTribes.some((t) => tribalCtx.compatibleTribes.includes(t));

        if (isTribalMatch) {
          tribalBonus = Math.min(
            5.0,
            Math.round((1.5 + tribalCtx.tribalCardsCount * 0.5) * 10) / 10,
          );
        } else if (isCompatibleMatch) {
          tribalBonus = Math.min(
            3.0,
            Math.round((1.0 + tribalCtx.tribalCardsCount * 0.3) * 10) / 10,
          );
        }
      }
    }
  }

  // 5. Raw Dynamic Score with Cube, Synergy, and Tribal modifiers
  const rawDynamicScore = isOffColorLand
    ? MIN_POWER_SCORE
    : Math.max(
        MIN_POWER_SCORE,
        Math.min(
          MAX_POWER_SCORE,
          scoreAfterColor +
            manaFixingBonus +
            curveBonus +
            cubeScoreModifier +
            synergyBonus +
            effectiveArchetypeSynergyBonus +
            tribalBonus -
            tribalPenalty,
        ),
      );

  // Round to 1 decimal place
  const dynamicScore = Math.round(rawDynamicScore * 10) / 10;
  const delta = Math.round((dynamicScore - card.staticScore) * 10) / 10;

  const breakdown: CoachingScoreBreakdown = {
    colorAffinityFactor: Math.round(colorAffinityFactor * 100) / 100,
    colorPenalty: Math.round(colorPenalty * 10) / 10,
    manaFixingBonus,
    curveBonus,
    rawDynamicScore,
    ...(cubeScoreModifier !== 0 ? { cubeScoreModifier } : {}),
    ...(synergyBonus !== 0 ? { synergyBonus } : {}),
    ...(effectiveArchetypeSynergyBonus !== 0
      ? { archetypeSynergyBonus: effectiveArchetypeSynergyBonus }
      : {}),
    ...(effectiveArchetypeSynergyBonus > 0 && archetypeAnalysis.matches.length > 0
      ? { archetypeMatches: archetypeAnalysis.matches }
      : {}),
    ...(tribalBonus !== 0 ? { tribalBonus } : {}),
    ...(tribalPenalty !== 0 ? { tribalPenalty } : {}),
    ...(powerSource ? { powerSource } : {}),
    ...(harmonizationConfidence !== undefined ? { harmonizationConfidence } : {}),
  };

  return {
    id: card.id,
    name: card.name,
    staticScore: card.staticScore,
    dynamicScore,
    delta,
    breakdown,
    explanation: "",
  };
}

/**
 * Evaluates all cards in an offered booster, sorts them by dynamic score,
 * and attaches coaching rationales.
 */
export function evaluatePack(context: PackEvaluationContext): readonly CardEvaluation[] {
  const evaluated = context.offeredCards.map((card) => evaluateCard(card, context));

  // Sort descending by dynamic score
  const sorted = [...evaluated].sort((a, b) => b.dynamicScore - a.dynamicScore);

  // Attach explanation based on relative rank in booster
  return sorted.map((evalCard, rank) => {
    const explanation = generateCoachingExplanation(
      evalCard,
      evalCard.breakdown,
      rank + 1,
      sorted.length,
      context,
    );
    return {
      ...evalCard,
      explanation,
    };
  });
}

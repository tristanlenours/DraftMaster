import { TIERS, state } from "./app-state.js";
import { CUBE_CONFIGS } from "./cube-config.js";
import { workshop } from "./cube-workshop.js";
import {
  computeCubeTierThresholds,
  computePowerRankings,
  scoreToRelativeTierWithThresholds,
} from "./power-ranking.js";

// Cache of cube tier thresholds: { [cubeKey]: CubeTierThreshold[] }
const cubeTierThresholdsCache = {};

function getCubeTierThresholds(cubeKey) {
  if (!cubeKey) return null;
  if (cubeTierThresholdsCache[cubeKey]) {
    return cubeTierThresholdsCache[cubeKey];
  }
  const cubeCards = state.cards.filter(
    (c) => c.presentInCubes && c.presentInCubes.includes(cubeKey),
  );
  if (cubeCards.length === 0) return null;
  const thresholds = computeCubeTierThresholds(cubeCards);
  cubeTierThresholdsCache[cubeKey] = thresholds;
  return thresholds;
}

// Determine Tier from active Cube analysis or ranking if available, otherwise from Power Ranking score
export function getCardTier(card, cubeKey = state.activeCubeKey) {
  if (cubeKey) {
    const live = workshop(cubeKey);
    // The catalog knows nothing of guild cubes: only their own list ranks their cards.
    if ((live?.revision || CUBE_CONFIGS[cubeKey]?.guild) && live?.analysis?.tiers[card.oracleId])
      return live.analysis.tiers[card.oracleId];
    const rankings = computeCubeRankings(cubeKey);
    const cardKey = card.oracleId || card.slug || card.name;
    if (rankings && rankings[cardKey]?.relativeTier) {
      return rankings[cardKey].relativeTier;
    }
    const cubeTier = card.cubeAnalyses && card.cubeAnalyses[cubeKey]?.tier;
    if (cubeTier && TIERS.includes(cubeTier)) {
      return cubeTier;
    }
    // For cards not in the cube (e.g. Maybeboard IA or upgrade candidates),
    // compute the tier using the exact same score thresholds (paliers) as this cube
    const thresholds = getCubeTierThresholds(cubeKey);
    if (thresholds && thresholds.length > 0) {
      const score = Number.isFinite(card.powerScore?.score) ? card.powerScore.score : 1;
      return scoreToRelativeTierWithThresholds(score, thresholds);
    }
  }
  const score = Number.isFinite(card.powerScore?.score) ? card.powerScore.score : 1;
  return scoreToCardTier(score);
}

function scoreToCardTier(score) {
  if (score >= 50) return "A+";
  if (score >= 45) return "A";
  if (score >= 40) return "A-";
  if (score >= 35) return "B+";
  if (score >= 30) return "B";
  if (score >= 25) return "B-";
  if (score >= 20) return "C+";
  if (score >= 15) return "C";
  if (score >= 11) return "C-";
  if (score >= 8) return "D+";
  if (score >= 5) return "D";
  if (score >= 3) return "D-";
  return "F";
}

// Compute Ranking & Power Scores for the active cube
export function computeCubeRankings(cubeKey) {
  if (state.cubeRankings && state.cubeRankings[cubeKey]) {
    return state.cubeRankings[cubeKey];
  }
  if (!state.cubeRankings) state.cubeRankings = {};

  const cubeCards = state.cards.filter(
    (c) => c.presentInCubes && c.presentInCubes.includes(cubeKey),
  );

  const rankings = computePowerRankings(cubeCards);

  state.cubeRankings[cubeKey] = rankings;
  return rankings;
}

import type { CardEvaluationInput, MtGColor } from "./types.ts";

export const ALL_COLORS: readonly MtGColor[] = ["W", "U", "B", "R", "G"] as const;

const BASIC_LAND_COLORS: Record<string, MtGColor> = {
  Plains: "W",
  Island: "U",
  Swamp: "B",
  Mountain: "R",
  Forest: "G",
};

/**
 * Parses fetchland oracle text to deduce fetched basic land colors.
 */
export function extractFetchedColors(oracleText: string | undefined): readonly MtGColor[] {
  if (!oracleText) return [];
  if (/search your library for a basic land card/i.test(oracleText)) {
    return ALL_COLORS;
  }
  const match =
    /search your library for an? (Plains|Island|Swamp|Mountain|Forest) or (?:an? )?(Plains|Island|Swamp|Mountain|Forest)/i.exec(
      oracleText,
    );
  if (match?.[1] && match[2]) {
    const c1 = BASIC_LAND_COLORS[match[1]];
    const c2 = BASIC_LAND_COLORS[match[2]];
    return [c1, c2].filter((c): c is MtGColor => Boolean(c));
  }
  return [];
}

/**
 * Returns the effective colors produced or fetched by a land or mana rock.
 */
export function getEffectiveProducingColors(card: CardEvaluationInput): readonly MtGColor[] {
  const fetched = extractFetchedColors(card.oracleText);
  if (fetched.length > 0) return fetched;
  const explicitlyProduced = (card.producesColors ?? []).filter((color): color is MtGColor =>
    ALL_COLORS.includes(color),
  );
  if (explicitlyProduced.length > 0) return explicitlyProduced;
  if (card.isLand) {
    const identity = `${card.name} ${card.typeLine ?? ""}`;
    const basicLandColors = Object.entries(BASIC_LAND_COLORS)
      .filter(([basicLandType]) => new RegExp(`\\b${basicLandType}\\b`, "i").test(identity))
      .map(([, color]) => color);
    if (basicLandColors.length > 0) return [...new Set(basicLandColors)];
  }
  if (card.isLand && card.colors.length > 0) return card.colors;
  return [];
}

/**
 * Counts the color occurrences in the prior pool to determine dominant color identity.
 */
export function computeColorFrequencies(
  priorPool: readonly CardEvaluationInput[],
): Record<MtGColor, number> {
  const counts: Record<MtGColor, number> = { W: 0, U: 0, B: 0, R: 0, G: 0 };
  for (const card of priorPool) {
    if (card.isLand) continue;
    for (const color of card.colors) {
      counts[color]++;
    }
  }
  return counts;
}

/**
 * Detailed 5D color profile of the player's drafted pool.
 */
export interface ColorProfileResult {
  readonly counts: Record<MtGColor, number>;
  readonly weights: Record<MtGColor, number>;
  readonly shares: Record<MtGColor, number>;
  readonly ranked: readonly MtGColor[];
  readonly dominant: readonly MtGColor[];
  readonly supportedColors: readonly MtGColor[];
  readonly splashColor?: MtGColor | undefined;
  readonly confidence: number;
  readonly totalColorCards: number;
  readonly totalCommittedColorCards: number;
}

/**
 * Analyzes the pool to build a continuous color profile (dominant colors + splash).
 */
export function buildColorProfile(priorPool: readonly CardEvaluationInput[]): ColorProfileResult {
  const counts: Record<MtGColor, number> = { W: 0, U: 0, B: 0, R: 0, G: 0 };
  const weights: Record<MtGColor, number> = { W: 0, U: 0, B: 0, R: 0, G: 0 };
  const commitmentWeights: Record<MtGColor, number> = { W: 0, U: 0, B: 0, R: 0, G: 0 };
  const supportedColors = new Set<MtGColor>();
  let totalColorCards = 0;
  let totalCommittedColorCards = 0;

  for (const card of priorPool) {
    const cardColors = card.colors;
    const producingColors = getEffectiveProducingColors(card);
    const isProducer =
      Boolean(card.isLand) ||
      (Boolean(card.types?.includes("Artifact")) && producingColors.length > 0);
    const effectiveColors = isProducer ? producingColors : cardColors;

    if (effectiveColors.length === 0) continue;
    totalColorCards++;
    if (!isProducer && !card.isLand) totalCommittedColorCards++;

    const weight = Math.max(5, card.staticScore) / effectiveColors.length;
    for (const color of effectiveColors) {
      supportedColors.add(color);
      counts[color] += 1;
      weights[color] += weight;
      if (!isProducer) commitmentWeights[color] += weight;
    }
  }

  const totalWeight = Object.values(weights).reduce((a, b) => a + b, 0);
  const ranked = (Object.keys(weights) as MtGColor[]).sort((a, b) => weights[b] - weights[a]);

  const shares = Object.fromEntries(
    ALL_COLORS.map((c) => [c, totalWeight === 0 ? 0.2 : weights[c] / totalWeight]),
  ) as Record<MtGColor, number>;

  const committedRanked = (Object.keys(commitmentWeights) as MtGColor[])
    .filter((color) => commitmentWeights[color] > 0)
    .sort((a, b) => commitmentWeights[b] - commitmentWeights[a]);
  const dominant = committedRanked.slice(0, 2);
  const totalCommitmentWeight = Object.values(commitmentWeights).reduce((a, b) => a + b, 0);
  const confidence =
    totalCommitmentWeight === 0
      ? 0
      : (commitmentWeights[committedRanked[0] ?? "W"] +
          commitmentWeights[committedRanked[1] ?? "U"]) /
        totalCommitmentWeight;

  const candidateSplash = committedRanked[2];
  const splashColor =
    candidateSplash &&
    commitmentWeights[candidateSplash] / totalCommitmentWeight >= 0.12 &&
    counts[candidateSplash] >= 1
      ? candidateSplash
      : undefined;

  return {
    counts,
    weights,
    shares,
    ranked,
    dominant,
    supportedColors: ALL_COLORS.filter((color) => supportedColors.has(color)),
    splashColor,
    confidence,
    totalColorCards,
    totalCommittedColorCards,
  };
}

/**
 * Parses mana cost for hybrid and strict colored pips (supporting Scryfall and Arena formats).
 */
export function parseManaCostPips(card: CardEvaluationInput): readonly (readonly MtGColor[])[] {
  const cost = card.manaCost ?? "";
  if (!cost) {
    // Fallback on colors array if manaCost string is not supplied
    return card.colors.map((c) => [c]);
  }

  const pips: (readonly MtGColor[])[] = [];

  // 1. Scryfall standard braces format: {W}, {U}, {B}, {R}, {G}
  for (const match of cost.matchAll(/\{([WUBRG])\}/gi)) {
    if (match[1]) {
      pips.push([match[1].toUpperCase() as MtGColor]);
    }
  }
  // Scryfall Hybrid format: {W/U}, {B/G}, {R/W}, etc.
  for (const match of cost.matchAll(/\{([WUBRG])\/([WUBRG])\}/gi)) {
    if (match[1] && match[2]) {
      pips.push([match[1].toUpperCase() as MtGColor, match[2].toUpperCase() as MtGColor]);
    }
  }
  // Scryfall 2-brid format: {2/W}, {2/U}, etc.
  for (const match of cost.matchAll(/\{2\/([WUBRG])\}/gi)) {
    if (match[1]) {
      pips.push([match[1].toUpperCase() as MtGColor]);
    }
  }
  // Scryfall Phyrexian format: {W/P}, {U/P}, etc.
  for (const match of cost.matchAll(/\{([WUBRG])\/P\}/gi)) {
    if (match[1]) {
      pips.push([match[1].toUpperCase() as MtGColor]);
    }
  }

  // 2. Legacy / Arena format: oW, oU, o(W/U), etc.
  for (const match of cost.matchAll(/o([WUBRG])(?!\/)/gi)) {
    if (match[1]) {
      pips.push([match[1].toUpperCase() as MtGColor]);
    }
  }
  for (const match of cost.matchAll(/o\(([WUBRG])\/([WUBRG])\)/gi)) {
    if (match[1] && match[2]) {
      pips.push([match[1].toUpperCase() as MtGColor, match[2].toUpperCase() as MtGColor]);
    }
  }

  // If cost had non-empty string but no colored pips matched (e.g. "{2}", "{X}"),
  // check if card has colors property:
  if (pips.length === 0 && card.colors.length > 0) {
    return card.colors.map((c) => [c]);
  }

  return pips;
}

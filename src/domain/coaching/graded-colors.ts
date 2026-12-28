import { MAX_POWER_SCORE, MIN_POWER_SCORE } from "../../cards/power-harmonizer.ts";
import { ALL_COLORS, getEffectiveProducingColors, parseManaCostPips } from "./color-profile.ts";
import type { CardEvaluationInput, MtGColor } from "./types.ts";

type ColorWeights = Readonly<Record<MtGColor, number>>;

const AVERAGE_SCORE = (MIN_POWER_SCORE + MAX_POWER_SCORE) / 2;
/** A dual land leans towards its colors without committing the deck. */
const DUAL_LAND_WEIGHT = 0.1;
/** A deck color needs about one playable card behind it. */
const DECK_COLOR_WEIGHT = 0.6;

/** Weight of each color in the pool: an average card counts for one, split between its colors. */
export function weighPoolColors(pool: readonly CardEvaluationInput[]): ColorWeights {
  const weights: Record<MtGColor, number> = { W: 0, U: 0, B: 0, R: 0, G: 0 };
  for (const card of pool) {
    if (card.isLand) {
      const produced = getEffectiveProducingColors(card);
      if (produced.length > 1 && produced.length < 4)
        for (const color of produced) weights[color] += DUAL_LAND_WEIGHT;
      continue;
    }
    const value = (card.staticScore - MIN_POWER_SCORE) / (AVERAGE_SCORE - MIN_POWER_SCORE);
    for (const color of card.colors)
      weights[color] += Math.min(2, Math.max(0.2, value)) / card.colors.length;
  }
  return weights;
}

/** The colors a spell asks for, one entry per distinct symbol. Phyrexian mana is paid with life. */
export function requiredColors(card: CardEvaluationInput): readonly (readonly MtGColor[])[] {
  if (card.isLand) return [];
  const cost = card.manaCost?.replace(/\{[WUBRG](?:\/[WUBRG])?\/P\}/giu, "") ?? "";
  if (card.manaCost && !/[WUBRG]/iu.test(cost)) return [];
  const symbols = parseManaCostPips({ ...card, manaCost: cost });
  const distinct = new Map(symbols.map((options) => [[...options].sort().join(""), options]));
  const single = new Set(symbols.flatMap((options) => (options.length === 1 ? options : [])));
  // A hybrid symbol asks for nothing more when the cost already needs one of its colors.
  return [...distinct.values()].filter(
    (options) => options.length === 1 || !options.some((color) => single.has(color)),
  );
}

/** How well the pool supports a color, from 0 to 1. */
function supportOf(weights: ColorWeights): (color: MtGColor) => number {
  const [first = 0, second = 0] = Object.values(weights).sort((left, right) => right - left);
  // A color counts fully once it weighs as much as the second color of the deck.
  const full = Math.max(second, 0.35 * first, 0.5);
  return (color) => Math.min(1, weights[color] / full);
}

/** Share of a spell's color needs the pool supports, from 0 to 1. */
export function gradeColorFit(
  card: CardEvaluationInput,
  weights: ColorWeights,
  furtherColorWeight: number,
): number {
  const support = supportOf(weights);
  const gaps = requiredColors(card)
    .map((options) => 1 - Math.max(...options.map(support)))
    .sort((left, right) => right - left);
  const [widest = 0, ...others] = gaps;
  return Math.max(0, 1 - widest - furtherColorWeight * others.reduce((sum, gap) => sum + gap, 0));
}

export interface GradedLand {
  /** Share of its value the land keeps. */
  readonly factor: number;
  readonly makesBothColors: boolean;
}

/**
 * A land off the deck's colors never pulls it elsewhere: it loses more than a spell would.
 * `progress` goes from 0 to 1 as the pool settles.
 */
export function gradeLand(
  card: CardEvaluationInput,
  pool: readonly CardEvaluationInput[],
  options: {
    readonly commitment: number;
    readonly progress: number;
    readonly strayLandShare: number;
  },
): GradedLand {
  const produced = getEffectiveProducingColors(card);
  const weights = weighPoolColors(pool);
  const deckColors = pickDeckColors(weights);
  const makesBothColors = produced.filter((color) => deckColors.includes(color)).length >= 2;
  if (produced.length === 0 || makesBothColors || pool.every((owned) => owned.isLand))
    return { factor: 1, makesBothColors };
  const [best = 0, second = 0] = produced
    .map(supportOf(weights))
    .sort((left, right) => right - left);
  const share =
    options.commitment * (1 - second) * Math.sqrt(options.progress) +
    options.strayLandShare * (1 - best);
  return { factor: 1 - Math.min(0.8, share), makesBothColors };
}

export interface PoolColors {
  /** At most two, main color first. */
  readonly colors: readonly MtGColor[];
  /** Spells of the pool those colors can cast. */
  readonly playable: readonly CardEvaluationInput[];
}

/** Colors the card asks for and the deck lacks. */
export function missingColors(
  card: CardEvaluationInput,
  deckColors: readonly MtGColor[],
): readonly MtGColor[] {
  const missing = requiredColors(card).flatMap((options) =>
    options.some((color) => deckColors.includes(color))
      ? []
      : ALL_COLORS.filter((color) => options.includes(color)).slice(0, 1),
  );
  return ALL_COLORS.filter((color) => missing.includes(color));
}

function pickDeckColors(weights: ColorWeights): readonly MtGColor[] {
  return [...ALL_COLORS]
    .sort((left, right) => weights[right] - weights[left])
    .slice(0, 2)
    .filter((color) => weights[color] >= DECK_COLOR_WEIGHT);
}

export function readPoolColors(pool: readonly CardEvaluationInput[]): PoolColors {
  const colors = pickDeckColors(weighPoolColors(pool));
  return {
    colors,
    playable: pool.filter((card) => !card.isLand && missingColors(card, colors).length === 0),
  };
}

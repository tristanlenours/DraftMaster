import type { CardEvaluationInput, MtGColor } from "../domain/coaching/types.ts";

export type BasicName = "Plains" | "Island" | "Swamp" | "Mountain" | "Forest";
type BasicLands = Readonly<Record<BasicName, number>>;

const DECK_SIZE = 40;
const FEWEST_SPELLS = 22;
const USUAL_SPELLS = 23;
const MOST_SPELLS = 26;

const BASIC_BY_COLOR: Readonly<Record<MtGColor, BasicName>> = {
  W: "Plains",
  U: "Island",
  B: "Swamp",
  R: "Mountain",
  G: "Forest",
};

export function isModalLand(card: CardEvaluationInput): boolean {
  return (
    !card.isLand &&
    (/\/\/\s*(?:basic\s+)?land\b/i.test(card.typeLine ?? "") ||
      /\b(?:as|when) (?:this|that) land enters\b/i.test(card.oracleText ?? ""))
  );
}

function isLandSlot(card: CardEvaluationInput): boolean {
  return (card.isLand ?? false) || isModalLand(card);
}

/** Splits `total` in the given proportions; the largest remainders get the leftovers. */
function shareBasics(total: number, weights: BasicLands): BasicLands {
  const entries = Object.entries(weights) as [BasicName, number][];
  const sum = entries.reduce((value, [, weight]) => value + weight, 0);
  const shares = entries.map(([name, weight]) => {
    const exact = (total * weight) / sum;
    return { name, count: Math.floor(exact), remainder: exact % 1 };
  });
  let left = total - shares.reduce((value, { count }) => value + count, 0);
  for (const share of [...shares].sort((a, b) => b.remainder - a.remainder)) {
    if (left <= 0) break;
    share.count += 1;
    left -= 1;
  }
  return Object.fromEntries(shares.map(({ name, count }) => [name, count])) as Record<
    BasicName,
    number
  >;
}

export interface DeckChoice {
  readonly cardIds: readonly string[];
  readonly basicLands: BasicLands;
  readonly primaryColors: readonly MtGColor[];
  readonly excludedIds: ReadonlySet<string>;
}

/**
 * The language model chooses the cards, the arithmetic is ours: a playable count is
 * kept as proposed, a short list gets the best remaining cards in its colours, and
 * basic lands fill the deck up to 40. A list that does not choose is refused.
 */
export function completeToForty(
  choice: DeckChoice,
  pool: readonly CardEvaluationInput[],
):
  | {
      readonly cardIds: readonly string[];
      readonly basicLands: BasicLands;
      readonly adjusted: boolean;
    }
  | undefined {
  const byId = new Map(pool.map((card) => [card.id, card]));
  const cardIds = [...choice.cardIds];
  const landSlots = cardIds.filter((id) => {
    const card = byId.get(id);
    return card !== undefined && isLandSlot(card);
  }).length;
  let spells = cardIds.length - landSlots;
  if (spells > MOST_SPELLS) return undefined;

  const basics = Object.values(choice.basicLands).reduce((sum, count) => sum + count, 0);
  if (spells >= FEWEST_SPELLS && cardIds.length + basics === DECK_SIZE) {
    return { cardIds, basicLands: choice.basicLands, adjusted: false };
  }

  if (spells < FEWEST_SPELLS) {
    const taken = new Set(cardIds);
    const additions = pool
      .filter(
        (card) =>
          !taken.has(card.id) &&
          !choice.excludedIds.has(card.id) &&
          !isLandSlot(card) &&
          card.colors.every((color) => choice.primaryColors.includes(color)),
      )
      .sort((a, b) => b.staticScore - a.staticScore)
      .slice(0, USUAL_SPELLS - spells);
    cardIds.push(...additions.map((card) => card.id));
    spells += additions.length;
    if (spells < FEWEST_SPELLS) return undefined;
  }

  const missing = DECK_SIZE - cardIds.length;
  if (missing < 0) return undefined;
  const weights: Record<BasicName, number> = { ...choice.basicLands };
  if (basics === 0) {
    for (const color of choice.primaryColors) weights[BASIC_BY_COLOR[color]] = 1;
    if (choice.primaryColors.length === 0) return undefined;
  }
  return { cardIds, basicLands: shareBasics(missing, weights), adjusted: true };
}

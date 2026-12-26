import { createHash } from "node:crypto";

import { createSeededRandom } from "../random/seeded-random.ts";

export const PACK_SIZE = 15;
/** Below this many recorded picks, an Elo says more about chance than about the card. */
export const MIN_PICKS = 500;
const STRONG_SHARE = 0.4;
const DEBATABLE_SHARE = 0.2;

export interface PackCard {
  readonly oracleId: string;
  readonly name: string;
  readonly elo: number | null;
  readonly pickCount: number;
}

export type PickLevel = "strong" | "debatable" | "bet" | "unknown";

export interface PickRating {
  readonly oracleId: string;
  readonly level: PickLevel;
  /** Position among the rated cards of the pack, 1 for the highest rated. */
  readonly rank: number | null;
}

/** Deals the same distinct cards for the same seed text and card list. */
export function dealPack(cards: readonly PackCard[], seedText: string): readonly PackCard[] {
  const distinct = [...new Map(cards.map((card) => [card.oracleId, card])).values()];
  // The order of the source list must not matter: it changes with every CubeCobra refresh.
  distinct.sort((left, right) => (left.oracleId < right.oracleId ? -1 : 1));
  if (distinct.length < PACK_SIZE) throw new RangeError("Not enough distinct cards for a pack.");
  const seed = createHash("sha256").update(`daily-pick-v1\0${seedText}`).digest().readInt32BE(0);
  return createSeededRandom(seed, "distribution").shuffle(distinct).slice(0, PACK_SIZE);
}

const MAX_DEALS = 60;

/**
 * Deals until at least two cards are first picks, so the pack is a real decision.
 * A cube too uneven for that keeps its first deal.
 */
export function dealOpenPack(cards: readonly PackCard[], seedText: string): readonly PackCard[] {
  for (let deal = 0; deal < MAX_DEALS; deal += 1) {
    const pack = dealPack(cards, `${seedText}#${String(deal)}`);
    if (ratePack(pack).filter(({ level }) => level === "strong").length >= 2) return pack;
  }
  return dealPack(cards, `${seedText}#0`);
}

/** Share of drafts in which a card rated `elo` leaves the pack before one rated `other`. */
export function pickShare(elo: number, other: number): number {
  return 1 / (1 + 10 ** ((other - elo) / 400));
}

function isRated(card: PackCard): card is PackCard & { readonly elo: number } {
  return card.elo !== null && Number.isFinite(card.elo) && card.pickCount >= MIN_PICKS;
}

/** Rates every card against the highest rated one, so several cards can be good picks. */
export function ratePack(pack: readonly PackCard[]): readonly PickRating[] {
  const rated = pack.filter(isRated).sort((left, right) => right.elo - left.elo);
  const best = rated[0]?.elo;
  return pack.map((card) => {
    if (best === undefined || !isRated(card))
      return { oracleId: card.oracleId, level: "unknown", rank: null };
    const share = pickShare(card.elo, best);
    return {
      oracleId: card.oracleId,
      level: share >= STRONG_SHARE ? "strong" : share >= DEBATABLE_SHARE ? "debatable" : "bet",
      rank: 1 + rated.filter((other) => other.elo > card.elo).length,
    };
  });
}

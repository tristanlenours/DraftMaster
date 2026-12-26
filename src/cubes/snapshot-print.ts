import type { CardInstance } from "./validate-snapshot.ts";

// Older published snapshots lack language and face data. Keep their catalogue fallback.
export function snapshotPrint(card: CardInstance, practice = false) {
  if (!practice && (!card.lang || card.doubleFaced === undefined)) return undefined;
  const { printingId, setCode, collectorNumber } = card;
  return {
    workshopPrint: printingId,
    setCode,
    collectorNumber,
    lang: card.lang ?? "en",
    doubleFaced: card.doubleFaced ?? false,
    imageUrl: `https://cards.scryfall.io/normal/front/${printingId.slice(0, 1)}/${printingId.slice(1, 2)}/${printingId}.jpg`,
  };
}

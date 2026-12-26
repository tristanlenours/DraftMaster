/**
 * Cards and basic lands of tournament decks, ready for the print studio. Decks drafted from the
 * physical list print its exact editions, one per copy.
 */
export function decksToPrint(cube, decks) {
  const editions = new Map();
  const sourceCards = cube?.payload?.cards ?? [];
  // A published deck identifies cards by Oracle id. Only singleton lists have an
  // unambiguous printing for each entry.
  const pinned = sourceCards.every((card) => card.lang && card.doubleFaced !== undefined)
    && new Set(sourceCards.map((card) => card.oracleId)).size === sourceCards.length;
  if (cube?.payload?.source?.provider === "DraftMaster" || pinned) {
    for (const card of sourceCards) {
      editions.set(card.oracleId, [...(editions.get(card.oracleId) ?? []), card]);
    }
  }
  const used = new Map();
  const cards = [];
  const basicLands = {};
  for (const deck of decks) {
    for (const card of deck.cards ?? []) {
      const known = editions.get(card.oracleId);
      if (!known) {
        cards.push(card);
        continue;
      }
      for (let copy = 0; copy < (card.count ?? 1); copy += 1) {
        const index = used.get(card.oracleId) ?? 0;
        used.set(card.oracleId, index + 1);
        const { printingId, setCode, collectorNumber, lang, doubleFaced } =
          known[Math.min(index, known.length - 1)];
        cards.push({
          ...card,
          count: 1,
          workshopPrint: printingId,
          setCode,
          collectorNumber,
          lang,
          doubleFaced,
        });
      }
    }
    for (const [name, count] of Object.entries(deck.basicLands ?? {})) {
      basicLands[name] = (basicLands[name] ?? 0) + count;
    }
  }
  return { cards, basicLands };
}

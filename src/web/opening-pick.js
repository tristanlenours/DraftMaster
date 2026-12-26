// "Pack 1, pick 1": deals a few cards from a cube and compares the player's choice to our ranking.

const scoreOf = (card) => card?.powerScore?.score;

/** Deals `size` distinct spells of the cube. `random` is injected so a deal can be replayed. */
export function dealOpeningPack(cards, cubeKey, size = 5, random = Math.random) {
  const pool = cards.filter(
    (card) =>
      !card.isLand && Number.isFinite(scoreOf(card)) && card.presentInCubes?.includes(cubeKey),
  );
  const pack = [];
  while (pack.length < size && pool.length > 0) {
    pack.push(pool.splice(Math.floor(random() * pool.length), 1)[0]);
  }
  return pack;
}

/** Compares a pick with the best-rated card of the pack. Equal scores are equally good picks. */
export function judgePick(pack, pickedIndex) {
  const picked = pack[pickedIndex];
  if (!picked) return null;
  const best = pack.reduce((top, card) => (scoreOf(card) > scoreOf(top) ? card : top), picked);
  return { picked, best, agrees: scoreOf(picked) === scoreOf(best) };
}

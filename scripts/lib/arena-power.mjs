/** Same card, whichever side of it or apostrophe a source uses. Lumen and Veillée look cards up by this key. */
export const powerKey = (name) =>
  name.split(" // ")[0].normalize("NFKC").replaceAll("’", "'").toLowerCase().trim();

/** An average card of the cube is worth 5 out of 10, a standard deviation 1.75 points. */
const AVERAGE = 5;
const WIDTH = 1.75;
/** Observations added at the average: a rarely seen card stays close to the centre. */
const PRIOR = 600;
/** Below this many observations the results are ignored. */
const MIN_GAMES = 300;
/** LimitedGrades covers a more recent edition of the cube: it counts twice. */
const RECENT = 2;
/** CubeCobra Elo scores were calibrated on other cubes: same scale, weaker influence. */
const CATALOG = 0.6;

const sum = (values) => values.reduce((total, value) => total + value, 0);
const mean = (values) => sum(values) / values.length;
const spread = (values) => {
  const centre = mean(values);
  return Math.sqrt(mean(values.map((value) => (value - centre) ** 2)));
};
const round = (value, digits) => Number(value.toFixed(digits));
const scale = (z) => round(Math.max(0, Math.min(10, AVERAGE + WIDTH * z)), 4);

/**
 * Base power of each card out of 10, without any deck: the mean of game results and of the Untapped
 * score. Without either, the catalog score, then the estimate made from the card text.
 *
 * names: cards of the cube. premier: 17Lands wins and observations by name. limitedGrades and
 * untapped: the files of data/power-rankings. catalog: card items. estimates: note by name.
 */
export function arenaPower({ names, premier, limitedGrades, untapped, catalog, estimates }) {
  const cards = new Map();
  const card = (name) => {
    const key = powerKey(name);
    if (!cards.has(key)) cards.set(key, { name, gain: 0, games: 0 });
    return cards.get(key);
  };
  for (const name of [
    ...names,
    ...Object.keys(premier),
    ...limitedGrades.map(({ name: graded }) => graded),
    ...Object.keys(untapped),
  ])
    card(name);

  const pairs = Object.values(premier);
  const average = sum(pairs.map(([wins]) => wins)) / sum(pairs.map(([, games]) => games));
  for (const [name, [wins, games]] of Object.entries(premier)) {
    const entry = card(name);
    entry.gain += wins - games * average;
    entry.games += games;
  }
  const recentAverage =
    sum(limitedGrades.map(({ winrate, gameCount }) => winrate * gameCount)) /
    sum(limitedGrades.map(({ gameCount }) => gameCount)) /
    100;
  for (const { name, winrate, gameCount } of limitedGrades) {
    const entry = card(name);
    entry.gain += RECENT * gameCount * (winrate / 100 - recentAverage);
    entry.games += RECENT * gameCount;
    entry.recent = [winrate, gameCount];
  }
  for (const entry of cards.values())
    if (entry.games >= MIN_GAMES) entry.results = entry.gain / (entry.games + PRIOR);
  for (const [name, score] of Object.entries(untapped)) card(name).untapped = score;
  for (const { name, powerScore } of catalog) {
    const entry = cards.get(powerKey(name));
    if (entry && entry.untapped === undefined && entry.results === undefined)
      entry.catalog = powerScore.score;
  }

  const measured = [...cards.values()].filter(({ results }) => results !== undefined);
  const resultSpread = spread(measured.map(({ results }) => results));
  const scores = Object.values(untapped);
  const [centre, width] = [mean(scores), spread(scores)];
  const guesses = new Map(Object.entries(estimates).map(([name, note]) => [powerKey(name), note]));

  const rows = [];
  for (const [key, entry] of cards) {
    const parts = {
      ...(entry.results === undefined ? {} : { results: entry.results / resultSpread }),
      ...(entry.untapped === undefined ? {} : { untapped: (entry.untapped - centre) / width }),
    };
    const known = Object.values(parts);
    const row = { name: entry.name };
    if (known.length > 0) {
      Object.assign(row, {
        note: scale(round(mean(known), 3)),
        basis: "measured",
        parts: Object.fromEntries(Object.entries(parts).map(([id, z]) => [id, round(scale(z), 2)])),
      });
    } else if (entry.catalog !== undefined) {
      const z = (CATALOG * (entry.catalog - centre)) / width;
      Object.assign(row, { note: scale(round(z, 3)), basis: "catalog" });
    } else if (guesses.has(key)) {
      Object.assign(row, { note: guesses.get(key), basis: "text" });
    } else continue;
    for (const field of ["recent", "untapped", "catalog"])
      if (entry[field] !== undefined) row[field] = entry[field];
    rows.push([key, row]);
  }
  const notes = Object.fromEntries(rows.sort(([a], [b]) => (a < b ? -1 : 1)));

  const problems = names
    .filter((name) => !notes[powerKey(name)])
    .map((name) => `${name} : aucune note. Ajouter son estimation à text-estimates.json.`);
  for (const [key, note] of guesses) {
    if (typeof note !== "number" || !(note >= 0 && note <= 10))
      problems.push(`${key} : estimation hors de l'échelle de 0 à 10.`);
    else if (notes[key]?.basis !== "text")
      problems.push(`${key} : estimation inutile, une source existe ou la carte a quitté le cube.`);
  }
  return { notes, problems };
}

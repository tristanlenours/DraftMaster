// Publishes the base power of the Arena cube cards, the only one Veillée and Lumen read.
// Like the rest of data/arena-cubes/, it is never shown on the site.
//   node scripts/build-arena-power.mjs           rewrites power.json
//   node scripts/build-arena-power.mjs --check   fails when it no longer matches the sources
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { arenaPower } from "./lib/arena-power.mjs";

const root = process.cwd();
const directory = resolve(root, "data/arena-cubes/arena_powered");
const target = resolve(directory, "power.json");
const read = (path) => JSON.parse(readFileSync(path, "utf8"));
const rankings = (file) => read(resolve(root, "data/power-rankings", file));

const list = read(resolve(directory, "list.json"));
const premier = read(resolve(directory, "17lands-premier.json"));
const estimates = read(resolve(directory, "text-estimates.json"));
const limitedGrades = rankings("limitedgrades-powered-cache.json");
const untapped = rankings("untapped-reference-v2.json");
const items = resolve(root, "data/cards/items");

const { notes, problems } = arenaPower({
  names: Object.values(list.sections).flat(),
  premier: premier.cards,
  limitedGrades: limitedGrades.cards,
  untapped: untapped.scores,
  catalog: readdirSync(items)
    .filter((file) => file.endsWith(".json"))
    .map((file) => read(resolve(items, file))),
  estimates: estimates.cards,
});
if (estimates.cubeKey !== list.cubeKey || estimates.edition !== list.edition)
  problems.push("text-estimates.json ne correspond pas à cette édition du cube.");
if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exit(1);
}

const head = {
  schemaVersion: 1,
  cubeKey: list.cubeKey,
  edition: list.edition,
  scale: { min: 0, average: 5, max: 10 },
  sources: [
    `17Lands, ${premier.start} au ${premier.end}`,
    `LimitedGrades, ${limitedGrades.capturedAt.slice(0, 10)}`,
    `Untapped, ${untapped.generatedAt.slice(0, 10)}`,
    "Catalogue DraftMaster (Elo CubeCobra)",
    `Estimation d'après le texte, ${estimates.capturedAt}`,
  ],
};
// One card per line: a change of source shows which notes moved.
const rows = Object.entries(notes).map(
  ([key, row]) => `  ${JSON.stringify(key)}: ${JSON.stringify(row)}`,
);
const content = `${JSON.stringify(head, null, 1).slice(0, -2)},\n "cards": {\n${rows.join(",\n")}\n }\n}\n`;

if (process.argv.includes("--check")) {
  let published = "";
  try {
    published = readFileSync(target, "utf8").replaceAll("\r\n", "\n");
  } catch {
    // A missing file is a stale one.
  }
  if (published !== content) {
    console.error(`À régénérer : ${target}`);
    process.exit(1);
  }
} else writeFileSync(target, content);
const count = (basis) => Object.values(notes).filter((row) => row.basis === basis).length;
console.log(
  `Puissance Arena : ${rows.length} cartes, ${count("measured")} mesurées, ${count("catalog")} d'après le catalogue, ${count("text")} d'après le texte.`,
);

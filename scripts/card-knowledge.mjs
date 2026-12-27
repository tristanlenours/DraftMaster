// Living knowledge base of the cards: what is studied, what is next, and checked additions.
//   node scripts/card-knowledge.mjs                       coverage report
//   node scripts/card-knowledge.mjs --next shared --limit 30   next cards to study, with rules text
//   node scripts/card-knowledge.mjs --apply notes.txt     validate notes, then write them
//   node scripts/card-knowledge.mjs --stale               analyses naming cards that left the cube
//   (--force also rewrites cards that already have a full analysis)
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { voicesFor } from "../src/web/pro-voices.js";
import {
  analysisForCube,
  frontName,
  hasFullAnalysis,
  isGenericText,
  MATCHUP_ARCHETYPES,
  parseKnowledge,
  parseQuadrants,
  stalePartners,
} from "./lib/card-knowledge.mjs";

const root = resolve(import.meta.dirname, "..");
const itemsDir = join(root, "data/cards/items");
const cubesDir = join(root, "data/cubes");
const force = process.argv.includes("--force");
const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
const args = process.argv.slice(2);
const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);

const cards = readdirSync(itemsDir)
  .filter((file) => file.endsWith(".json"))
  .map((file) => ({ path: join(itemsDir, file), card: readJson(join(itemsDir, file)) }));
const cubeKeys = readdirSync(cubesDir);
const cubes = new Map(
  cubeKeys.map((key) => [
    key,
    {
      cubeNames: new Set(
        cards.filter(({ card }) => card.presentInCubes.includes(key)).map(({ card }) => frontName(card.name)),
      ),
      archetypeNames: new Map(
        readJson(join(cubesDir, key, "cube-meta.json")).archetypes.map(({ id, name }) => [id, name]),
      ),
    },
  ]),
);
const missingIn = (card) =>
  card.presentInCubes.filter((key) => !hasFullAnalysis(card.cubeAnalyses[key]));

function applyNotes(file) {
  const byName = new Map(cards.map((entry) => [frontName(entry.card.name), entry]));
  const errors = [];
  const touched = new Set();
  for (const note of parseKnowledge(readFileSync(file, "utf8"))) {
    const entry = byName.get(frontName(note.name));
    try {
      if (!entry) throw new Error(`${note.name}: unknown card`);
      const { card } = entry;
      if (note.summary) {
        if (isGenericText(note.summary)) throw new Error(`${note.name}: generic summary`);
        card.objectiveAnalysis.summary = note.summary;
      }
      if (note.quadrants) card.objectiveAnalysis.quadrantStrengths = parseQuadrants(note.quadrants);
      if (note.analysis) {
        const targets = card.presentInCubes.filter(
          (key) => MATCHUP_ARCHETYPES[key] && (force || !hasFullAnalysis(card.cubeAnalyses[key])),
        );
        for (const key of targets) {
          const { dropped, ...content } = analysisForCube(note, key, {
            ...cubes.get(key),
            isLand: card.isLand,
          });
          if (dropped.length) console.log(`  ${note.name} [${key}] absent: ${dropped.join(", ")}`);
          Object.assign(card.cubeAnalyses[key], content);
        }
      }
      touched.add(entry);
    } catch (error) {
      errors.push(error.message);
    }
  }
  // A refused note leaves its card file untouched on disk; the others are written.
  const refused = new Set(errors.map((message) => message.split(": ")[0]));
  let written = 0;
  for (const { path, card } of touched) {
    if (refused.has(frontName(card.name))) continue;
    writeFileSync(path, JSON.stringify(card, null, 2) + "\n", "utf8");
    written += 1;
  }
  for (const message of errors) console.error(`✗ ${message}`);
  console.log(`✓ ${written} cards written, ${errors.length} refused`);
  if (errors.length) process.exitCode = 1;
}

function printNext(scope, limit) {
  const wanted = cards.filter(({ card }) => {
    if (scope === "pool") return isGenericText(card.objectiveAnalysis.summary);
    const missing = missingIn(card);
    return scope === "shared" ? missing.length > 1 : missing.includes(scope);
  });
  const order = (card) =>
    `${card.isLand ? 1 : 0}${card.colorIdentity.length > 1 ? "Z" : (card.colorIdentity[0] ?? "Y")}`;
  wanted.sort(
    (a, b) =>
      order(a.card).localeCompare(order(b.card)) ||
      a.card.typeLine.localeCompare(b.card.typeLine) ||
      a.card.name.localeCompare(b.card.name),
  );
  console.log(`# ${wanted.length} cards left in ${scope}`);
  for (const { card } of wanted.slice(0, limit)) {
    const size = card.power !== undefined ? ` ${card.power}/${card.toughness}` : "";
    const plans = scope === "pool" ? "" : ` [${missingIn(card).flatMap((key) => card.cubeAnalyses[key].archetypes.filter((id) => !id.endsWith("_staple"))).map((id) => id.replace("nico:", "n:").replace("papayou:", "p:")).join(",")}]`;
    console.log(
      `${frontName(card.name)} ${card.manaCost || "-"} ${card.typeLine}${size}${plans} :: ${card.oracleText.replace(/\([^)]*\)/gu, "").replace(/\s*\n\s*/gu, " / ")}`,
    );
  }
}

function report() {
  for (const key of cubeKeys) {
    const own = cards.filter(({ card }) => card.presentInCubes.includes(key));
    const done = own.filter(({ card }) => hasFullAnalysis(card.cubeAnalyses[key])).length;
    const { maybeboard } = readJson(join(cubesDir, key, "cube-suggestions.json"));
    const noted = maybeboard.filter((item) => item.curatorNote).length;
    const voiced = own.filter(({ card }) => voicesFor(card.name).length > 0).length;
    const stale = own.filter(
      ({ card }) => stalePartners(card.cubeAnalyses[key], cubes.get(key).cubeNames).length > 0,
    );
    console.log(
      `${key.padEnd(26)} cartes ${done}/${own.length}   maybeboard ${noted}/${maybeboard.length}   voix ${voiced}/${own.length}   à relire ${stale.length}`,
    );
    if (args.includes("--stale"))
      for (const { card } of stale)
        console.log(
          `  ${frontName(card.name)} : ${stalePartners(card.cubeAnalyses[key], cubes.get(key).cubeNames).join(", ")}`,
        );
  }
  const summaries = cards.filter(({ card }) => !isGenericText(card.objectiveAnalysis.summary)).length;
  console.log(`${"pool global".padEnd(26)} résumés ${summaries}/${cards.length}`);
}

if (option("--apply")) applyNotes(resolve(option("--apply")));
else if (option("--next")) printNext(option("--next"), Number(option("--limit") ?? 30));
else report();

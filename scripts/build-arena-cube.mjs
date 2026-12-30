// Builds the Arena cube reference used by the Lumen coach. This cube is never published on the
// site: it lives outside data/cubes/, which feeds the community pages and is served publicly.
//   node scripts/build-arena-cube.mjs           rewrites cards.json and the human-readable page
//   node scripts/build-arena-cube.mjs --check   fails when they no longer match the sources
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = process.cwd();
const directory = resolve(root, "data/arena-cubes/arena_powered");
const statsFile = "data/arena-cubes/arena_powered/17lands-premier.json";
const read = (path) => readFileSync(path, "utf8");
const list = JSON.parse(read(resolve(directory, "list.json")));
const guide = JSON.parse(read(resolve(directory, "guide.json")));
const stats = JSON.parse(read(resolve(root, statsFile)));

/** Below this many observations a win rate says more about luck than about the card. */
const MIN_GAMES = 500;
const front = (name) => name.split(" // ")[0].normalize("NFKC").toLowerCase();
const observed = new Map(Object.entries(stats.cards).map(([name, pair]) => [front(name), pair]));

const problems = [];
const names = Object.values(list.sections).flat();
if (names.length !== 540) problems.push(`540 cartes attendues, ${names.length} trouvées.`);
if (new Set(names).size !== names.length) problems.push("Une carte apparaît deux fois.");

const cards = Object.entries(list.sections).flatMap(([section, sectionNames]) =>
  sectionNames.map((name) => {
    const [wins, games] = observed.get(front(name)) ?? [0, 0];
    return {
      name,
      section,
      ...(games >= MIN_GAMES
        ? { gihWinRate: Math.round((wins / games) * 1000) / 10, gihGames: games }
        : {}),
      archetypes: guide.archetypes
        .filter((a) => name in a.key || a.support.includes(name))
        .map((a) => ({ id: a.id, role: name in a.key ? "key" : "support" })),
    };
  }),
);
const byName = new Map(cards.map((card) => [card.name, card]));

const ids = new Set();
for (const archetype of guide.archetypes) {
  if (ids.has(archetype.id)) problems.push(`Archétype en double : ${archetype.id}.`);
  ids.add(archetype.id);
  const keys = Object.keys(archetype.key);
  for (const name of [...keys, ...archetype.support])
    if (!byName.has(name)) problems.push(`${archetype.id} : « ${name} » n'est pas dans le cube.`);
  for (const name of archetype.support)
    if (keys.includes(name)) problems.push(`${archetype.id} : « ${name} » est clé et support.`);
}
if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exit(1);
}

const rate = (name) => {
  const card = byName.get(name);
  return card.gihWinRate
    ? `${card.gihWinRate.toFixed(1).replace(".", ",")} %`
    : "pas de statistiques";
};
const mean = (stats.period ?? "") || `${stats.start} au ${stats.end}`;
const COLORS = { W: "blanc", U: "bleu", B: "noir", R: "rouge", G: "vert" };
const page = `# ${guide.name}, édition de décembre 2026

Fichier généré par \`node scripts/build-arena-cube.mjs\` à partir de \`data/arena-cubes/arena_powered/\`. Modifier \`guide.json\`, pas cette page.

Ce cube sert de base au coach de Lumen. Il n'est pas présenté sur le site, réservé aux cubes de la communauté.

${guide.summary}

## Principes

${guide.principles.map((line) => `- ${line}`).join("\n")}

## Archétypes

Les pourcentages sont des taux de victoire observés quand la carte est en main de départ ou piochée (17Lands, Premier, ${mean}). Ils ne prouvent pas qu'une carte fait gagner. Les plans et les rôles sont un travail d'analyse, pas une mesure.

${guide.archetypes
  .map(
    (a) => `### ${a.name}

Couleurs : ${a.colors.map((c) => COLORS[c]).join(", ")}.

${a.plan}

**Il te faut** : ${a.needs.join(" ; ")}.

**Piège** : ${a.pitfall}

| Carte clé | Rôle | Victoires |
| --- | --- | --- |
${Object.entries(a.key)
  .map(([name, why]) => `| ${name} | ${why} | ${rate(name)} |`)
  .join("\n")}

**En soutien** : ${a.support.join(", ")}.
`,
  )
  .join("\n")}
## Sources

- Liste : [Wizards of the Coast, décembre 2026](${guide.listSource}), relevée le ${list.capturedAt}.
- Statistiques : [17Lands](https://www.17lands.com/public_datasets), licence [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), ${stats.games.toLocaleString("fr-FR").replace(/\s/g, " ")} parties. ${cards.filter((c) => c.gihWinRate).length} cartes sur 540 ont assez d'observations.
`;

const outputs = [
  [
    resolve(directory, "cards.json"),
    `${JSON.stringify({ schemaVersion: 1, cubeKey: guide.cubeKey, edition: guide.edition, statsSource: stats.source, statsPeriod: mean, cards }, null, 1)}\n`,
  ],
  [resolve(root, "docs/cubes/arena-powered-cube.md"), page],
];
if (process.argv.includes("--check")) {
  const stale = outputs.filter(([path, content]) => {
    try {
      return read(path).replaceAll("\r\n", "\n") !== content;
    } catch {
      return true;
    }
  });
  if (stale.length > 0) {
    console.error(`À régénérer : ${stale.map(([path]) => path).join(", ")}`);
    process.exit(1);
  }
} else for (const [path, content] of outputs) writeFileSync(path, content);
console.log(`Cube Arena : ${cards.length} cartes, ${guide.archetypes.length} archétypes.`);

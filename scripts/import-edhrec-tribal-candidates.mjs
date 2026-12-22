// Imports high-synergy tribal cards from EDHREC tribal tag pages into data/cards/items/
// and writes versioned EDHREC tribal provenance to data/benchmarks/edhrec-tribal-benchmarks.json.
//
// Discovery: EDHREC tribal tag JSON pages (https://json.edhrec.com/pages/tags/<tag>.json) for every
// tribe supported by titou_tribal. Each candidate must belong to or support that tribe (or be a
// Changeling / universal tribal glue card) and remain playable in 1v1 Cube (no Commander-only text).
// Strength: CubeCobra card Elo calibrated through the frozen isotonic curve
// (data/power-rankings/cubecobra-calibration-v1.json), preserving the global power scale.
//
// Usage: node --experimental-strip-types scripts/import-edhrec-tribal-candidates.mjs [--per-tribe 15] [--apply]
// Then run `npm run data:sync`.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  MIN_RELIABLE_PICK_COUNT,
  buildCatalogItem,
  extractCubeCobraCard,
  scoreFromElo,
} from "./lib/catalog-item.mjs";

const rootDir = process.cwd();
const USER_AGENT = "DraftMaster/0.1 (+https://github.com/tristanlenours/DraftMaster)";
const REQUEST_DELAY_MS = 140;

const TRIBAL_TAGS = [
  { tag: "wolves", tribes: ["Wolf", "Werewolf"], label: "Loups & Garous", minCmdDecks: 20 },
  { tag: "werewolves", tribes: ["Werewolf", "Wolf"], label: "Loups & Garous", minCmdDecks: 15 },
  { tag: "goblins", tribes: ["Goblin"], label: "Gobelins", minCmdDecks: 100 },
  { tag: "vampires", tribes: ["Vampire"], label: "Vampires", minCmdDecks: 100 },
  { tag: "elves", tribes: ["Elf"], label: "Elfes", minCmdDecks: 100 },
  { tag: "angels", tribes: ["Angel"], label: "Anges", minCmdDecks: 100 },
  { tag: "clerics", tribes: ["Cleric"], label: "Clercs", minCmdDecks: 30 },
  { tag: "dragons", tribes: ["Dragon"], label: "Dragons", minCmdDecks: 100 },
  { tag: "humans", tribes: ["Human"], label: "Humains", minCmdDecks: 100 },
  { tag: "wizards", tribes: ["Wizard"], label: "Sorciers", minCmdDecks: 80 },
  {
    tag: "shapeshifters",
    tribes: ["Shapeshifter"],
    label: "Changelins & Liant",
    minCmdDecks: 20,
    includeUniversal: true,
  },
];

const RELEVANT_HEADERS = new Set([
  "Top Commanders",
  "Top Cards",
  "High Lift Cards",
  "Creatures",
  "Instants",
  "Sorceries",
  "Enchantments",
  "Planeswalkers",
  "Utility Artifacts",
  "Utility Lands",
]);

const IRREGULAR_PLURALS = {
  Dwarf: "dwarves",
  Elf: "elves",
  Werewolf: "werewolves",
  Wolf: "wolves",
};

const COMMANDER_ONLY_PATTERNS = [
  /\bcommand zone\b/i,
  /\bcommanders?\b/i,
  /\bpartner with\b/i,
  /\bchoose a background\b/i,
  /\blieutenant\b/i,
  /\bmyriad\b/i,
  /\bgoad(?:ed|s|ing)?\b/i,
  /\bwill of the council\b/i,
  /\bcouncil's dilemma\b/i,
  /\btempting offer\b/i,
  /\bjoin forces\b/i,
  /\bfriend or foe\b/i,
  /\bstarting life total\b/i,
  /\bvoting\b/i,
  /\bvote\b/i,
  /\battack(?:s|ing)? another player\b/i,
  /\beach player chooses\b/i,
  /\bsecret council\b/i,
];

function readArgs(argv) {
  const options = { apply: false, perTribe: 15, minSynergy: 0.25 };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--apply") options.apply = true;
    else if (arg === "--per-tribe") options.perTribe = Number(argv[(index += 1)]);
    else if (arg === "--min-synergy") options.minSynergy = Number(argv[(index += 1)]);
    else throw new Error(`Unknown argument ${arg}`);
  }
  if (!Number.isInteger(options.perTribe) || options.perTribe < 1) {
    throw new Error("--per-tribe expects a positive integer");
  }
  if (!Number.isFinite(options.minSynergy) || options.minSynergy < 0 || options.minSynergy > 1) {
    throw new Error("--min-synergy expects a number in [0, 1]");
  }
  return options;
}

const options = readArgs(process.argv.slice(2));
const readJson = (path) => JSON.parse(readFileSync(resolve(rootDir, path), "utf8"));
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

const calibration = readJson("data/power-rankings/cubecobra-calibration-v1.json");
const itemsDir = resolve(rootDir, "data/cards/items");
const existingItems = readdirSync(itemsDir)
  .filter((file) => file.endsWith(".json"))
  .map((file) => JSON.parse(readFileSync(join(itemsDir, file), "utf8")));
const knownOracleIds = new Set(existingItems.map((card) => card.oracleId));
const knownByName = new Map(existingItems.map((card) => [card.name.toLowerCase(), card]));
const titouCubeNames = new Set(
  existingItems
    .filter((card) => card.presentInCubes?.includes("titou_tribal"))
    .map((card) => card.name.toLowerCase()),
);
const isKnown = (scryfall) =>
  knownOracleIds.has(scryfall.oracle_id) || knownByName.has(scryfall.name.toLowerCase());

async function fetchJson(url, init = {}) {
  const response = await fetch(url, {
    ...init,
    headers: { Accept: "application/json", "User-Agent": USER_AGENT, ...(init.headers ?? {}) },
  });
  if (response.status === 404) return undefined;
  if (!response.ok) throw new Error(`HTTP ${String(response.status)} for ${url}`);
  return response.json();
}

function getOracleText(scryfall) {
  if (typeof scryfall.oracle_text === "string") return scryfall.oracle_text;
  return (scryfall.card_faces ?? []).map((face) => face.oracle_text ?? "").join("\n//\n");
}

function stripReminderText(text) {
  return text
    .replace(/\([^)]*\)/g, "")
    .replace(/\bcleric,\s*rogue,\s*warrior,\s*(?:and|or)\s*wizard\b/gi, "");
}

function namesTribe(text, tribe) {
  const singular = tribe.toLowerCase();
  const plural = IRREGULAR_PLURALS[tribe] ?? `${singular}s`;
  return new RegExp(`\\b(?:${singular}|${plural})\\b`, "i").test(text);
}

function isChangeling(scryfall) {
  const text = getOracleText(scryfall).toLowerCase();
  const typeLine = (scryfall.type_line ?? "").toLowerCase();
  return (
    typeLine.includes("changeling") ||
    text.includes("changeling") ||
    text.includes("every creature type")
  );
}

function isUniversalTribal(scryfall) {
  const text = stripReminderText(getOracleText(scryfall)).toLowerCase();
  const chooses =
    text.includes("choose a creature type") || text.includes("chosen creature type");
  if (!chooses) return false;
  const typeLine = (scryfall.type_line ?? "").toLowerCase();
  if (typeLine.includes("creature")) {
    return text.includes("is the chosen type") || text.includes("of the chosen type");
  }
  return !text.includes("opponents control");
}

function isCube1v1Playable(scryfall) {
  if (!scryfall || scryfall.layout === "art_series" || scryfall.layout === "token") return false;
  if (scryfall.border_color === "silver" || scryfall.set_type === "funny") return false;
  if (scryfall.legalities?.commander !== "legal") return false;
  if (scryfall.digital) return false;
  const typeLine = scryfall.type_line ?? "";
  if (/\bBasic\b/i.test(typeLine)) return false;
  // Filter out overcosted 8+ mana Commander spells except Dragons/Angels where ramp supports up to 7.
  const maxCmc = /\b(Dragon|Angel)\b/i.test(typeLine) ? 7 : 6;
  if ((scryfall.cmc ?? 0) > maxCmc) return false;

  const text = stripReminderText(getOracleText(scryfall));
  if (COMMANDER_ONLY_PATTERNS.some((pattern) => pattern.test(text))) return false;
  return true;
}

function matchesTagTribe(scryfall, tagConfig) {
  if (isChangeling(scryfall) || isUniversalTribal(scryfall)) {
    return Boolean(tagConfig.includeUniversal);
  }
  const typeLine = scryfall.type_line ?? "";
  const text = stripReminderText(getOracleText(scryfall));
  return tagConfig.tribes.some(
    (tribe) => namesTribe(typeLine, tribe) || namesTribe(text, tribe),
  );
}

async function fetchScryfallByNames(names) {
  const unique = [...new Set(names)];
  const byLowerName = new Map();
  for (let index = 0; index < unique.length; index += 75) {
    const chunk = unique.slice(index, index + 75);
    const json = await fetchJson("https://api.scryfall.com/cards/collection", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifiers: chunk.map((name) => ({ name })) }),
    });
    for (const card of json?.data ?? []) {
      byLowerName.set(card.name.toLowerCase(), card);
      // Also map front face name for DFC / split cards so EDHREC front-face names resolve.
      if (card.card_faces?.[0]?.name) {
        byLowerName.set(card.card_faces[0].name.toLowerCase(), card);
      }
    }
    await sleep(REQUEST_DELAY_MS);
  }
  return byLowerName;
}

async function fetchCubeCobraEvidence(scryfallId) {
  const response = await fetch(`https://cubecobra.com/tool/card/${scryfallId}`, {
    headers: { "User-Agent": USER_AGENT },
  });
  if (!response.ok) return undefined;
  return extractCubeCobraCard(await response.text());
}

// 1. Fetch all 11 EDHREC tribal tag pages
console.log(`🌐 Fetching ${String(TRIBAL_TAGS.length)} EDHREC tribal pages...`);
const rawByTag = new Map();
const allCandidateNames = new Set();

for (const tagConfig of TRIBAL_TAGS) {
  const page = await fetchJson(`https://json.edhrec.com/pages/tags/${tagConfig.tag}.json`);
  const cardlists = page?.container?.json_dict?.cardlists ?? [];
  const entries = new Map();
  for (const list of cardlists) {
    if (!RELEVANT_HEADERS.has(list.header)) continue;
    const isCommanderList = list.header === "Top Commanders";
    for (const view of list.cardviews ?? []) {
      const name = view?.name?.trim();
      // Skip partner pair entries ("Commander A // Commander B")
      if (!name || (isCommanderList && name.includes(" // "))) continue;
      const lower = name.toLowerCase();
      const numDecks = Number(view.num_decks ?? 0);
      const potentialDecks = Number(view.potential_decks ?? 0);
      const inclusionRate =
        potentialDecks > 0 ? Math.min(1, numDecks / potentialDecks) : 0;
      const synergy = Number.isFinite(view.synergy) ? Number(view.synergy) : 0;

      const qualifies = isCommanderList
        ? numDecks >= tagConfig.minCmdDecks
        : synergy >= options.minSynergy && numDecks >= 15;
      if (!qualifies) continue;

      const existing = entries.get(lower);
      if (!existing) {
        entries.set(lower, {
          name,
          tag: tagConfig.tag,
          tribes: tagConfig.tribes,
          synergy,
          numDecks,
          potentialDecks,
          inclusionRate,
          isTopCommander: isCommanderList,
          commanderRank: isCommanderList ? Number(view.rank ?? 99) : undefined,
        });
      } else {
        existing.synergy = Math.max(existing.synergy, synergy);
        existing.numDecks = Math.max(existing.numDecks, numDecks);
        existing.inclusionRate = Math.max(existing.inclusionRate, inclusionRate);
        if (isCommanderList) {
          existing.isTopCommander = true;
          existing.commanderRank = Math.min(
            existing.commanderRank ?? 99,
            Number(view.rank ?? 99),
          );
        }
      }
      allCandidateNames.add(name);
    }
  }
  rawByTag.set(tagConfig.tag, entries);
  console.log(`  · ${tagConfig.tag.padEnd(14)} → ${String(entries.size).padStart(3)} high-synergy raw entries`);
  await sleep(REQUEST_DELAY_MS);
}

// 2. Resolve Scryfall metadata for all candidates in batches
console.log(`🔎 Resolving ${String(allCandidateNames.size)} unique card names on Scryfall...`);
const scryfallByLowerName = await fetchScryfallByNames([...allCandidateNames]);
console.log(`✅ Resolved ${String(scryfallByLowerName.size)} Scryfall entries.`);

// 3. Filter for 1v1 Cube playability + authentic tribe match, and compute EDHREC tribal benchmark
const benchmarkCards = new Map();
const selectedMissingByOracleId = new Map();

function commanderSynergy(rank) {
  if (rank <= 3) return 0.78;
  if (rank <= 6) return 0.68;
  if (rank <= 10) return 0.58;
  return 0.48;
}

function tribalDiscoveryScore(entry, scryfall) {
  // Prefer high EDHREC tribal synergy, strong adoption, top tribal commanders, and smooth 1v1 curve.
  const effectiveSynergy = entry.isTopCommander
    ? Math.max(entry.synergy, commanderSynergy(entry.commanderRank ?? 99))
    : entry.synergy;
  const deckSignal = Math.min(1, Math.log10(Math.max(10, entry.numDecks)) / 3.5);
  const curveBonus =
    (scryfall.cmc ?? 4) <= 3 ? 0.12 : (scryfall.cmc ?? 4) <= 4 ? 0.07 : (scryfall.cmc ?? 4) <= 5 ? 0.02 : -0.04;
  const commanderBonus = entry.isTopCommander ? 0.08 : 0;
  return effectiveSynergy * 0.65 + deckSignal * 0.25 + entry.inclusionRate * 0.1 + curveBonus + commanderBonus;
}

for (const tagConfig of TRIBAL_TAGS) {
  const entries = rawByTag.get(tagConfig.tag);
  const valid = [];

  for (const entry of entries.values()) {
    const scryfall = scryfallByLowerName.get(entry.name.toLowerCase());
    if (!scryfall) continue;
    if (!isCube1v1Playable(scryfall)) continue;
    if (!matchesTagTribe(scryfall, tagConfig)) continue;

    const canonicalName = scryfall.name;
    const lowerCanonical = canonicalName.toLowerCase();
    const effectiveSynergy = entry.isTopCommander
      ? Math.max(entry.synergy, commanderSynergy(entry.commanderRank ?? 99))
      : entry.synergy;
    const rankScore = tribalDiscoveryScore(entry, scryfall);
    valid.push({ entry, scryfall, canonicalName, lowerCanonical, effectiveSynergy, rankScore });
  }

  valid.sort((a, b) => b.rankScore - a.rankScore || a.canonicalName.localeCompare(b.canonicalName));

  // Record ALL valid EDHREC tribal cards (even those already in catalog or already in cube)
  // in the benchmark provenance map so existing catalog cards also benefit from EDHREC tribal data.
  for (const item of valid) {
    const key = item.lowerCanonical;
    const existing = benchmarkCards.get(key);
    const roundedSynergy = Math.round(item.effectiveSynergy * 1000) / 1000;
    const roundedInclusion = Math.round(item.entry.inclusionRate * 1000) / 1000;
    if (!existing) {
      benchmarkCards.set(key, {
        name: item.canonicalName,
        oracleId: item.scryfall.oracle_id,
        tribes: [...tagConfig.tribes],
        sourceTags: [tagConfig.tag],
        synergy: roundedSynergy,
        numDecks: item.entry.numDecks,
        inclusionRate: roundedInclusion,
        isTopCommander: item.entry.isTopCommander,
        isUniversalTribal: isChangeling(item.scryfall) || isUniversalTribal(item.scryfall),
      });
    } else {
      existing.tribes = [...new Set([...existing.tribes, ...tagConfig.tribes])];
      existing.sourceTags = [...new Set([...existing.sourceTags, tagConfig.tag])];
      existing.synergy = Math.max(existing.synergy, roundedSynergy);
      existing.numDecks = Math.max(existing.numDecks, item.entry.numDecks);
      existing.inclusionRate = Math.max(existing.inclusionRate, roundedInclusion);
      existing.isTopCommander = existing.isTopCommander || item.entry.isTopCommander;
    }
  }

  // Pick top N missing-from-catalog (and not in titou_tribal) candidates per tribe to import.
  let pickedForTag = 0;
  for (const item of valid) {
    if (pickedForTag >= options.perTribe) break;
    if (titouCubeNames.has(item.lowerCanonical)) continue;
    if (isKnown(item.scryfall)) continue;
    if (!selectedMissingByOracleId.has(item.scryfall.oracle_id)) {
      selectedMissingByOracleId.set(item.scryfall.oracle_id, {
        scryfall: item.scryfall,
        benchmark: benchmarkCards.get(item.lowerCanonical),
        rankScore: item.rankScore,
      });
      pickedForTag += 1;
    }
  }
  console.log(
    `  ✅ ${tagConfig.tag.padEnd(14)}: ${String(valid.length).padStart(3)} valid 1v1 tribal cards, ${String(pickedForTag).padStart(2)} new to import`,
  );
}

console.log(
  `\n📦 ${String(selectedMissingByOracleId.size)} new tribal candidates to grade via CubeCobra (${String(benchmarkCards.size)} total EDHREC tribal benchmark entries).`,
);

async function fetchFirstPrintsByOracleId(cards) {
  const byOracleId = new Map();
  for (let index = 0; index < cards.length; index += 12) {
    const chunk = cards.slice(index, index + 12);
    const clause = chunk
      .map((card) => {
        const frontName = card.card_faces?.[0]?.name ?? card.name;
        return `!"${frontName.replace(/"/g, "")}"`;
      })
      .join(" OR ");
    const query = `is:firstprint game:paper (${clause})`;
    try {
      const json = await fetchJson(
        `https://api.scryfall.com/cards/search?q=${encodeURIComponent(query)}`,
      );
      for (const card of json?.data ?? []) {
        if (!byOracleId.has(card.oracle_id)) {
          byOracleId.set(card.oracle_id, card);
        }
      }
    } catch {
      // Fallback to the resolved printing when a batch query fails.
    }
    await sleep(REQUEST_DELAY_MS);
  }
  return byOracleId;
}

// 4. Resolve first prints and grade new missing candidates on CubeCobra Elo
const selectedList = [...selectedMissingByOracleId.values()];
const firstPrintByOracleId = await fetchFirstPrintsByOracleId(
  selectedList.map((entry) => entry.scryfall),
);
const capturedAt = new Date().toISOString();
const imported = [];
const skipped = [];

const CONCURRENCY = 4;
let cursor = 0;
async function worker() {
  while (cursor < selectedList.length) {
    const current = selectedList[cursor];
    cursor += 1;
    const { scryfall, benchmark } = current;
    const firstPrint = firstPrintByOracleId.get(scryfall.oracle_id) ?? scryfall;
    const cubeCobra = await fetchCubeCobraEvidence(scryfall.id);
    await sleep(REQUEST_DELAY_MS);
    if (!Number.isFinite(cubeCobra?.elo)) {
      skipped.push(`${scryfall.name} (no CubeCobra Elo)`);
      continue;
    }
    const score = scoreFromElo(calibration.blocks, cubeCobra.elo);
    const synergyPct = Math.round((benchmark?.synergy ?? 0) * 100);
    const tribesLabel = (benchmark?.tribes ?? []).join("/");
    const item = buildCatalogItem(
      {
        name: scryfall.name,
        oracleId: scryfall.oracle_id,
        elo: cubeCobra.elo,
        pickCount: cubeCobra.pickCount ?? 0,
        oracleTags: cubeCobra.oracle_tags ?? [],
        cmc: scryfall.cmc,
        summary:
          `Carte tribale ${tribesLabel} issue d'EDHREC (synergie +${String(synergyPct)} %, ${String(benchmark?.numDecks ?? 0)} decks Commander) ; ` +
          `score calibré sur l'Elo CubeCobra (${String(Math.round(cubeCobra.elo))}, ${String(cubeCobra.pickCount ?? 0)} picks).`,
        capturedAt,
      },
      scryfall,
      calibration.blocks,
    );
    if (existsSync(join(itemsDir, `${item.slug}.json`))) {
      skipped.push(`${scryfall.name} (slug ${item.slug} already used)`);
      continue;
    }
    imported.push({
      item,
      benchmark,
      evidence: {
        name: scryfall.name,
        oracle_id: scryfall.oracle_id,
        scryfall_id: scryfall.id,
        elo: cubeCobra.elo,
        popularity: cubeCobra.popularity,
        cubeCount: cubeCobra.cubeCount,
        pickCount: cubeCobra.pickCount ?? 0,
        oracle_tags: cubeCobra.oracle_tags ?? [],
        cmc: scryfall.cmc,
        set: firstPrint.set.toUpperCase(),
        set_name: firstPrint.set_name,
        released_at: firstPrint.released_at,
        rarity: firstPrint.rarity,
        score,
      },
    });
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

const reliableCount = imported.filter(
  ({ evidence }) => evidence.pickCount >= MIN_RELIABLE_PICK_COUNT,
).length;
console.log(
  `\n🧬 ${String(imported.length)} tribal items ready (${String(reliableCount)} with ≥ ${String(MIN_RELIABLE_PICK_COUNT)} picks), ${String(skipped.length)} skipped.`,
);
for (const { item, benchmark, evidence } of [...imported].sort(
  (a, b) => (b.benchmark?.synergy ?? 0) - (a.benchmark?.synergy ?? 0),
)) {
  const synPct = `${String(Math.round((benchmark?.synergy ?? 0) * 100))}%`.padStart(4);
  console.log(
    `  ${item.powerScore.score.toFixed(1).padStart(5)}  syn ${synPct}  [${(benchmark?.tribes ?? []).join("/").padEnd(14)}] ` +
      `${item.name} [${item.colors.join("") || "C"} ${String(item.cmc)}] (${evidence.set} ${evidence.released_at.slice(0, 4)})`,
  );
}
if (skipped.length > 0) {
  console.log(`⏭️ Skipped (${String(skipped.length)}): ${skipped.join("; ")}`);
}

if (!options.apply) {
  console.log("ℹ️ Dry run: pass --apply to write the card documents and EDHREC tribal benchmarks.");
} else {
  for (const { item } of imported) {
    writeFileSync(
      join(itemsDir, `${item.slug}.json`),
      `${JSON.stringify(item, null, 2)}\n`,
      "utf8",
    );
  }

  // Write versioned EDHREC tribal benchmark provenance
  const benchmarksDir = resolve(rootDir, "data/benchmarks");
  mkdirSync(benchmarksDir, { recursive: true });
  const edhrecBenchmarkPath = join(benchmarksDir, "edhrec-tribal-benchmarks.json");
  const sortedCards = Object.fromEntries(
    [...benchmarkCards.entries()].sort(([a], [b]) => a.localeCompare(b)),
  );
  const edhrecDoc = {
    schemaVersion: 1,
    capturedAt,
    source: "https://json.edhrec.com/pages/tags/<tribe>.json",
    targetCubes: ["titou_tribal"],
    tags: TRIBAL_TAGS.map((t) => t.tag),
    cardCount: benchmarkCards.size,
    cards: sortedCards,
  };
  writeFileSync(edhrecBenchmarkPath, `${JSON.stringify(edhrecDoc, null, 2)}\n`, "utf8");

  // Update popular-recent-card-details.json (for oracle tags) and card-release-metadata.json
  const detailsPath = resolve(rootDir, "data/benchmarks/popular-recent-card-details.json");
  const details = existsSync(detailsPath)
    ? JSON.parse(readFileSync(detailsPath, "utf8"))
    : {
        schemaVersion: 1,
        source:
          "https://api.scryfall.com/cards/search (order=edhrec) + https://cubecobra.com/tool/card/<scryfall id>",
        cards: {},
      };
  const releasePath = resolve(rootDir, "data/benchmarks/card-release-metadata.json");
  const releaseMetadata = JSON.parse(readFileSync(releasePath, "utf8"));
  for (const { evidence } of imported) {
    details.cards[evidence.oracle_id] = { ...evidence, capturedAt, source: "edhrec-tribal" };
    if (!releaseMetadata[evidence.name.toLowerCase()]) {
      releaseMetadata[evidence.name.toLowerCase()] = {
        name: evidence.name,
        firstPrintYear: Number(evidence.released_at.slice(0, 4)),
        released_at: evidence.released_at,
        set: evidence.set,
        setName: evidence.set_name,
        rarity: evidence.rarity,
        elo: evidence.elo,
        popularity: evidence.popularity,
        cubeCount: evidence.cubeCount,
      };
    }
  }
  details.cardCount = Object.keys(details.cards).length;
  writeFileSync(detailsPath, `${JSON.stringify(details, null, 2)}\n`, "utf8");
  writeFileSync(releasePath, `${JSON.stringify(releaseMetadata, null, 2)}\n`, "utf8");

  console.log(
    `✅ Wrote ${String(imported.length)} tribal card documents, EDHREC tribal benchmarks (${String(benchmarkCards.size)} cards), and release metadata.`,
  );
}

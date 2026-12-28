// Hand-written card knowledge: compact text format, validation, and coverage of the catalog.
// data/cards/items stays the source of truth; this module only checks what enters it.

/** Matchup keys usable in a note -> archetype id per cube. A key missing from a cube is skipped. */
export const MATCHUP_ARCHETYPES = {
  nico_candyshop: {
    storm: "nico:storm_combo",
    artifacts: "nico:artifact_ramp",
    wheels: "nico:wheels_lock",
    reanimator: "nico:reanimator",
    sneak: "nico:sneak_show",
    twin: "nico:twin_kiki",
    blink: "nico:blink",
    lands: "nico:lands",
    green: "nico:green_ramp",
    aggro: "nico:boros_aggro",
    // Nico has no goblin deck: what is true against small fast creatures is true against Boros.
    goblins: "nico:boros_aggro",
    tempo: "nico:dimir_tempo",
    counters: "nico:selesnya_counters",
  },
  papayou_cube: {
    storm: "papayou:storm",
    artifacts: "papayou:artifacts",
    wheels: "papayou:wheels",
    reanimator: "papayou:reanimator",
    sneak: "papayou:sneak_show",
    twin: "papayou:blink",
    blink: "papayou:blink",
    lands: "papayou:lands",
    green: "papayou:green_ramp",
    aggro: "papayou:boros",
    tempo: "papayou:tempo",
    equipment: "papayou:equipment",
    control: "papayou:azorius",
    sacrifice: "papayou:sacrifice",
    depths: "papayou:depths",
    five: "papayou:five_color",
    humans: "papayou:humans",
    goblins: "papayou:goblins",
    angels: "papayou:angels",
    druid: "papayou:druid",
  },
};

const GENERIC_PATTERNS = [
  /^Sélectionnée? pour /u,
  /^Entrée dans le cube lors/u,
  /· [A-Z0-9]+ \S+ · [A-Z]+\.$/u,
  /carte (?:solide|de premier ordre) offrant un bon tempo/u,
  /^Carte (?:Vintage|commune|High-Power|tribale|sélectionnée)/u,
  /^Nouveauté .+ adoptée par /u,
  /score calibré sur l'Elo/u,
];

export const frontName = (name) => name.split(" // ")[0];

/** True for the sentences importers write when nobody has studied the card yet. */
export function isGenericText(text) {
  return !text || text.length < 25 || GENERIC_PATTERNS.some((pattern) => pattern.test(text));
}

export function hasFullAnalysis(analysis) {
  return Boolean(
    analysis &&
      !isGenericText(analysis.analysis) &&
      analysis.pedagogy?.howToPlay &&
      analysis.pedagogy.keySynergies?.length,
  );
}

const LINE_KEYS = {
  s: "summary",
  q: "quadrants",
  a: "analysis",
  n: "nico_candyshop",
  p: "papayou_cube",
  h: "howToPlay",
  v: "favorable",
  d: "unfavorable",
};

/** Parses `@Card` blocks made of `key|value` lines (see docs/cubes/base-de-connaissance.md). */
export function parseKnowledge(text) {
  const notes = [];
  for (const [index, raw] of text.split(/\r?\n/u).entries()) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    if (line.startsWith("@")) {
      notes.push({ name: line.slice(1).trim(), synergies: [], kryptonites: [] });
      continue;
    }
    const note = notes.at(-1);
    const separator = line.indexOf("|");
    const key = line.slice(0, separator);
    const value = line.slice(separator + 1).trim();
    if (!note || separator < 0) throw new Error(`Line ${index + 1}: unreadable "${line}"`);
    if (key === "+" || key === "-") {
      const [cardName, synergyType, ...rest] = value.split("|").map((part) => part.trim());
      const description = rest.join("|");
      if (!cardName || !synergyType || !description)
        throw new Error(`Line ${index + 1}: partner needs name|type|description`);
      (key === "+" ? note.synergies : note.kryptonites).push({
        cardName,
        synergyType,
        description,
      });
    } else if (LINE_KEYS[key]) note[LINE_KEYS[key]] = value;
    else throw new Error(`Line ${index + 1}: unknown key "${key}"`);
  }
  return notes;
}

export function parseQuadrants(value) {
  const parts = value.split(/\s+/u).map((part) => Number(part) / 10);
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n) || n < 1 || n > 5))
    throw new Error(`Quadrants must be four numbers from 10 to 50, got "${value}"`);
  const [opening, developing, parity, behind] = parts;
  return { opening, developing, parity, behind };
}

function parseMatchups(value, cubeKey, archetypeNames) {
  if (!value) return [];
  const seen = new Set();
  return value.split(";").flatMap((part) => {
    const [key, ...reason] = part.split(":");
    const known = Object.values(MATCHUP_ARCHETYPES).some((keys) => key.trim() in keys);
    if (!known || reason.length === 0) throw new Error(`Unknown matchup "${part.trim()}"`);
    const name = archetypeNames.get(MATCHUP_ARCHETYPES[cubeKey]?.[key.trim()]);
    if (!name || seen.has(name)) return [];
    seen.add(name);
    return [`${name} : ${reason.join(":").trim()}`];
  });
}

/**
 * Builds the analysis of one cube from a note, or throws when the note does not hold there.
 * `cubeNames` holds the front names of the cards really played in the cube.
 */
export function analysisForCube(note, cubeKey, { cubeNames, archetypeNames, isLand }) {
  const body = [note.analysis, note[cubeKey]].filter(Boolean).join(" ");
  if (isGenericText(body) || !note.howToPlay)
    throw new Error(`${note.name}: analysis (a) and how to play (h) are required`);
  const inCube = (partner) =>
    cubeNames.has(frontName(partner.cardName)) && frontName(partner.cardName) !== note.name;
  const keySynergies = note.synergies.filter(inCube);
  const kryptonites = note.kryptonites.filter(inCube);
  if (keySynergies.length === 0) throw new Error(`${note.name}: no partner in ${cubeKey}`);
  if (kryptonites.length === 0 && !isLand)
    throw new Error(`${note.name}: no kryptonite in ${cubeKey}`);
  const favorable = parseMatchups(note.favorable, cubeKey, archetypeNames);
  const unfavorable = parseMatchups(note.unfavorable, cubeKey, archetypeNames);
  return {
    analysis: body,
    pedagogy: {
      howToPlay: note.howToPlay,
      keySynergies,
      ...(kryptonites.length > 0 ? { kryptonites } : {}),
      ...(favorable.length + unfavorable.length > 0
        ? { matchups: { favorable, unfavorable } }
        : {}),
    },
    dropped: [...note.synergies, ...note.kryptonites]
      .filter((partner) => !inCube(partner))
      .map(({ cardName }) => cardName),
  };
}

/** Partners named by an analysis that are no longer played in its cube. */
export function stalePartners(analysis, cubeNames) {
  const { keySynergies = [], kryptonites = [] } = analysis?.pedagogy ?? {};
  return [...keySynergies, ...kryptonites]
    .map(({ cardName }) => cardName)
    .filter((name) => !cubeNames.has(frontName(name)));
}

export const MAYBEBOARD_VERDICTS = ["adopter", "tester", "passer"];

/**
 * Joins the hand-written opinions of maybeboard-notes.json to the generated suggestions.
 * A note outlives a suggestion that leaves the list, so it is still there if the card comes back.
 */
export function withCuratorNotes(maybeboard, notesDocument) {
  const notes = notesDocument?.notes ?? {};
  return maybeboard.map((item) => {
    const curatorNote = notes[item.card.name];
    if (!curatorNote) return item;
    if (!MAYBEBOARD_VERDICTS.includes(curatorNote.verdict) || isGenericText(curatorNote.note))
      throw new Error(`${item.card.name}: a maybeboard note needs a verdict and a real sentence`);
    return { ...item, curatorNote };
  });
}

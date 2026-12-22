import { beforeAll, describe, expect, it } from "vitest";

import { assembleCube, shortlist } from "../../../src/cube-creation/assemble.ts";
import { askConcept, readChoice, readConcept } from "../../../src/cube-creation/concept.ts";
import { COLORS, loadCardLibrary, type CardLibrary } from "../../../src/cube-creation/library.ts";
import type { CubeSize, PowerLevel } from "../../../src/cube-creation/types.ts";
import { conceptAnswer } from "../../helpers/cube-creation.ts";

let library: CardLibrary;
beforeAll(async () => {
  library = await loadCardLibrary(process.cwd());
});

function build(power: PowerLevel, size: CubeSize) {
  const pool = library.cardsFor(power);
  const read = readConcept(conceptAnswer(), pool);
  if (!read) throw new Error("concept refused");
  const { archetypes } = read.concept;
  const choices = archetypes.map((archetype) => {
    const ids = shortlist(pool, archetype).map((card) => card.oracleId);
    return { keys: ids.slice(0, 7), supports: ids.slice(7, 21) };
  });
  return { pool, archetypes, choices, cube: assembleCube(pool, size, archetypes, choices) };
}

describe("card library", () => {
  it("keeps one exact printing allowed at the chosen power level", () => {
    for (const card of library.cardsFor("peasant"))
      expect(["common", "uncommon"]).toContain(card.source.details.rarity);
    const names = (power: PowerLevel) => library.cardsFor(power).map((card) => card.name);
    expect(names("vintage")).toContain("Black Lotus");
    expect(names("synergy")).not.toContain("Black Lotus");
    expect(names("pauper")).toContain("Counterspell");
    expect(names("pauper")).not.toContain("Black Lotus");
    for (const card of library.cardsFor("vintage")) {
      expect(card.source.details.scryfall_id).toBeTruthy();
      expect(card.source.details.collector_number).toBeTruthy();
    }
  });

  it("knows which colors a land serves", () => {
    const lands = new Map(library.cardsFor("vintage").map((card) => [card.name, card.fixes]));
    expect(lands.get("Tundra")).toEqual(["W", "U"]);
    expect(lands.get("Flooded Strand")).toEqual(["W", "U"]);
    expect(lands.get("Evolving Wilds")).toEqual(COLORS);
    expect(lands.get("Library of Alexandria")).toEqual([]);
  });
});

describe("cube assembly", () => {
  it.each([
    ["pauper", 360],
    ["peasant", 450],
    ["synergy", 540],
    ["vintage", 360],
  ] as const)("builds a balanced %s cube of %i distinct cards", (power, size) => {
    const { pool, cube } = build(power, size);
    const allowed = new Set(pool.map((card) => card.oracleId));
    const ids = cube.cards.map((card) => card.oracleId);
    expect(ids).toHaveLength(size);
    expect(new Set(ids).size).toBe(size);
    expect(ids.every((id) => allowed.has(id))).toBe(true);

    const mono = COLORS.map(
      (color) => cube.cards.filter((card) => !card.isLand && card.colors.join("") === color).length,
    );
    expect(Math.max(...mono) - Math.min(...mono)).toBeLessThanOrEqual(1);
    for (const color of COLORS) {
      const own = cube.cards.filter((card) => !card.isLand && card.colors.join("") === color);
      const share = own.filter((card) => card.isCreature).length / own.length;
      expect(share).toBeGreaterThan(0.3);
      expect(share).toBeLessThan(0.75);
      expect(own.filter((card) => card.isInteraction).length).toBeGreaterThanOrEqual(5);
      expect(own.filter((card) => card.cmc <= 2).length / own.length).toBeGreaterThan(0.3);
    }
    const lands = cube.cards.filter((card) => card.isLand);
    expect(lands.every((card) => card.fixes.length > 1)).toBe(true);
    const duals = cube.archetypes.map(
      ({ colors }) => lands.filter((card) => card.fixes.join("") === colors.join("")).length,
    );
    expect(new Set(duals).size).toBe(1);
  });

  it("retains most of the cards the AI named and lists only cards of the cube", () => {
    const { cube, choices } = build("synergy", 450);
    const ids = new Set(cube.cards.map((card) => card.oracleId));
    const named = choices.flatMap((choice) => choice.keys);
    expect(named.filter((id) => ids.has(id)).length / named.length).toBeGreaterThan(0.8);
    for (const archetype of cube.archetypes) {
      const members = [...archetype.keys, ...archetype.supports];
      expect(members.every((id) => ids.has(id))).toBe(true);
      expect(new Set(members).size).toBe(members.length);
      expect(archetype.keys.length).toBeGreaterThan(0);
      expect(members.length).toBeLessThanOrEqual(45);
    }
  });

  it("gives the same cube for the same choices", () => {
    const names = () => build("peasant", 360).cube.cards.map((card) => card.name);
    expect(names()).toEqual(names());
  });

  it("refuses a size the library cannot fill, with the number of missing cards", () => {
    expect(() => build("pauper", 540)).toThrow(/il en manque \d+/u);
  });
});

describe("AI answers", () => {
  it("ignores unknown identifiers, duplicates and invented cards", () => {
    const candidates = library.cardsFor("pauper").slice(0, 5);
    const choice = readChoice(
      { cles: ["a1", "a1", "a99", "Black Lotus", 4], soutiens: ["a1", "a2"] },
      candidates,
    );
    expect(choice).toEqual({
      keys: [candidates[0]?.oracleId],
      supports: [candidates[1]?.oracleId],
    });
    expect(readChoice({ cles: ["a99"] }, candidates)).toBeNull();
    expect(readChoice("non", candidates)).toBeNull();
  });

  it("completes a forgotten pair, drops an unknown tribe and says both", () => {
    const answer = conceptAnswer();
    answer.archetypes = answer.archetypes.slice(1);
    Object.assign(answer.archetypes[0] ?? {}, { tribu: "Kithkin" });
    const read = readConcept(answer, library.cardsFor("synergy"));
    expect(read?.concept.archetypes).toHaveLength(10);
    expect(read?.concept.archetypes[0]?.name).toBe("Azorius Vol");
    expect(read?.warnings.join("\n")).toMatch(/Azorius Vol : archétype standard/u);
    expect(read?.refusals.join("\n")).toMatch(/Kithkin/u);
  });

  it("gives a place to every tribe asked for, or says why not", () => {
    const pool = library.cardsFor("synergy");
    const answer = { ...conceptAnswer(), tribus_citees: ["Elf", "dragon", "Kithkin"] };
    const read = readConcept(answer, pool);
    const pairsOf = (tribe: string) =>
      read?.concept.archetypes
        .filter((archetype) => archetype.tribe === tribe)
        .map(({ colors }) => colors);
    expect(pairsOf("Elf")).toHaveLength(2);
    expect(pairsOf("Elf")?.every((colors) => colors.includes("G"))).toBe(true);
    expect(pairsOf("Dragon")?.every((colors) => colors.includes("R"))).toBe(true);
    expect(read?.refusals).toEqual([
      expect.stringMatching(/^Pas de tribu Kithkin : \d+ créature/u),
    ]);

    const { archetypes } = read?.concept ?? { archetypes: [] };
    const cube = assembleCube(pool, 450, archetypes, []);
    const elves = cube.cards.filter((card) => card.subtypes.includes("Elf"));
    expect(elves.length).toBeGreaterThanOrEqual(20);
  });

  it("has the texts written again without what the library cannot give", async () => {
    const prompts: string[] = [];
    const ask = (_system: string, user: string) => {
      prompts.push(user);
      const content =
        prompts.length === 1
          ? { ...conceptAnswer(), nom: "Les Kithkin", tribus_citees: ["Kithkin"] }
          : conceptAnswer();
      return Promise.resolve({ success: true, content, provider: "Test" });
    };
    const brief = { idea: "Un cube de Kithkin", size: 360, power: "synergy" } as const;
    const result = await askConcept(ask, brief, library.cardsFor("synergy"));
    expect(prompts).toHaveLength(2);
    expect(prompts[1]).toMatch(/IMPOSSIBLE[^]*Kithkin/u);
    expect(result.concept.name).toBe("Cube des copains");
    expect(result.refusals).toEqual([expect.stringMatching(/Kithkin/u)]);
  });

  it("does not name an archetype after a tribe its colors cannot carry", () => {
    const content = conceptAnswer();
    const [azorius] = content.archetypes;
    if (azorius) Object.assign(azorius, { nom: "Vol des elfes", tribu: "Elf", plan: "Des elfes" });
    const read = readConcept(content, library.cardsFor("synergy"));
    const archetype = read?.concept.archetypes.find(({ colors }) => colors.join("") === "WU");
    expect(archetype?.tribe).toBeNull();
    expect(JSON.stringify(archetype)).not.toMatch(/elfes/u);
  });

  it("strips markup from every text and refuses an unusable concept", () => {
    const answer = { ...conceptAnswer(), nom: "<img src=x onerror=alert(1)>  Cube\n des amis" };
    const pool = library.cardsFor("synergy");
    expect(readConcept(answer, pool)?.concept.name).toBe(
      "img src=x onerror=alert(1) Cube des amis",
    );
    expect(readConcept({ ...answer, archetypes: answer.archetypes.slice(0, 4) }, pool)).toBeNull();
    expect(readConcept({ archetypes: "WU" }, pool)).toBeNull();
  });
});

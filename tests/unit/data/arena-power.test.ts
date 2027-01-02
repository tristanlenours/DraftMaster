import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { arenaPower, powerKey, type ArenaPower } from "../../../scripts/lib/arena-power.mjs";

const read = (path: string) => JSON.parse(readFileSync(path, "utf8")) as unknown;

const sources = {
  names: ["Strong", "Weak", "Elo Only", "Text Only"],
  premier: { Strong: [700, 1000], Weak: [400, 1000], Rare: [10, 10] } as Record<
    string,
    [number, number]
  >,
  limitedGrades: [
    { name: "Strong", winrate: 65, gameCount: 1000 },
    { name: "Weak", winrate: 45, gameCount: 1000 },
  ],
  untapped: { Strong: 50, Weak: 30, Dropped: 10 },
  catalog: [
    { name: "Elo Only // Back", powerScore: { score: 50 } },
    { name: "Strong", powerScore: { score: 1 } },
  ],
  estimates: { "Text Only": 4.2 },
};

describe("Arena cube base power", () => {
  it("averages game results and the Untapped score, and shows what each one says", () => {
    const { notes, problems } = arenaPower(sources);
    expect(problems).toEqual([]);
    for (const name of ["strong", "weak"]) {
      const { results = NaN, untapped = NaN } = notes[name]?.parts ?? {};
      expect(notes[name]?.note).toBeCloseTo((results + untapped) / 2, 1);
    }
    expect(notes.strong?.note).toBeGreaterThan(5);
    expect(notes.weak?.note).toBeLessThan(5);
    expect(notes.strong).not.toHaveProperty("catalog");
  });

  it("uses the catalog, then the text, only without a measure, and says so", () => {
    const { notes } = arenaPower(sources);
    expect(notes["elo only"]).toMatchObject({ basis: "catalog", catalog: 50 });
    expect(notes["elo only"]?.note).toBeLessThan(notes.strong?.parts?.untapped ?? 0);
    expect(notes["text only"]).toEqual({ name: "Text Only", note: 4.2, basis: "text" });
    expect(notes.dropped?.basis).toBe("measured");
    expect(notes).not.toHaveProperty("rare");
  });

  it("refuses a cube card without a note and an estimate that no longer serves", () => {
    expect(arenaPower({ ...sources, estimates: {} }).problems).toHaveLength(1);
    expect(
      arenaPower({ ...sources, estimates: { ...sources.estimates, Strong: 5 } }).problems,
    ).toHaveLength(1);
    expect(arenaPower({ ...sources, estimates: { "Text Only": 12 } }).problems).toHaveLength(1);
  });

  // The script reads the whole catalog, which takes longer on a busy machine.
  it("publishes a note for all 540 cards, up to date with its sources", { timeout: 30_000 }, () => {
    const output = execFileSync(process.execPath, ["scripts/build-arena-power.mjs", "--check"], {
      encoding: "utf8",
    });
    expect(output).toContain("Puissance Arena");
    const folder = "data/arena-cubes/arena_powered";
    const { cards } = read(`${folder}/power.json`) as { cards: Record<string, ArenaPower> };
    const { sections } = read(`${folder}/list.json`) as { sections: Record<string, string[]> };
    const names = Object.values(sections).flat();
    expect(names).toHaveLength(540);
    expect(names.filter((name) => !cards[powerKey(name)])).toEqual([]);
    expect(cards.griselbrand).toMatchObject({
      note: 3.516,
      parts: { results: 1.64, untapped: 5.4 },
      untapped: 29,
    });
  });
});

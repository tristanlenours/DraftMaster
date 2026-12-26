import { describe, expect, it } from "vitest";
import { dealOpeningPack, judgePick } from "../../../src/web/opening-pick.js";

const spell = (name: string, score?: number, cubes = ["mine"]) => ({
  name,
  isLand: false,
  presentInCubes: cubes,
  powerScore: score === undefined ? {} : { score },
});

const names = (pack: readonly { name: string }[]) => pack.map(({ name }) => name);

describe("opening pick", () => {
  const cards = ["A", "B", "C", "D", "E", "F"].map((name, index) => spell(name, index));

  it("deals five distinct cards without changing the catalog", () => {
    const pack = dealOpeningPack(cards, "mine");

    expect(new Set(names(pack)).size).toBe(5);
    expect(cards).toHaveLength(6);
  });

  it("replays the same deal from the same random source", () => {
    const deal = () => names(dealOpeningPack(cards, "mine", 3, () => 0));

    expect(deal()).toEqual(["A", "B", "C"]);
    expect(deal()).toEqual(deal());
  });

  it("ignores lands, unrated cards and cards from other cubes", () => {
    const pool = [
      { ...spell("Land", 9), isLand: true },
      spell("Unrated"),
      spell("Elsewhere", 9, ["other"]),
      spell("Eligible", 1),
    ];

    expect(names(dealOpeningPack(pool, "mine"))).toEqual(["Eligible"]);
    expect(dealOpeningPack(pool, "unknown")).toEqual([]);
  });

  it("agrees with the best-rated card and names it otherwise", () => {
    const pack = [spell("Low", 10), spell("High", 40)];

    expect(judgePick(pack, 1)?.agrees).toBe(true);
    expect(judgePick(pack, 0)).toMatchObject({ best: { name: "High" }, agrees: false });
  });

  it("accepts any card tied for the best score", () => {
    const pack = [spell("First", 40), spell("Second", 40)];

    expect(judgePick(pack, 1)).toMatchObject({ best: { name: "Second" }, agrees: true });
  });

  it("returns nothing for a card outside the pack", () => {
    expect(judgePick([spell("Only", 1)], 4)).toBeNull();
    expect(judgePick([], 0)).toBeNull();
  });
});

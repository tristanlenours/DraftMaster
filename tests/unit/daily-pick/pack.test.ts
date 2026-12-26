import { describe, expect, it } from "vitest";

import { dayNumber, dayOf, openDays } from "../../../src/daily-pick/calendar.ts";
import {
  dealOpenPack,
  dealPack,
  PACK_SIZE,
  pickShare,
  ratePack,
  type PackCard,
} from "../../../src/daily-pick/pack.ts";

const card = (name: string, elo: number | null, pickCount = 5000): PackCard => ({
  oracleId: name,
  name,
  elo,
  pickCount,
});
const cube = Array.from({ length: 60 }, (_, index) => card(`card-${String(index)}`, 1200 + index));

describe("dealPack", () => {
  it("deals fifteen distinct cards even when the cube lists a card twice", () => {
    const pack = dealPack([...cube, ...cube], "day");

    expect(new Set(pack.map(({ oracleId }) => oracleId)).size).toBe(PACK_SIZE);
  });

  it("depends on the seed text and not on the order of the list", () => {
    expect(dealPack([...cube].reverse(), "day")).toEqual(dealPack(cube, "day"));
    expect(dealPack(cube, "other day")).not.toEqual(dealPack(cube, "day"));
  });

  it("refuses a cube smaller than a pack", () => {
    expect(() => dealPack(cube.slice(0, 14), "day")).toThrow(RangeError);
  });

  it("looks for a pack with several first picks", () => {
    const uneven = [card("bomb", 2000), card("rival", 1980), ...cube];
    for (const seed of ["a", "b", "c", "d"]) {
      const strong = ratePack(dealOpenPack(uneven, seed)).filter(({ level }) => level === "strong");
      expect(strong.length).toBeGreaterThanOrEqual(2);
    }
  });

  it("still deals when the cube never offers a real choice", () => {
    const steep = Array.from({ length: 20 }, (_, index) => card(String(index), 1000 + index * 300));

    expect(dealOpenPack(steep, "day")).toHaveLength(PACK_SIZE);
  });
});

describe("ratePack", () => {
  const levels = (pack: readonly PackCard[]) => ratePack(pack).map(({ level }) => level);

  it("accepts several first picks and separates debatable picks from bets", () => {
    const pack = [card("best", 1800), card("close", 1740), card("fair", 1600), card("long", 1400)];

    expect(levels(pack)).toEqual(["strong", "strong", "debatable", "bet"]);
    expect(ratePack(pack).map(({ rank }) => rank)).toEqual([1, 2, 3, 4]);
  });

  it("never lets a card with too few picks decide the others", () => {
    const pack = [card("newcomer", 2400, 499), card("best", 1500, 500), card("blank", null)];

    expect(levels(pack)).toEqual(["unknown", "strong", "unknown"]);
    expect(ratePack(pack)[0]?.rank).toBeNull();
  });

  it("gives tied cards the same rank", () => {
    expect(ratePack([card("a", 1500), card("b", 1500)]).map(({ rank }) => rank)).toEqual([1, 1]);
  });

  it("puts equal ratings at even odds", () => {
    expect(pickShare(1500, 1500)).toBe(0.5);
    expect(pickShare(1100, 1500)).toBeCloseTo(1 / 11);
  });
});

describe("calendar", () => {
  it("changes day at midnight in Paris, summer and winter", () => {
    expect(dayOf(new Date("2026-12-26T22:59:00Z"))).toBe("2026-12-26");
    expect(dayOf(new Date("2026-12-26T23:00:00Z"))).toBe("2026-12-27");
    expect(dayOf(new Date("2026-07-14T22:00:00Z"))).toBe("2026-07-15");
  });

  it("opens today and the six days before, across a new year", () => {
    const days = openDays(new Date("2027-01-02T12:00:00Z"));

    expect(days).toHaveLength(7);
    expect(days[0]).toBe("2027-01-02");
    expect(days[6]).toBe("2026-12-27");
  });

  it("rejects text that is not a real day", () => {
    expect(dayNumber("2026-02-30")).toBeNull();
    expect(dayNumber("../secret")).toBeNull();
    expect(dayNumber("1970-01-02")).toBe(1);
  });
});

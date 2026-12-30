import { describe, expect, it } from "vitest";

import { createSeededRandom, deriveStreamSeed } from "../../../src/random/seeded-random.ts";

describe("seed derivation", () => {
  it("locks the draftmaster-seed-v1 distribution vector", () => {
    expect(deriveStreamSeed(42, "distribution")).toBe(-1_756_759_403);
  });
  it.each([-2_147_483_649, 2_147_483_648, 1.5, Number.NaN])(
    "rejects a non-int32 public seed (%s)",
    (seed) => {
      expect(() => deriveStreamSeed(seed, "distribution")).toThrow(RangeError);
    },
  );
});

describe("seeded random stream", () => {
  it("locks xoroshiro128plus and unbiased inclusive integer sampling", () => {
    const random = createSeededRandom(42, "distribution");

    expect(Array.from({ length: 8 }, () => random.nextInt(0, 99))).toEqual([
      50, 98, 1, 8, 60, 45, 70, 55,
    ]);
  });

  it("locks Fisher-Yates output without mutating its input", () => {
    const input = Object.freeze([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    const random = createSeededRandom(42, "distribution");

    expect(random.shuffle(input)).toEqual([3, 8, 4, 7, 9, 6, 2, 5, 1, 0]);
    expect(input).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it("rejects invalid integer ranges", () => {
    const random = createSeededRandom(42, "distribution");

    expect(() => random.nextInt(2, 1)).toThrow(RangeError);
    expect(() => random.nextInt(0.5, 2)).toThrow(RangeError);
  });
});

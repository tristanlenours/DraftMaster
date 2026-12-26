import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { PRO_SOURCES, voicesFor } from "../../../src/web/pro-voices.js";
import {
  buildRound,
  effectText,
  manaSymbols,
  readProgress,
  recordAnswer,
  recordScore,
  replaceQuestion,
  ROUND_SIZE,
  toReview,
  type QuizCard,
  type QuizQuestion,
} from "../../../src/web/quiz.js";

const items = join(process.cwd(), "data", "cards", "items");
const cards = readdirSync(items).map(
  (file) => JSON.parse(readFileSync(join(items, file), "utf8")) as QuizCard,
);
const cubes = [...new Set(cards.flatMap(({ presentInCubes }) => presentInCubes ?? []))];

/** Small deterministic generator, so a failing round can be replayed. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state / 2_147_483_648;
  };
}

const rounds = cubes.flatMap((cube) =>
  Array.from({ length: 12 }, (_, seed) => buildRound(cards, cube, { random: seeded(seed + 1) })),
);
const ofKind = (kind: QuizQuestion["kind"]) =>
  rounds.flat().filter((question) => question.kind === kind);
const cardOf = (oracleId: string) => cards.find((card) => card.oracleId === oracleId);

describe("a quiz round", () => {
  it("asks ten questions about ten different cards, in every cube", () => {
    expect(cubes).toHaveLength(6);
    for (const round of rounds) {
      expect(round).toHaveLength(ROUND_SIZE);
      expect(new Set(round.map(({ card }) => card.oracleId)).size).toBe(ROUND_SIZE);
    }
  });

  it("offers distinct options, one of them right", () => {
    for (const { kind, options, answer } of rounds.flat()) {
      expect(new Set(options).size).toBe(kind === "pros" ? 3 : 4);
      expect(options.length).toBe(kind === "pros" ? 3 : 4);
      expect(options[answer]).toBeDefined();
    }
  });

  it("never offers two cards with the same text", () => {
    for (const { card, options } of [...ofKind("effect"), ...ofKind("art")]) {
      const twins = options.filter((id) => cardOf(id)?.oracleText === card.oracleText);
      expect(twins, card.name).toEqual([card.oracleId]);
    }
  });

  it("keeps the mana value of the card on the right cost", () => {
    for (const { card, options, answer } of ofKind("cost")) {
      expect([...manaSymbols(options[answer] ?? "")].sort()).toEqual(
        [...manaSymbols(card.manaCost)].sort(),
      );
    }
  });

  it("only asks about opinions that are really recorded", () => {
    expect(ofKind("pros").length).toBeGreaterThan(0);
    for (const { card, voice, options, answer } of ofKind("pros")) {
      expect(voicesFor(card.name)).toContain(voice);
      expect(options[answer]).toBe(voice?.stance);
      expect(PRO_SOURCES[voice?.source ?? ""]).toBeDefined();
    }
  });

  it("does not make favourable opinions the safe guess", () => {
    const favourable = ofKind("pros").filter(({ voice }) => voice?.stance === "for");

    expect(favourable.length / ofKind("pros").length).toBeLessThan(0.7);
  });
});

describe("the riddle of an effect", () => {
  it("never contains a word of the card name", () => {
    for (const { card } of ofKind("effect")) {
      for (const language of ["EN", "FR"]) {
        const text = effectText(card, language)?.toLowerCase() ?? "";
        const name = card.name.toLowerCase().split(",")[0] ?? "";
        expect(text.length).toBeGreaterThanOrEqual(25);
        expect(text).not.toContain(name);
      }
    }
  });

  it("uses the French text when the catalog has it, and English otherwise", () => {
    const base = {
      name: "Bolt, the Spark",
      oracleId: "x",
      manaCost: "{R}",
      cmc: 1,
      colors: ["R"],
      typeLine: "Instant",
      oracleText: "Bolt deals 3 damage to any target. (It hurts.)",
    };

    expect(effectText(base, "FR")).toBe("This card deals 3 damage to any target.");
    expect(
      effectText(
        { ...base, frenchName: "Éclair", frenchText: "L’éclair inflige 3 blessures à une cible." },
        "FR",
      ),
    ).toBe("Cette carte inflige 3 blessures à une cible.");
    expect(effectText({ ...base, oracleText: "Sparks fly: deal 3 damage now." }, "EN")).toBeNull();
  });
});

describe("getting better", () => {
  const cube = cubes[0] ?? "";

  it("brings missed questions back, three at most, until they are answered", () => {
    const first = buildRound(cards, cube, { random: seeded(5) });
    let progress = readProgress(null);
    for (const { id } of first.slice(0, 5)) progress = recordAnswer(progress, id, false);
    expect(toReview(progress, cards, cube)).toBe(5);

    const second = buildRound(cards, cube, { review: progress.review, random: seeded(6) });
    expect(second).toHaveLength(ROUND_SIZE);
    expect(
      second
        .filter(({ returning }) => returning)
        .map(({ id }) => id)
        .sort(),
    ).toEqual([...progress.review.slice(0, 3)].sort());

    progress = recordAnswer(progress, first[0]?.id ?? "", true);
    expect(toReview(progress, cards, cube)).toBe(4);
  });

  it("puts every missed question back even when they are all of one kind", () => {
    const review = ofKind("pros")
      .filter(({ card }) => card.presentInCubes?.includes(cube))
      .map(({ id }) => id)
      .slice(0, 3);
    const round = buildRound(cards, cube, { review, random: seeded(7) });

    expect(round).toHaveLength(ROUND_SIZE);
    expect(round.filter(({ returning }) => returning)).toHaveLength(new Set(review).size);
    expect(new Set(round.map(({ card }) => card.oracleId)).size).toBe(ROUND_SIZE);
  });

  it("ignores questions about cards that left the cube", () => {
    const round = buildRound(cards, cube, { review: ["art:gone", "nonsense"], random: seeded(8) });

    expect(round.some(({ returning }) => returning)).toBe(false);
  });

  it("keeps the best score and survives damaged storage", () => {
    const progress = recordScore(recordScore(readProgress("{oops"), cube, 7), cube, 4);

    expect(progress.best[cube]).toBe(7);
    expect(readProgress('{"best":{"a":"x","b":99,"c":3},"review":[1,"art:y"]}')).toEqual({
      best: { c: 3 },
      review: ["art:y"],
    });
  });

  it("swaps an illustration that cannot load for a new card", () => {
    const round = buildRound(cards, cube, { random: seeded(9) });
    const swapped = replaceQuestion(round, 0, cards, cube, seeded(1));

    expect(swapped[0]?.kind).toBe("effect");
    expect(swapped.slice(1)).toEqual(round.slice(1));
    expect(new Set(swapped.map(({ card }) => card.oracleId)).size).toBe(ROUND_SIZE);
  });
});

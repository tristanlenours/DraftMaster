import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  answerDraftRequest,
  DraftEngineError,
  type CubeGuide,
} from "../../../src/lumen/draft-engine.ts";

interface LumenCard {
  readonly id: number;
  readonly name: string;
  readonly note: number;
  readonly cmc: number;
  readonly manaCost: string;
  readonly colors: readonly string[];
  readonly land: boolean;
  readonly produces: readonly string[];
}

const GUIDE: CubeGuide = {
  archetypes: [
    {
      id: "blue",
      name: "Bleu",
      key: { "Card 1": "pivot", "Card 9": "pivot" },
      support: ["Card 2"],
    },
  ],
};
const findGuide = (key: string) => (key === "test" ? GUIDE : undefined);

function card(id: number, note: number, color = "U", more: Partial<LumenCard> = {}): LumenCard {
  return {
    id,
    name: `Card ${String(id)}`,
    note,
    cmc: 2,
    manaCost: `{1}{${color}}`,
    colors: [color],
    land: false,
    produces: [],
    ...more,
  };
}
const POOL = [card(1, 6), card(2, 5), card(3, 5), card(4, 6, "G"), card(5, 5, "G")];

function request(offered: readonly unknown[], pool: readonly unknown[] = POOL, more: object = {}) {
  return {
    v: 1,
    id: "7",
    calibration: "arena-powered@1",
    items: [{ pack: 2, pick: 3, offered, pool }],
    ...more,
  };
}
function rank(...args: Parameters<typeof request>) {
  const [item] = answerDraftRequest(request(...args), findGuide).items;
  if (!item) throw new Error("no answer");
  return item;
}
function codeOf(input: unknown): string {
  try {
    answerDraftRequest(input, findGuide);
  } catch (error) {
    if (error instanceof DraftEngineError) return error.code;
    throw error;
  }
  return "accepted";
}

describe("Lumen draft engine", () => {
  it("names the engine and the calibration behind every answer", () => {
    expect(answerDraftRequest(request([]), findGuide)).toEqual({
      v: 1,
      id: "7",
      engine: "pack-evaluation@1",
      calibration: "arena-powered@1",
      items: [{ deck: { colors: ["U", "G"], playable: [1, 2, 3, 4, 5] }, ranked: [] }],
    });
  });

  it("explains the whole gap between the raw note and the deck note", () => {
    const offered = [
      card(9, 6),
      card(10, 9, "R"),
      card(11, 0, "W"),
      card(12, 10),
      card(13, 5, "U", { land: true, manaCost: "", colors: ["U", "G"], produces: ["U", "G"] }),
      card(14, 5, "R", { land: true, manaCost: "", colors: ["R", "B"], produces: ["R", "B"] }),
    ];
    const { ranked } = rank(offered, POOL, { guide: "test" });
    for (const { raw, score, reasons } of ranked)
      expect(raw + reasons.reduce((sum, { value }) => sum + value, 0)).toBeCloseTo(score, 1);
    const reasonsOf = (id: number) => ranked.find((entry) => entry.id === id)?.reasons ?? [];
    expect(reasonsOf(10)).toContainEqual(expect.objectContaining({ code: "color" }));
    expect(reasonsOf(13)).toContainEqual(expect.objectContaining({ code: "fixing" }));
    expect(ranked.find(({ id }) => id === 10)?.missing).toEqual(["R"]);
  });

  it("lets the plan settle close calls only", () => {
    const { ranked } = rank([card(8, 6), card(9, 6)], POOL, { guide: "test" });
    expect(ranked[0]?.id).toBe(9);
    const plan = ranked[0]?.reasons.find(({ code }) => code === "plan");
    expect(plan?.role).toBe("key");
    expect(plan?.value).toBeGreaterThan(0);
    expect(plan?.value).toBeLessThanOrEqual(0.3);
    // One card of an archetype is not a plan.
    const alone = rank([card(9, 6)], [card(1, 6), card(3, 6)], { guide: "test" });
    expect(alone.ranked[0]?.reasons.some(({ code }) => code === "plan")).toBe(false);
  });

  it("keeps the raw note without a pool, and the booster order between equal cards", () => {
    const { deck, ranked } = rank([card(20, 5), card(21, 5, "R"), card(20, 5), card(22, 7)], []);
    expect(deck).toEqual({ colors: [], playable: [] });
    expect(ranked.map(({ id }) => id)).toEqual([22, 20, 21, 20]);
    for (const { raw, score, reasons, missing } of ranked)
      expect({ score, reasons, missing }).toEqual({ score: raw, reasons: [], missing: [] });
  });

  it("does not modify its input and answers the same thing twice", () => {
    const input = request([card(9, 6), card(10, 9, "R")]);
    const before = structuredClone(input);
    expect(answerDraftRequest(input, findGuide)).toEqual(answerDraftRequest(input, findGuide));
    expect(input).toEqual(before);
  });

  it("ranks a finished pool outside a draft", () => {
    const input = request([], [], {
      items: [{ pack: null, pick: null, offered: POOL, pool: POOL }],
    });
    expect(answerDraftRequest(input, findGuide).items[0]?.ranked).toHaveLength(POOL.length);
  });

  it.each([
    ["INVALID_REQUEST", null],
    ["INVALID_REQUEST", request([card(1, 11)])],
    ["INVALID_REQUEST", request([card(1, Number.NaN)])],
    ["INVALID_REQUEST", request([card(1, 5, "X")])],
    ["INVALID_REQUEST", request([{ ...card(1, 5), name: "" }])],
    ["INVALID_REQUEST", request([], [], { id: 7 })],
    ["INVALID_REQUEST", request([], [], { items: "x" })],
    ["UNSUPPORTED_VERSION", request([], [], { v: 2 })],
    ["UNKNOWN_CALIBRATION", request([], [], { calibration: "arena-powered@9" })],
    ["UNKNOWN_GUIDE", request([], [], { guide: "../../package.json" })],
  ])("refuses with %s", (code, input) => {
    expect(codeOf(input)).toBe(code);
  });
});

interface Bench {
  readonly cards: readonly LumenCard[];
  /** For each pick: owned ids, then offered ids with Draftsmith's deck score out of 55. */
  readonly picks: readonly (readonly [readonly number[], readonly (readonly [number, number])[]])[];
}

describe("Powered Cube bench", () => {
  it("agrees with Draftsmith at least as often as the former Lumen engine (SC-001)", () => {
    const read = (path: string) =>
      JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8")) as unknown;
    const bench = read("../../fixtures/coaching/arena-powered-choices.json") as Bench;
    const guide = read("../../../data/arena-cubes/arena_powered/guide.json") as CubeGuide;
    const cards = new Map(bench.cards.map((entry) => [entry.id, entry]));
    const see = (id: number) => cards.get(id);
    let agreed = 0;
    let lost = 0;
    for (const [pool, offered] of bench.picks) {
      const [item] = answerDraftRequest(
        request([], [], {
          guide: "arena",
          items: [
            {
              pack: null,
              pick: null,
              offered: offered.map(([id]) => see(id)),
              pool: pool.map(see),
            },
          ],
        }),
        () => guide,
      ).items;
      const best = Math.max(...offered.map(([, score]) => score));
      const taken = offered.find(([id]) => id === item?.ranked[0]?.id)?.[1] ?? 0;
      if (taken === best) agreed += 1;
      lost += best - taken;
    }
    expect(bench.picks).toHaveLength(1076);
    expect(agreed / bench.picks.length).toBeGreaterThanOrEqual(0.57);
    expect(lost / bench.picks.length).toBeLessThanOrEqual(3.5);
  });
});

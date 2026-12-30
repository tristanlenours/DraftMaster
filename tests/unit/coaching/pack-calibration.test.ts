import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { evaluatePack, type CardEvaluationInput } from "../../../src/domain/coaching/index.ts";
import { missingColors, readPoolColors } from "../../../src/domain/coaching/graded-colors.ts";
import {
  ARENA_POWERED_CALIBRATION,
  COMMUNITY_CUBES_CALIBRATION,
  findPackCalibration,
  type PackCalibration,
} from "../../../src/domain/coaching/pack-calibration.ts";
import type { MtGColor } from "../../../src/domain/coaching/types.ts";

let nextId = 0;
function spell(manaCost: string, staticScore = 30, cmc = 2): CardEvaluationInput {
  const colors = [...new Set(manaCost.match(/[WUBRG]/gu) ?? [])] as MtGColor[];
  const id = String((nextId += 1));
  return { id, name: `Spell ${id}`, staticScore, cmc, manaCost, colors };
}
function land(...producesColors: MtGColor[]): CardEvaluationInput {
  const id = String((nextId += 1));
  return {
    id,
    name: `Land ${id}`,
    staticScore: 30,
    cmc: 0,
    manaCost: "",
    colors: producesColors,
    producesColors,
    isLand: true,
  };
}
const AZORIUS = Array.from({ length: 14 }, (_, index) => spell(index % 2 ? "{1}{W}" : "{1}{U}"));

function score(
  card: CardEvaluationInput,
  priorPool: readonly CardEvaluationInput[],
  calibration: PackCalibration = ARENA_POWERED_CALIBRATION,
): number {
  const [result] = evaluatePack({
    packNumber: 2,
    pickNumber: 3,
    offeredCards: [card],
    priorPool,
    calibration,
  });
  if (!result) throw new Error("no evaluation");
  return result.breakdown.rawDynamicScore;
}

describe("pack calibrations", () => {
  it("finds calibrations by their versioned name only", () => {
    expect(findPackCalibration("community-cubes@1")).toBe(COMMUNITY_CUBES_CALIBRATION);
    expect(findPackCalibration("arena-powered@1")).toBe(ARENA_POWERED_CALIBRATION);
    expect(findPackCalibration("arena-powered")).toBeUndefined();
  });

  it("keeps the site on the community settings when no calibration is named", () => {
    const context = {
      packNumber: 2,
      pickNumber: 3,
      offeredCards: [spell("{R}", 40, 1), spell("{1}{W}{U}"), land("W", "U"), land("B", "R")],
      priorPool: AZORIUS,
    };
    expect(evaluatePack(context)).toEqual(
      evaluatePack({ ...context, calibration: COMMUNITY_CUBES_CALIBRATION }),
    );
    expect(evaluatePack(context)).not.toEqual(
      evaluatePack({ ...context, calibration: ARENA_POWERED_CALIBRATION }),
    );
  });
});

describe("graded colors", () => {
  it("reads the deck colors and its playable spells", () => {
    const red = spell("{R}");
    const { colors, playable } = readPoolColors([...AZORIUS, red, land("W", "U")]);
    expect([...colors].sort()).toEqual(["U", "W"]);
    expect(playable).toEqual(AZORIUS);
    expect(readPoolColors([])).toEqual({ colors: [], playable: [] });
  });

  it.each([
    ["{R/W}", []],
    ["{U/P}", []],
    ["{1}{R}{W}", ["R"]],
    ["{B/R}", ["B"]],
    ["{R}{R/G}", ["R"]],
    ["{3}", []],
  ] as const)("asks for the right colors with %s in a white-blue deck", (cost, missing) => {
    expect(missingColors(spell(cost), ["W", "U"])).toEqual(missing);
  });

  it("costs an off-color card a share of its value, more once the pool is settled", () => {
    const strong = spell("{1}{R}", 50);
    const weak = spell("{1}{R}", 20);
    const lost = (card: CardEvaluationInput, pool: readonly CardEvaluationInput[]) =>
      card.staticScore - score(card, pool);
    expect(lost(strong, AZORIUS)).toBeGreaterThan(lost(weak, AZORIUS));
    expect(lost(weak, AZORIUS)).toBeGreaterThan(0);
    expect(lost(strong, AZORIUS)).toBeGreaterThan(lost(strong, AZORIUS.slice(0, 2)));
  });

  it("ranks lands by the deck colors they make", () => {
    const [both, one, none] = [land("W", "U"), land("U", "R"), land("B", "R")].map((card) =>
      score(card, AZORIUS),
    );
    expect(both).toBeGreaterThan(30);
    expect(one).toBeLessThan(30);
    expect(none).toBeLessThan(one ?? 0);
    expect(score(land(), AZORIUS)).toBe(30);
  });

  it("stays finite and never gains from missing colors", () => {
    const card = fc.record({
      cost: fc.constantFrom("{W}", "{U}{B}", "{R/G}", "{2}", "{W}{U}{B}{R}{G}"),
      value: fc.integer({ min: 1, max: 55 }),
    });
    fc.assert(
      fc.property(card, fc.array(card, { maxLength: 45 }), (offered, pool) => {
        const played = spell(offered.cost, offered.value, 9);
        const cards = pool.map(({ cost, value }) => spell(cost, value));
        const result = score(played, cards);
        expect(Number.isFinite(result)).toBe(true);
        const { colors } = readPoolColors(cards);
        if (missingColors(played, colors).length > 0)
          expect(result).toBeLessThanOrEqual(offered.value + ARENA_CURVE_MARGIN);
      }),
    );
  });
});

/** A curve bonus may still apply to a card that is half in the deck's colors. */
const ARENA_CURVE_MARGIN = 1.5;

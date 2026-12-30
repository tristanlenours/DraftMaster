import { describe, expect, it } from "vitest";

import { NICO_PROFILE } from "../../../src/bots/friends/profiles.ts";
import { askJevBots } from "../../../src/bots/jev/jev-bot-round.ts";
import type { CardEvaluationInput } from "../../../src/domain/coaching/types.ts";
import { createFakeJev } from "../../helpers/jev.ts";

const card = (name: string): CardEvaluationInput => ({
  id: `id-${name}`,
  name,
  colors: ["U"],
  staticScore: 30,
});
const booster = [card("Opt"), card("Ponder"), card("Preordain")];

function round(model: ReturnType<typeof createFakeJev>["model"], changes: object = {}) {
  return {
    model,
    cubeKey: "titou_tribal",
    packNumber: 1,
    pickNumber: 1,
    seats: [
      { seatId: 1, profile: NICO_PROFILE, offeredCards: booster, priorPool: [] },
      { seatId: 2, offeredCards: booster, priorPool: [] },
    ],
    ...changes,
  };
}

describe("a round of JEV bots", () => {
  it("asks once per seat, with and without a personality", async () => {
    const jev = createFakeJev((names) => names[2]);
    const picks = await askJevBots(round(jev.model));
    expect([...picks].map(([seat, { cardName }]) => [seat, cardName])).toEqual([
      [1, "Preordain"],
      [2, "Preordain"],
    ]);
    expect(jev.states.filter((state) => state.includes(NICO_PROFILE.name))).toHaveLength(1);
  });

  it("names the passing direction of the current pack", async () => {
    const jev = createFakeJev((names) => names[0]);
    await askJevBots(round(jev.model, { packNumber: 2 }));
    expect(jev.states[0]).toContain("Passing right");
  });

  it("spends nothing on the last card of a booster, nor without a key", async () => {
    const jev = createFakeJev((names) => names[0]);
    const last = [{ seatId: 1, offeredCards: [card("Opt")], priorPool: [] }];
    expect((await askJevBots(round(jev.model, { seats: last }))).size).toBe(0);
    const noKey = createFakeJev((names) => names[0], { hasKey: false });
    expect((await askJevBots(round(noKey.model))).size).toBe(0);
    expect(jev.states.length + noKey.states.length).toBe(0);
  });

  it("leaves out an unknown card, and pauses only when no seat was answered", async () => {
    let now = 0;
    const jev = createFakeJev(() => "Black Lotus");
    expect((await askJevBots(round(jev.model, { now: () => now }))).size).toBe(0);
    expect(jev.states).toHaveLength(2);
    now = 59_000;
    await askJevBots(round(jev.model, { now: () => now }));
    expect(jev.states).toHaveLength(2);
    now = 61_000;
    await askJevBots(round(jev.model, { now: () => now }));
    expect(jev.states).toHaveLength(4);
  });
});

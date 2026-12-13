import { it, expect } from "vitest";
import { changeList, type Workshop } from "../../../src/cube-workshop/workshop.ts";
const a = { oracleId: "a", name: "Alpha" },
  b = { oracleId: "b", name: "Beta" };
const base: Workshop = { cards: [a, a], maybes: [], history: [] };
it("ties each playtest to one active exchange and preserves feedback after undo", () => {
  const next = changeList(base, { action: "swap", card: b, slot: 1 }, "now");
  const review = {
    action: "review",
    exchange: 0,
    author: "Nico",
    verdict: "keep",
    comment: "Bon en tempo",
  } as const;
  const reviewed = changeList(next, review, "later");
  expect(reviewed.cards).toEqual(next.cards);
  expect(() => changeList(next, { ...review, author: " " }, "")).toThrow();
  const restored = changeList(reviewed, { action: "undo" }, "last");
  expect(restored.history[1]).toMatchObject(review);
  expect(() => changeList(restored, review, "")).toThrow();
});
it("swaps exactly one slot, retains duplicates and restores the shared suggestion on undo", () => {
  const listed = changeList(base, { action: "suggest", card: b }, "now");
  const next = changeList(listed, { action: "swap", card: b, slot: 1 }, "later");
  expect(next.cards).toEqual([a, b]);
  expect(next.maybes).toEqual([]);
  const restored = changeList(next, { action: "undo" }, "last");
  expect(restored.cards).toEqual([a, a]);
  expect(restored.maybes).toEqual([b]);
  expect(restored.history).toHaveLength(3);
  expect(base).toEqual({ cards: [a, a], maybes: [], history: [] });
});
it("rejects duplicates, missing slots and invalid undo without mutation", () => {
  expect(() => changeList(base, { action: "swap", card: a, slot: 0 }, "")).toThrow();
  expect(() => changeList(base, { action: "swap", card: b, slot: 2 }, "")).toThrow();
  expect(() => changeList(base, { action: "undo" }, "")).toThrow();
  expect(base.cards).toEqual([a, a]);
});

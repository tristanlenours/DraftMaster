import { it, expect } from "vitest";
import { changeList, type Workshop } from "../../../src/cube-workshop/workshop.ts";
const a = { oracleId: "a", name: "Alpha" },
  b = { oracleId: "b", name: "Beta" };
const base: Workshop = { cards: [a, a], maybes: [], history: [] };
it("edits a physical copy independently and never undoes a swap on a reindexed list", () => {
  const swapped = changeList(base, { action: "swap", card: b, slot: 1 }, "1");
  const copy = { ...a, scryfallId: "first" };
  const added = changeList(swapped, { action: "add", card: copy }, "2");
  expect(added.cards).toEqual([a, b, copy]);
  const other = { ...a, scryfallId: "second" };
  const edited = changeList(added, { action: "edition", slot: 2, card: other }, "3");
  expect(edited.cards).toEqual([a, b, other]);
  expect(() => changeList(added, { action: "edition", slot: 1, card: other }, "")).toThrow();
  expect(() => changeList(added, { action: "remove", slot: -1 }, "")).toThrow();
  const removed = changeList(edited, { action: "remove", slot: 0 }, "4");
  expect(removed.cards).toEqual([b, other]);
  expect(() => changeList(removed, { action: "undo" }, "")).toThrow();
  expect(added.cards).toEqual([a, b, copy]);
});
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

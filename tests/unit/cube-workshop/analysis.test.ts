import { it, expect } from "vitest";
import { loadWorkshopAnalysis } from "../../../src/cube-workshop/analysis.ts";
import { createWorkshopStore } from "../../../src/cube-workshop/store.ts";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
it("recomputes membership, tiers and archetype coverage from the edited list", async () => {
  const cube = "titou_tribal";
  const list = await createWorkshopStore(process.cwd(), join(tmpdir(), randomUUID())).load(cube);
  const analyze = await loadWorkshopAnalysis(process.cwd(), cube);
  const before = analyze(list.cards);
  const removed = before.archetypes[0]?.members[0] ?? "";
  const added = before.recommendations[0]?.id ?? "";
  expect(removed).toBeTruthy();
  expect(added).toBeTruthy();
  const after = analyze([
    ...list.cards.filter((c) => c.oracleId !== removed),
    { oracleId: added, name: "new" },
  ]);
  expect(after.archetypes.some((arch) => arch.affinities.includes(added))).toBe(true);
  for (const candidate of after.recommendations) {
    for (const target of candidate.targets) {
      const match = list.cards.find((c) => c.name === target);
      expect(match?.oracleId).not.toBe(removed);
      expect(after.critical).not.toContain(match?.oracleId);
    }
  }
  expect(after.tiers[removed]).toBeUndefined();
  expect(after.tiers[added]).toBeTruthy();
  expect(after.recommendations.some((item) => item.id === added)).toBe(false);
  expect(after.archetypes[0]?.members.length).toBe((before.archetypes[0]?.members.length ?? 0) - 1);
});

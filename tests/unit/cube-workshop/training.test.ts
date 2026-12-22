import { test, expect } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createWorkshopStore } from "../../../src/cube-workshop/store.ts";
import { SoloDraftSession } from "../../../src/solo-draft/solo-draft-session.ts";
import { trainingSnapshot } from "../../../src/cube-workshop/training.ts";

test("solo practice locks the exact physical prints across restore, without homologation", async () => {
  const source = await createWorkshopStore(process.cwd(), "tests/fixtures/empty-workshop").load(
    "titou_tribal",
  );
  const list = {
    ...source,
    history: [{ action: "import" as const, count: 360, at: "2026-12-13T10:00:00Z" }],
    cards: source.cards.slice(0, 360),
    revision: 1,
  };
  expect(() => trainingSnapshot("titou_tribal", { ...list, cards: list.cards.slice(1) })).toThrow();
  const practice = trainingSnapshot("titou_tribal", list);
  const session = await SoloDraftSession.create({ playerName: "Test", seed: 42, practice });
  const start = session.getStateDto();
  expect(start.isHomologated).toBe(false);
  expect(start.coachContext.snapshotId).toBe(practice.snapshotId);
  const card = start.currentBooster[0];
  if (!card) throw Error("Empty pack");
  expect(card.workshopPrint).toBe(
    practice.cards.find((c) => c.instanceId === card.instanceId)?.printingId,
  );
  session.makePick(card.instanceId, { prefetchAdvice: false });
  const saved = session.getPersistenceSnapshot();
  const restored = await SoloDraftSession.restore(
    JSON.parse(JSON.stringify(saved)) as typeof saved,
  );
  expect(restored.isHomologated).toBe(false);
  expect(restored.getStateDto().currentBooster).toEqual(session.getStateDto().currentBooster);
  for (let i = 1; i < 45; i++) {
    const pick = restored.getStateDto().currentBooster[0];
    if (!pick) throw Error("Empty pack");
    restored.makePick(pick.instanceId, { prefetchAdvice: false });
  }
  const dir = await mkdtemp(join(tmpdir(), "dm-practice-"));
  try {
    const result = await restored.buildDeckAndFinalize(
      {
        sessionId: restored.sessionId,
        maindeckCardInstanceIds: restored
          .getStateDto()
          .playerPool.slice(0, 23)
          .map((c) => c.instanceId),
        landCountRationale: "17 terrains de base pour le test de la liste physique",
        publishToLeaderboard: true,
      },
      {
        customReportsDir: dir,
        customLeaderboardPath: join(dir, "leaderboard.json"),
        customAdminDraftsPath: join(dir, "admin.json"),
      },
    );
    expect(result.isPublished).toBe(false);
    expect(result.evaluation.allMaindeck).toHaveLength(40);
    await expect(restored.publishToLeaderboard()).rejects.toThrow(/atelier/iu);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

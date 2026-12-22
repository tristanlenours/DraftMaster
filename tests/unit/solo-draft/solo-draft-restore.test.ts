import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as CoachContextModule from "../../../src/cubes/coach-context.ts";
import { SoloDraftSession } from "../../../src/solo-draft/solo-draft-session.ts";
import type { SoloDraftPersistenceSnapshot } from "../../../src/solo-draft/solo-draft-types.ts";

/** Stands for a deployment that published another cube list and other card scores. */
const published = vi.hoisted(() => ({ changed: false }));

vi.mock("../../../src/cubes/coach-context.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof CoachContextModule>();
  return {
    ...actual,
    loadCoachContext: async (root: string, cubeKey: string) => {
      const result = await actual.loadCoachContext(root, cubeKey);
      if (!result.ok || !published.changed) return result;
      const version = "2099-01-01.1";
      const snapshotId = `${cubeKey}@${version}`;
      const cards = result.value.snapshot.cards.toReversed().map((card, sourceIndex) => ({
        ...card,
        sourceIndex,
        instanceId: `${snapshotId}/mainboard/${String(sourceIndex).padStart(3, "0")}`,
      }));
      return {
        ok: true as const,
        value: {
          ...result.value,
          snapshotId,
          snapshot: { ...result.value.snapshot, snapshotId, version, cards },
          synergyProfile: undefined,
        },
      };
    },
  };
});

const roundTrip = (session: SoloDraftSession): SoloDraftPersistenceSnapshot =>
  JSON.parse(JSON.stringify(session.getPersistenceSnapshot())) as SoloDraftPersistenceSnapshot;

function pick(session: SoloDraftSession, count: number): void {
  for (let index = 0; index < count; index++) {
    const card = session.getStateDto().currentBooster[0];
    if (!card) throw new Error("Booster vide");
    session.makePick(card.instanceId, { prefetchAdvice: false });
  }
}

const boosterIds = (session: SoloDraftSession) =>
  session.getStateDto().currentBooster.map(({ instanceId }) => instanceId);

describe("Solo restore after the published data changed", () => {
  beforeEach(() => {
    published.changed = false;
  });

  it("keeps the same boosters, pool and bot picks", async () => {
    const session = await SoloDraftSession.create({ playerName: "Restore Tester", seed: 42 });
    pick(session, 20);
    const saved = roundTrip(session);

    published.changed = true;
    const restored = await SoloDraftSession.restore(saved);

    expect(boosterIds(restored)).toEqual(boosterIds(session));
    expect(restored.getStateDto().playerPool.map((card) => card.instanceId)).toEqual(
      session.getStateDto().playerPool.map((card) => card.instanceId),
    );
    expect(restored.isHomologated).toBe(true);
    // The restored session stays restorable: it saves the draft as dealt, not the new list.
    expect(roundTrip(restored)).toEqual(saved);
    pick(restored, 1);
    expect(boosterIds(await SoloDraftSession.restore(roundTrip(restored)))).toEqual(
      boosterIds(restored),
    );
  });

  it("replays the picks the bots made, not the ones they would make now", async () => {
    const session = await SoloDraftSession.create({ playerName: "Bot Tester", seed: 7 });
    pick(session, 1);
    const saved = roundTrip(session);
    const botPicks = saved.botPicks?.[0];
    if (!botPicks) throw new Error("Les picks des bots doivent être sauvegardés.");
    expect(botPicks).toHaveLength(7);

    // Any other card of the first bot's pack is a legal pick it could have made.
    const pack = session.getSeatSteps(1)[0]?.boosterCards;
    const other = pack?.find(({ instanceId }) => instanceId !== botPicks[0])?.instanceId;
    if (other === undefined) throw new Error("Booster du bot vide");
    const edited = { ...saved, botPicks: [[other, ...botPicks.slice(1)]] };
    expect(roundTrip(await SoloDraftSession.restore(edited)).botPicks).toEqual(edited.botPicks);
  });

  it("still restores a save written before boosters and bot picks were recorded", async () => {
    const session = await SoloDraftSession.create({ playerName: "Legacy Tester", seed: 42 });
    pick(session, 5);
    const legacy = { ...roundTrip(session), cubeSnapshot: undefined, botPicks: undefined };
    expect(boosterIds(await SoloDraftSession.restore(legacy))).toEqual(boosterIds(session));
  });
});

import { describe, expect, it } from "vitest";

import {
  createDraftSalons,
  type MultiplayerDraftStore,
} from "../../../src/multiplayer-draft/index.ts";
import {
  buildMultiplayerSnapshot,
  createMemoryMultiplayerDraftStore,
  createSequenceFactory,
  createTestClock,
} from "../../helpers/multiplayer-draft-fixtures.ts";

const FIRST = "00000000000000a1";

function createSalons() {
  const stores = new Map<string, MultiplayerDraftStore>();
  const opened: string[] = [];
  const options = {
    openStore: (salonId: string) => {
      opened.push(salonId);
      const store = stores.get(salonId) ?? createMemoryMultiplayerDraftStore();
      stores.set(salonId, store);
      return store;
    },
    createSalonId: (requestId: string) => requestId.padStart(16, "0"),
    now: createTestClock().now,
    createId: createSequenceFactory("participant"),
    createResumeToken: (requestId: string) => `resume-${requestId}`,
    loadSnapshot: () => Promise.resolve(buildMultiplayerSnapshot()),
  };
  return { salons: createDraftSalons(options), options, opened };
}

const alice = { requestId: "a1", playerName: "Alice", cubeKey: "titou_tribal", pickSeconds: 60 };

describe("Salons de draft", () => {
  it("ouvre un Salon prive sans toucher au Salon commun", async () => {
    const { salons } = createSalons();
    const opened = await salons.openSalon(alice);
    expect(opened).toMatchObject({
      ok: true,
      value: {
        resumeToken: `${FIRST}.resume-a1`,
        state: { lobbyId: FIRST, pickSeconds: 60, participants: [{ displayName: "Alice" }] },
      },
    });
    await expect(salons.openSalon(alice)).resolves.toEqual(opened);
    await expect(salons.getLobby()).resolves.toMatchObject({
      ok: true,
      value: { lobbyId: "global", participants: [] },
    });
  });

  it("retrouve le Salon par le seul Acces de reprise et joue deux drafts en parallele", async () => {
    const { salons, options } = createSalons();
    const seats: string[] = [];
    for (const requestId of ["a1", "b2"]) {
      const opened = await salons.openSalon({ ...alice, requestId });
      if (!opened.ok) throw new Error(opened.error.message);
      const joined = await salons.join({
        requestId: `${requestId}-bob`,
        salonId: opened.value.state.lobbyId,
        expectedRevision: 1,
        playerName: "Bob",
      });
      if (!joined.ok) throw new Error(joined.error.message);
      for (const [index, { resumeToken }] of [opened.value, joined.value].entries()) {
        await salons.setReady({
          requestId: `${requestId}-ready-${String(index)}`,
          expectedRevision: 2 + index,
          resumeToken,
          ready: true,
        });
      }
      seats.push(opened.value.resumeToken);
    }
    const restarted = createDraftSalons(options);
    const views = await Promise.all(seats.map((token) => restarted.getPlayerState(token)));
    expect(views).toMatchObject([
      { ok: true, value: { status: "drafting" } },
      { ok: true, value: { status: "drafting" } },
    ]);
    const sessions = views.map((state) => (state.ok ? state.value.sessionId : ""));
    expect(new Set(sessions).size).toBe(2);
  });

  it("ne cree rien pour un lien inconnu ou malforme", async () => {
    const { salons, opened } = createSalons();
    for (const salonId of ["../../secret", "ABCDEF0123456789", FIRST]) {
      await expect(salons.getLobby(salonId)).resolves.toMatchObject({
        ok: false,
        error: { code: "SALON_NOT_FOUND" },
      });
      await expect(
        salons.join({ requestId: "x", salonId, expectedRevision: 0, playerName: "Eve" }),
      ).resolves.toMatchObject({ ok: false, error: { code: "SALON_NOT_FOUND" } });
      await expect(salons.getPlayerState(`${salonId}.resume-a1`)).resolves.toMatchObject({
        ok: false,
        error: { code: "INVALID_RESUME_TOKEN" },
      });
    }
    expect(opened).not.toContain("../../secret");
    expect(opened).not.toContain("ABCDEF0123456789");
  });

  it("garde valables les Acces de reprise du Salon commun", async () => {
    const { salons } = createSalons();
    const joined = await salons.join({
      requestId: "old",
      expectedRevision: 0,
      playerName: "Alice",
      cubeKey: "titou_tribal",
    });
    expect(joined).toMatchObject({ ok: true, value: { resumeToken: "resume-old" } });
    await expect(
      salons.leave({ requestId: "bye", expectedRevision: 1, resumeToken: "resume-old" }),
    ).resolves.toMatchObject({ ok: true, value: { participants: [] } });
  });
});

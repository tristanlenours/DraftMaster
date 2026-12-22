import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expect, it } from "vitest";

import { createLocalFileMultiplayerDraftStore } from "../../src/multiplayer-draft/adapters.ts";
import { EMPTY_SEATS } from "../helpers/multiplayer-draft-fixtures.ts";

/** Windows refuses to replace a file that somebody is reading. */
it("enregistre chaque ecriture pendant que toute la table lit le Salon", async () => {
  const directory = await mkdtemp(join(tmpdir(), "dm-store-"));
  try {
    const store = createLocalFileMultiplayerDraftStore({ filePath: join(directory, "salon.json") });
    const commit = (revision: number) =>
      store.commit({
        expectedRevision: revision - 1,
        requestId: `request-${String(revision)}`,
        requestFingerprint: "x",
        participantId: null,
        appendedEvents: [],
        nextState: {
          lobby: {
            lobbyId: "global",
            generation: 1,
            revision,
            status: "open",
            // A real Salon weighs several hundred kilobytes.
            cubeKey: "x".repeat(400_000),
            cubeLocked: false,
            activeSessionId: null,
            participants: [],
            seats: EMPTY_SEATS,
          },
          events: [],
        },
      });
    await commit(1);
    let isWriting = true;
    const screens = Array.from({ length: 16 }, async () => {
      while (isWriting) await store.load();
    });
    const results = [];
    for (let revision = 2; revision <= 40; revision += 1) results.push(await commit(revision));
    isWriting = false;
    await Promise.all(screens);
    expect(results.filter(({ ok }) => !ok)).toEqual([]);
    expect((await store.load())?.lobby.revision).toBe(40);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

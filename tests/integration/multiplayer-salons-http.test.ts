import { mkdtemp, readdir, rm } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createRequestHandler } from "../../scripts/serve-web.mjs";
import type { PlayerDraftView, PublicLobbyView } from "../../src/multiplayer-draft/index.ts";
import { createTestClock, type TestClock } from "../helpers/multiplayer-draft-fixtures.ts";

const CUBE = "titou_tribal";

interface Answer {
  readonly participantId: string;
  readonly resumeToken: string;
  readonly state: PlayerDraftView & PublicLobbyView;
}

describe("Salons prives par HTTP", () => {
  let directory: string;
  let clock: TestClock;
  let server: Server;
  let base: string;
  let requests = 0;

  async function start() {
    server = createServer(
      createRequestHandler({
        authEnabled: false,
        isTestEnv: true,
        multiplayerDraftPath: join(directory, "global.json"),
        multiplayerResumeSecret: "secret-de-test",
        multiplayerNow: clock.now,
      }),
    );
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    base = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
  }
  const stop = () => new Promise((resolve) => server.close(resolve));

  async function send(
    path: string,
    body?: object,
    token?: string,
  ): Promise<{ readonly status: number; readonly body: Answer }> {
    const response = await fetch(`${base}/api/multiplayer/${path}`, {
      method: body ? "POST" : "GET",
      headers: {
        "Idempotency-Key": `request-${String(++requests)}`,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: response.status, body: (await response.json()) as Answer };
  }

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), "dm-salons-"));
    clock = createTestClock();
    await start();
  });
  afterEach(async () => {
    await stop();
    await rm(directory, { recursive: true, force: true });
  });

  it("invite par lien, remplace un absent et survit a un redemarrage", async () => {
    const { body: alice } = await send("salons", {
      playerName: "Alice",
      cubeKey: CUBE,
      pickSeconds: 90,
    });
    const salonId = alice.state.lobbyId;
    expect(salonId).toMatch(/^[0-9a-f]{16}$/u);
    expect(await readdir(join(directory, "salons"))).toEqual([`${salonId}.json`]);

    const { body: bob } = await send("lobby/join", {
      salonId,
      playerName: "Bob",
      expectedRevision: 1,
    });
    const shared = await send("lobby");
    expect(shared.body.state).toMatchObject({ lobbyId: "global", participants: [] });
    const invited = await send(`lobby?salon=${salonId}`);
    expect(invited.body.state).toMatchObject({ pickSeconds: 90, cubeKey: CUBE });
    expect(JSON.stringify(invited.body)).not.toMatch(/resumeToken/u);

    await send("ready", { ready: true, expectedRevision: 2 }, alice.resumeToken);
    await send("ready", { ready: true, expectedRevision: 3 }, bob.resumeToken);
    await stop();
    await start();

    const read = async (token: string) => (await send("state", undefined, token)).body.state;
    let state = await read(alice.resumeToken);
    expect(state).toMatchObject({ pickNumber: 1, remainingMs: 90_000, absentees: [] });
    await send(
      "pick",
      {
        cardInstanceId: state.currentBooster[0]?.instanceId,
        expectedRevision: state.revision,
        packNumber: 1,
        pickNumber: 1,
      },
      alice.resumeToken,
    );
    clock.advanceBy(60_000);
    state = await read(alice.resumeToken);
    expect(state.absentees).toEqual([{ participantId: bob.participantId, displayName: "Bob" }]);
    const handed = await send(
      "seat/hand-over",
      { participantId: bob.participantId, expectedRevision: state.revision },
      alice.resumeToken,
    );
    expect(handed.body.state).toMatchObject({ pickNumber: 2, seatsHeldByBot: ["Bob"] });

    const held = await read(bob.resumeToken);
    expect(held.heldByBot).toBe(true);
    const reclaimed = await send(
      "seat/reclaim",
      { expectedRevision: held.revision },
      bob.resumeToken,
    );
    expect(reclaimed.body.state).toMatchObject({ heldByBot: false, pickNumber: 2 });

    clock.advanceBy(93_000);
    expect(await read(bob.resumeToken)).toMatchObject({ pickNumber: 3, remainingMs: 90_000 });
  });

  it("repond 404 a un lien inconnu et 400 a un contenu invalide, sans rien ecrire", async () => {
    expect((await send("lobby?salon=0123456789abcdef")).status).toBe(404);
    expect((await send("lobby?salon=..%2F..%2Fglobal")).status).toBe(404);
    const opening = { playerName: "Alice", cubeKey: CUBE };
    expect((await send("salons", { ...opening, pickSeconds: "90" })).status).toBe(400);
    expect((await send("salons", { ...opening, pickSeconds: 5 })).status).toBe(400);
    expect((await send("salons", { ...opening, playerName: " " })).status).toBe(400);
    expect((await send("seat/reclaim", { expectedRevision: 0 })).status).toBe(400);
    expect((await send("seat/reclaim", { expectedRevision: 0 }, "faux")).status).toBe(401);
    expect(await readdir(directory)).toEqual([]);
  });
});

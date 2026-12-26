import { mkdtemp, readdir, rm } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createRequestHandler } from "../../scripts/serve-web.mjs";

const CUBE = "titou_tribal";

interface SoloAnswer {
  readonly session: {
    readonly sessionId: string;
    readonly currentBooster: readonly { readonly instanceId: string }[];
    readonly playerPool: readonly { readonly instanceId: string }[];
  };
}

interface SalonAnswer {
  readonly resumeToken: string;
  readonly state: {
    readonly lobbyId: string;
    readonly packNumber: number;
    readonly pickNumber: number;
    readonly currentBooster: readonly object[];
  };
}

describe("drafts en cours sur le volume de CUBE_WORKSHOP_DIR", () => {
  let volume: string;
  let server: Server;
  let base: string;

  /** Each start gets a new resume secret, as a deployment without one configured does. */
  async function deploy(resumeSecret: string) {
    server = createServer(
      createRequestHandler({
        authEnabled: false,
        isTestEnv: true,
        multiplayerResumeSecret: resumeSecret,
      }),
    );
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    base = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
  }
  const stop = () => {
    server.closeAllConnections();
    return new Promise((resolve) => server.close(resolve));
  };

  async function call<T>(path: string, body?: object, headers: Record<string, string> = {}) {
    const response = await fetch(`${base}${path}`, {
      method: body ? "POST" : "GET",
      headers: { "Content-Type": "application/json", ...headers },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    expect(response.status).toBe(200);
    return (await response.json()) as T;
  }

  beforeEach(async () => {
    volume = await mkdtemp(join(tmpdir(), "dm-volume-"));
    vi.stubEnv("CUBE_WORKSHOP_DIR", join(volume, "cube-workshop"));
    await deploy("premier déploiement");
  });
  afterEach(async () => {
    await stop();
    vi.unstubAllEnvs();
    await rm(volume, { recursive: true, force: true });
  });

  it("reprend un draft Solo après un redéploiement", async () => {
    const { session } = await call<SoloAnswer>("/api/draft/start", {
      playerName: "Alice",
      cubeKey: CUBE,
      seed: 42,
    });
    const card = session.currentBooster[0]?.instanceId;
    await call("/api/draft/pick", { sessionId: session.sessionId, cardInstanceId: card });
    expect(await readdir(join(volume, "cube-workshop", "draft-sessions"))).toEqual([
      `${session.sessionId}.json`,
    ]);

    await stop();
    await deploy("second déploiement");

    const resumed = await call<SoloAnswer>(`/api/draft/session?sessionId=${session.sessionId}`);
    expect(resumed.session.playerPool.map(({ instanceId }) => instanceId)).toEqual([card]);
  });

  it("reprend un Salon commun et un Salon privé en plein draft après un redéploiement", async () => {
    let requests = 0;
    const send = (path: string, body: object, token?: string) =>
      call<SalonAnswer>(`/api/multiplayer/${path}`, body, {
        "Idempotency-Key": `requete-${String(++requests)}`,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      });
    const read = async (token: string) =>
      (
        await call<SalonAnswer>("/api/multiplayer/state", undefined, {
          Authorization: `Bearer ${token}`,
        })
      ).state;

    const opening = { playerName: "Alice", cubeKey: CUBE };
    const hosts = [
      await send("lobby/join", { ...opening, expectedRevision: 0 }),
      await send("salons", opening),
    ];
    const before = [];
    for (const host of hosts) {
      const guest = await send("lobby/join", {
        playerName: "Bob",
        salonId: host.state.lobbyId,
        expectedRevision: 1,
      });
      await send("ready", { ready: true, expectedRevision: 2 }, host.resumeToken);
      await send("ready", { ready: true, expectedRevision: 3 }, guest.resumeToken);
      const state = await read(host.resumeToken);
      expect(state).toMatchObject({ packNumber: 1, pickNumber: 1 });
      before.push(state.currentBooster);
    }
    const folder = join(volume, "cube-workshop", "multiplayer-draft");
    expect((await readdir(folder)).sort()).toEqual(["global.json", "salons"]);

    await stop();
    await deploy("second déploiement");

    const after = [];
    for (const host of hosts) after.push((await read(host.resumeToken)).currentBooster);
    expect(after).toEqual(before);
  });
});

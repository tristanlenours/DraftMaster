import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createRequestHandler } from "../../scripts/serve-web.mjs";
import type { LumenStore } from "../../src/lumen/types.ts";
import type { SoloDraftStore } from "../../src/solo-draft/solo-draft-store.ts";
import { createInMemorySoloDraftStore } from "../../src/solo-draft/solo-draft-store.ts";
import { createFakeIdentity, createMemoryLumenStore, FIRST_PASSWORD } from "../helpers/lumen.ts";

let server: Server | undefined;
let base = "";
let store: LumenStore;
let soloStore: SoloDraftStore;
/** Accounts whose access to DraftMaster was withdrawn. */
let refused: Set<string>;

interface Answer {
  readonly ok: boolean;
  readonly error?: string;
  readonly authenticated?: boolean;
  readonly playerName?: string | null;
  readonly session?: { readonly playerName: string };
}

function stop() {
  const running = server;
  server = undefined;
  return new Promise<void>((done) => {
    if (running)
      running.close(() => {
        done();
      });
    else done();
  });
}

async function listen(options: Parameters<typeof createRequestHandler>[0] = {}) {
  await stop();
  server = createServer(
    createRequestHandler({
      sitePassword: "guilde",
      authEnabled: true,
      lumenStore: store,
      lumenIdentity: createFakeIdentity([], refused),
      soloDraftStore: soloStore,
      soloLanguageModel: null,
      ...options,
    }),
  );
  await new Promise<void>((done) => server?.listen(0, "127.0.0.1", done));
  base = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
}

/** A browser: it keeps its cookies from one request to the next. */
function openBrowser() {
  const cookies = new Map<string, string>();
  async function send(path: string, body?: object) {
    const response = await fetch(base + path, {
      method: body ? "POST" : "GET",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": crypto.randomUUID(),
        Cookie: [...cookies].map(([name, value]) => `${name}=${value}`).join("; "),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    for (const line of response.headers.getSetCookie()) {
      if (!line.includes("Path=/;")) continue;
      const [, name = "", value = ""] = /^([^=]+)=([^;]*)/u.exec(line) ?? [];
      if (value) cookies.set(name, value);
      else cookies.delete(name);
    }
    return response;
  }
  return {
    cookies,
    page: async (path: string) => (await send(path)).text(),
    async call(path: string, body?: object) {
      const response = await send(path, body);
      return { status: response.status, body: (await response.json()) as Answer };
    },
    async join(user: string, name?: string) {
      await send("/api/auth/login", { password: "guilde" });
      await send("/api/lumen/site/session", { accessToken: user });
      if (name) await send("/api/lumen/site/profile", { displayName: name });
    },
  };
}

beforeEach(async () => {
  store = createMemoryLumenStore();
  refused = new Set();
  soloStore = createInMemorySoloDraftStore();
  await listen();
});
afterEach(async () => {
  await stop();
});

describe("Account required on the whole site", () => {
  it("asks for the password, then the account, then a name, and only then opens", async () => {
    const visitor = openBrowser();
    expect(await visitor.page("/")).toContain("Mot de passe de guilde");
    // Without the password nobody opens an account, nor spends the site's AI.
    expect((await visitor.call("/api/lumen/site/session", { accessToken: "user-a" })).status).toBe(
      401,
    );
    expect((await visitor.call("/api/lumen/site/email", { email: "a@example.test" })).status).toBe(
      401,
    );

    await visitor.call("/api/auth/login", { password: "guilde" });
    expect(await visitor.page("/")).toContain("Se connecter");
    expect((await visitor.call("/api/leaderboard")).body.error).toContain("compte");
    expect((await visitor.call("/api/lumen/site/email", { email: "a@example.test" })).status).toBe(
      200,
    );

    await visitor.call("/api/lumen/site/session", { accessToken: "user-a" });
    expect(await visitor.page("/")).toContain("Votre nom de joueur");
    expect((await visitor.call("/api/leaderboard")).status).toBe(401);
    expect((await visitor.call("/api/auth/status")).body.authenticated).toBe(false);

    await visitor.call("/api/lumen/site/profile", { displayName: "Alice" });
    expect(await visitor.page("/")).toContain("draft-player-name");
    expect(await visitor.page("/")).not.toContain("gate-card");
    expect((await visitor.call("/api/leaderboard")).status).toBe(200);
    expect((await visitor.call("/api/auth/status")).body).toMatchObject({
      authenticated: true,
      playerName: "Alice",
    });
  });

  it("does not ask the password again to somebody who has an account", async () => {
    const alice = openBrowser();
    await alice.join("user-a", "Alice");
    alice.cookies.delete("dm_auth");
    expect((await alice.call("/api/leaderboard")).status).toBe(200);
  });

  it("signs in with an address and a password", async () => {
    const alice = openBrowser();
    const credentials = { email: " User-A@example.test ", password: FIRST_PASSWORD };
    // The account does not replace the guild's password on a new device.
    expect((await alice.call("/api/lumen/site/session", credentials)).status).toBe(401);
    await alice.call("/api/auth/login", { password: "guilde" });
    const wrong = await alice.call("/api/lumen/site/session", { ...credentials, password: "faux" });
    expect(wrong.status).toBe(401);
    expect(wrong.body.error).toBe("E-mail ou mot de passe incorrect.");
    expect((await alice.call("/api/lumen/site/session", credentials)).status).toBe(200);
    expect(await alice.page("/")).toContain("Votre nom de joueur");
  });

  it("refuses an account that was not given DraftMaster", async () => {
    refused.add("user-a");
    const alice = openBrowser();
    await alice.call("/api/auth/login", { password: "guilde" });
    for (const proof of [
      { email: "user-a@example.test", password: FIRST_PASSWORD },
      { accessToken: "user-a" },
    ]) {
      const { status, body } = await alice.call("/api/lumen/site/session", proof);
      expect(status).toBe(403);
      expect(body.error).toContain("pas accès");
    }
    expect(alice.cookies.has("dm_player")).toBe(false);
    expect(await store.findPlayer("user-a")).toBeNull();
  });

  it("closes to somebody whose access is withdrawn, without waiting for the session to end", async () => {
    const alice = openBrowser();
    await alice.join("user-a", "Alice");
    refused.add("user-a");
    // A new server: the one-minute memory of open sessions is empty.
    await listen();
    expect((await alice.call("/api/leaderboard")).status).toBe(401);
    expect((await alice.call("/api/lumen/site/pairing", {})).status).toBe(401);
  });

  it("closes the site again when leaving, and refuses the old session", async () => {
    const alice = openBrowser();
    await alice.join("user-a", "Alice");
    const old = new Map(alice.cookies);
    await alice.call("/api/auth/logout", {});
    expect(alice.cookies.size).toBe(0);
    expect(await alice.page("/")).toContain("Mot de passe de guilde");
    alice.cookies.set("dm_player", old.get("dm_player") ?? "");
    expect((await alice.call("/api/leaderboard")).status).toBe(401);
  });

  it("keeps each name for one account", async () => {
    await openBrowser().join("user-a", "Alice");
    const bob = openBrowser();
    await bob.join("user-b");
    for (const displayName of ["alice", "Nouveau joueur", " "])
      expect((await bob.call("/api/lumen/site/profile", { displayName })).body.ok).toBe(false);
    expect((await bob.call("/api/lumen/site/profile", { displayName: "Bob" })).status).toBe(200);
    // Changing only the case of one's own name is not taking it from anybody.
    expect((await bob.call("/api/lumen/site/profile", { displayName: "BOB" })).status).toBe(200);
  });

  it("drafts under the account's name, whatever the browser says", async () => {
    const alice = openBrowser();
    await alice.join("user-a", "Alice");
    const { body } = await alice.call("/api/draft/start", { playerName: "Bob", seed: 42 });
    expect(body.session?.playerName).toBe("Alice");
    const salon = await alice.call("/api/multiplayer/salons", {
      playerName: "Bob",
      cubeKey: "titou_tribal",
    });
    expect(salon.status).toBe(200);
    expect(JSON.stringify(salon.body)).toContain('"displayName":"Alice"');
    expect(JSON.stringify(salon.body)).not.toContain('"displayName":"Bob"');
  });

  it("stays closed, without asking to sign in again, when accounts cannot be read", async () => {
    const alice = openBrowser();
    await alice.join("user-a", "Alice");
    await listen({
      lumenStore: { ...store, findSessionPlayer: () => Promise.reject(new Error("panne")) },
    });
    expect((await alice.call("/api/leaderboard")).status).toBe(503);
    expect(await alice.page("/")).toContain("indisponibles");
  });

  it("notes who came, once for all the files of a page", async () => {
    const visits: { id: string; at: Date }[] = [];
    store = createMemoryLumenStore(visits);
    await listen();
    const visitor = openBrowser();
    await visitor.call("/api/auth/login", { password: "guilde" });
    await visitor.page("/");
    expect(visits).toHaveLength(0);
    await visitor.join("user-a", "Alice");
    visits.length = 0;
    await visitor.page("/");
    await visitor.call("/api/leaderboard");
    expect(visits.map(({ id }) => id)).toEqual(["user-a"]);
  });

  it("opens even when visits cannot be noted", async () => {
    store = { ...store, noteVisit: () => Promise.reject(new Error("table absente")) };
    await listen();
    const alice = openBrowser();
    await alice.join("user-a", "Alice");
    expect((await alice.call("/api/leaderboard")).status).toBe(200);
  });

  it("can fall back to the password alone", async () => {
    await listen({ accountRequired: false });
    const visitor = openBrowser();
    await visitor.call("/api/auth/login", { password: "guilde" });
    expect((await visitor.call("/api/leaderboard")).status).toBe(200);
  });
});

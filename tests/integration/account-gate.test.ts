import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createRequestHandler } from "../../scripts/serve-web.mjs";
import type { LumenStore } from "../../src/lumen/types.ts";
import type { SoloDraftStore } from "../../src/solo-draft/solo-draft-store.ts";
import { createInMemorySoloDraftStore } from "../../src/solo-draft/solo-draft-store.ts";
import { createFakeIdentity, createMemoryLumenStore } from "../helpers/lumen.ts";

let server: Server | undefined;
let base = "";
let store: LumenStore;
let soloStore: SoloDraftStore;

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
      lumenIdentity: createFakeIdentity(),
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
    expect(await visitor.page("/")).toContain("Recevoir mon lien");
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

  it("can fall back to the password alone", async () => {
    await listen({ accountRequired: false });
    const visitor = openBrowser();
    await visitor.call("/api/auth/login", { password: "guilde" });
    expect((await visitor.call("/api/leaderboard")).status).toBe(200);
  });
});

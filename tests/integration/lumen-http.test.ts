import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { gzipSync } from "node:zlib";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createRequestHandler } from "../../scripts/serve-web.mjs";
import { DAILY_QUESTIONS } from "../../src/lumen/coach.ts";
import {
  createFakeIdentity,
  createMemoryLumenStore,
  FIRST_PASSWORD,
  gameId,
  uploadedGame,
} from "../helpers/lumen.ts";

let server: Server | undefined;
let base = "";
let sent: { email: string; returnUrl: string }[] = [];
let prompts: string[] = [];
let refused = new Set<string>();

type Json = Record<string, never> & {
  ok: boolean;
  error: string;
  token: string;
  code: string;
  matches: { id: string }[];
};

async function listen(options: Parameters<typeof createRequestHandler>[0]) {
  server = createServer(createRequestHandler(options));
  await new Promise<void>((done) => server?.listen(0, "127.0.0.1", done));
  base = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
}

async function call(path: string, body?: object, headers: Record<string, string> = {}) {
  const response = await fetch(`${base}/api/lumen${path}`, {
    method: body ? "POST" : "GET",
    headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...headers },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return {
    status: response.status,
    cookie: response.headers.get("set-cookie") ?? "",
    body: (await response.json()) as Json,
  };
}

async function signIn(user: string) {
  const { cookie, status } = await call("/site/session", { accessToken: user });
  expect(status).toBe(200);
  return { Cookie: cookie.split(";")[0] ?? "" };
}

async function connectDevice(session: Record<string, string>) {
  const { body } = await call("/site/pairing", {}, session);
  const paired = await call("/device/pair", { code: body.code, label: "PC" });
  return { code: body.code, headers: { Authorization: `Bearer ${paired.body.token}` } };
}

beforeEach(async () => {
  sent = [];
  prompts = [];
  refused = new Set();
  await listen({
    siteUrl: "https://draft.example.test/",
    lumenStore: createMemoryLumenStore(),
    lumenIdentity: createFakeIdentity(sent, refused),
    lumenAsk: (_system, prompt) => {
      prompts.push(prompt);
      return Promise.resolve({ success: true, content: "Prends Time Walk.", provider: "DeepSeek" });
    },
  });
});
afterEach(async () => {
  await new Promise((done) => server?.close(done));
});

describe("Lumen accounts", () => {
  it("sends the e-mail link back to the site only", async () => {
    expect((await call("/site/email", { email: " Ami@Example.test " })).status).toBe(200);
    expect(sent).toEqual([
      { email: "ami@example.test", returnUrl: "https://draft.example.test/matchs" },
    ]);
    expect((await call("/site/email", { email: "pas une adresse" })).status).toBe(400);
  });

  it("limits e-mail attempts from one address", async () => {
    const statuses = [];
    for (let i = 0; i < 11; i++)
      statuses.push((await call("/site/email", { email: "a@example.test" })).status);
    expect(statuses.at(-1)).toBe(429);
    expect(sent).toHaveLength(10);
  });

  it("changes the password with the current one, and closes the other browsers", async () => {
    const session = await signIn("user-a");
    const elsewhere = await signIn("user-a");
    const { headers } = await connectDevice(session);
    const change = (current: string, next: string) =>
      call("/site/password", { current, next }, session);
    expect((await change(FIRST_PASSWORD, "court")).status).toBe(400);
    expect((await change("faux", "nouveau-secret")).status).toBe(403);
    expect((await call("/site/matches", undefined, elsewhere)).status).toBe(200);

    expect((await change(FIRST_PASSWORD, "nouveau-secret")).status).toBe(200);
    expect((await call("/site/matches", undefined, session)).status).toBe(200);
    expect((await call("/site/matches", undefined, elsewhere)).status).toBe(401);
    expect((await call("/device/me", {}, headers)).status).toBe(200);
    const signInWith = async (password: string) =>
      (await call("/site/session", { email: "user-a@example.test", password })).status;
    expect(await signInWith(FIRST_PASSWORD)).toBe(401);
    expect(await signInWith("nouveau-secret")).toBe(200);
  });

  it("limits password attempts from one address", async () => {
    const statuses = [];
    for (let i = 0; i < 11; i++)
      statuses.push(
        (await call("/site/session", { email: "user-a@example.test", password: "faux" })).status,
      );
    expect(new Set(statuses.slice(0, 10))).toEqual(new Set([401]));
    expect(statuses.at(-1)).toBe(429);
  });

  it("disconnects Lumen when the account loses its access", async () => {
    const { headers } = await connectDevice(await signIn("user-a"));
    expect((await call("/device/me", {}, headers)).status).toBe(200);
    refused.add("user-a");
    expect((await call("/device/me", {}, headers)).status).toBe(401);
    expect((await call("/device/matches", { matches: [uploadedGame(1)] }, headers)).status).toBe(
      401,
    );
  });

  it("refuses an unknown link and a cross-site request", async () => {
    expect((await call("/site/session", { accessToken: "faux" })).status).toBe(401);
    const forged = await call(
      "/site/session",
      { accessToken: "user-a" },
      { "Sec-Fetch-Site": "cross-site" },
    );
    expect(forged.status).toBe(403);
  });

  it("keeps the session out of reach of scripts and ends it on sign-out", async () => {
    const { cookie } = await call("/site/session", { accessToken: "user-a" });
    expect(cookie).toContain("HttpOnly");
    const session = { Cookie: cookie.split(";")[0] ?? "" };
    expect((await call("/site/matches", undefined, session)).status).toBe(200);
    await call("/site/sign-out", {}, session);
    expect((await call("/site/matches", undefined, session)).status).toBe(401);
  });

  it("connects a device once per code, and a site session is not a device", async () => {
    const session = await signIn("user-a");
    const { code, headers } = await connectDevice(session);
    expect(code).toMatch(/^[2-9A-Z]{4}-[2-9A-Z]{4}$/u);
    expect((await call("/device/me", {}, headers)).status).toBe(200);
    expect((await call("/device/pair", { code })).status).toBe(401);
    const cookieToken = session.Cookie.split("=")[1] ?? "";
    expect((await call("/device/me", {}, { Authorization: `Bearer ${cookieToken}` })).status).toBe(
      401,
    );
    await call("/site/disconnect-devices", {}, session);
    expect((await call("/device/me", {}, headers)).status).toBe(401);
  });
});

describe("Lumen matches", () => {
  it("stores uploaded games once and serves stats, detail and replay", async () => {
    const session = await signIn("user-a");
    const { headers } = await connectDevice(session);
    const matches = [uploadedGame(1), uploadedGame(2, { result: "D", event: "Historic_Ladder" })];
    expect((await call("/device/matches", { matches }, headers)).body).toMatchObject({ saved: 2 });
    await call("/device/matches", { matches }, headers);

    const all = await call("/site/matches", undefined, session);
    expect(all.body).toMatchObject({
      events: ["CubeDraft_Powered_20261215", "Historic_Ladder"],
      stats: { total: { wins: 1, losses: 1 } },
    });
    expect(all.body.matches.map(({ id }) => id)).toEqual([gameId(2), gameId(1)]);
    const ladder = await call("/site/matches?event=Historic_Ladder", undefined, session);
    expect(ladder.body.matches).toHaveLength(1);
    const detail = await call(`/site/matches/${gameId(1)}`, undefined, session);
    expect(detail.body).toMatchObject({ match: { body: { note: "Garder une réponse." } } });
    const replay = await call(`/site/matches/${gameId(1)}/replay`, undefined, session);
    expect(replay.body).toMatchObject({ turns: [{ no: 1, me: true }] });
  });

  it("keeps results private until the player shares them, and notes always", async () => {
    const alice = await signIn("user-a");
    const bruno = await signIn("user-b");
    const { headers } = await connectDevice(alice);
    await call("/device/matches", { matches: [uploadedGame(1)] }, headers);

    expect((await call("/site/matches", undefined, bruno)).body.matches).toEqual([]);
    for (const path of ["", `/${gameId(1)}`, `/${gameId(1)}/replay`])
      expect((await call(`/site/matches${path}?player=user-a`, undefined, bruno)).status).toBe(403);
    expect((await call(`/site/matches/${gameId(1)}`, undefined, bruno)).status).toBe(404);

    await call("/site/profile", { displayName: "Alice", shareStats: true }, alice);
    expect((await call("/site/players", undefined, bruno)).body).toMatchObject({
      players: [{ id: "user-a", displayName: "Alice" }],
    });
    const shared = await call(`/site/matches/${gameId(1)}?player=user-a`, undefined, bruno);
    expect(shared.body).toMatchObject({ match: { result: "V", body: { topic: "", note: "" } } });
  });

  it("rejects an unreadable upload as a whole", async () => {
    const session = await signIn("user-a");
    const { headers } = await connectDevice(session);
    const broken = [
      uploadedGame(2, { id: "../autre" }),
      uploadedGame(2, { result: "gagné" }),
      uploadedGame(2, { colors: "XYZ" }),
      uploadedGame(2, { replay: "pas du gzip" }),
      uploadedGame(2, { replay: gzipSync("{}").toString("base64") }),
      uploadedGame(1),
    ];
    for (const match of broken) {
      const { status } = await call(
        "/device/matches",
        { matches: [uploadedGame(1), match] },
        headers,
      );
      expect(status).toBe(400);
    }
    expect((await call("/site/matches", undefined, session)).body.matches).toEqual([]);
  });

  it("erases everything when the player asks", async () => {
    const session = await signIn("user-a");
    const { headers } = await connectDevice(session);
    await call("/device/matches", { matches: [uploadedGame(1)] }, headers);
    await call("/site/forget", {}, session);
    expect((await call("/device/me", {}, headers)).status).toBe(401);
    const back = await signIn("user-a");
    expect((await call("/site/matches", undefined, back)).body.matches).toEqual([]);
  });
});

describe("Lumen coach", () => {
  it("answers a connected device with the site's model, up to a daily limit", async () => {
    const { headers } = await connectDevice(await signIn("user-a"));
    const question = { question: "Que prendre ?", context: "Booster : Time Walk" };
    expect((await call("/device/coach", question)).status).toBe(401);
    const { body } = await call("/device/coach", question, headers);
    expect(body).toMatchObject({ answer: "Prends Time Walk.", provider: "DeepSeek" });
    expect(prompts[0]).toContain("Time Walk");
    for (let i = 1; i < DAILY_QUESTIONS; i++) await call("/device/coach", question, headers);
    expect((await call("/device/coach", question, headers)).status).toBe(429);
  });
});

describe("Lumen texts", () => {
  it("writes for a connected device only, from known instructions", async () => {
    const { headers } = await connectDevice(await signIn("user-a"));
    const request = { kind: "draft", facts: "DOSSIER" };
    expect((await call("/device/write", request)).status).toBe(401);
    expect((await call("/device/write", request, headers)).body).toMatchObject({
      text: "Prends Time Walk.",
      provider: "DeepSeek",
    });
    expect((await call("/device/write", { kind: "poème", facts: "x" }, headers)).status).toBe(400);
    expect(prompts).toEqual(["DOSSIER"]);
  });
});

describe("Lumen behind the guild password", () => {
  it("lets devices in with their own token and keeps the site part locked", async () => {
    await new Promise((done) => server?.close(done));
    await listen({
      sitePassword: "guilde",
      authEnabled: true,
      lumenStore: createMemoryLumenStore(),
      lumenIdentity: createFakeIdentity(),
    });
    expect((await call("/device/pair", { code: "AAAA-AAAA" })).body.error).toContain("Code");
    expect((await call("/site/me")).body.error).toContain("mot de passe");
  });

  it("says so when nothing durable is configured", async () => {
    await new Promise((done) => server?.close(done));
    await listen({});
    expect((await call("/site/me")).status).toBe(503);
  });

  it("never publishes the Arena cube", async () => {
    const response = await fetch(`${base}/data/arena-cubes/arena_powered/guide.json`);
    expect(response.status).toBe(404);
  });
});

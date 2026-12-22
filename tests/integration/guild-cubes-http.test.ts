import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createRequestHandler } from "../../scripts/serve-web.mjs";
import { createGuildCubes } from "../../src/cube-creation/guild-cubes.ts";
import type { CubeProposal, GuildCubeSummary } from "../../src/cube-creation/guild-cubes.ts";
import type { AskAi } from "../../src/cube-creation/concept.ts";
import { loadCardLibrary } from "../../src/cube-creation/library.ts";
import { createCubeDirectory } from "../../src/cubes/cube-directory.ts";
import { loadCoachContext } from "../../src/cubes/coach-context.ts";
import { createTournamentCubeCatalog } from "../../src/tournaments/adapters.ts";
import { conceptAnswer, fakeCubeAi } from "../helpers/cube-creation.ts";

const PASSWORD = "test-only-passcode";
const brief = { idea: "Un cube simple pour débuter entre amis", size: 360, power: "peasant" };

let directory = "";
let server: Server | undefined;
let base = "";
let cookie = "";

async function start(options: { readonly ai?: AskAi; readonly protectedSite?: boolean } = {}) {
  const protectedSite = options.protectedSite ?? true;
  server = createServer(
    createRequestHandler({
      isTestEnv: true,
      authEnabled: protectedSite,
      ...(protectedSite ? { sitePassword: PASSWORD } : {}),
      workshopDirectory: directory,
      multiplayerDraftPath: join(directory, "multi.json"),
      soloSessionsDirectory: join(directory, "solo"),
      ...(options.ai ? { cubeCreationAi: options.ai } : {}),
    }),
  );
  await new Promise<void>((done) => server?.listen(0, "127.0.0.1", done));
  base = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
  if (!protectedSite) return;
  const login = await fetch(`${base}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password: PASSWORD }),
  });
  cookie = login.headers.get("set-cookie")?.split(";")[0] ?? "";
}

async function call(path: string, body?: object, headers: Record<string, string> = {}) {
  const response = await fetch(base + path, {
    method: body ? "POST" : "GET",
    headers: {
      Cookie: cookie,
      "Idempotency-Key": crypto.randomUUID(),
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { status: response.status, json: (await response.json()) as Record<string, unknown> };
}

async function propose() {
  const { json } = await call("/api/guild-cubes/proposals", brief);
  return json.proposal as CubeProposal;
}

async function createCube(name = "Cube <b>des</b> copains") {
  const { proposalId } = await propose();
  const saved = await call("/api/guild-cubes", { proposalId, name, owner: "Alice" });
  expect(saved.status).toBe(200);
  return saved.json.cube as GuildCubeSummary;
}

beforeEach(async () => {
  cookie = "";
  directory = await mkdtemp(join(tmpdir(), "dm-guild-cubes-"));
});
afterEach(async () => {
  const running = server;
  server = undefined;
  running?.closeAllConnections();
  if (running) await new Promise((done) => running.close(done));
  await rm(directory, { recursive: true, force: true });
});

describe("creating a guild cube", () => {
  it("proposes without saving, then feeds the whole chain once saved", async () => {
    const ai = fakeCubeAi();
    await start({ ai: ai.generateJson });
    const proposal = await propose();
    expect(proposal.cards).toHaveLength(360);
    expect(proposal.archetypes).toHaveLength(10);
    expect(ai.calls).toHaveLength(11);
    expect(ai.calls[0]?.user).toContain(brief.idea);
    expect((await call("/api/guild-cubes")).json.cubes).toEqual([]);
    expect(await readdir(directory)).not.toContain("created-cubes");

    const cube = await createCube();
    const { cubeKey } = cube;
    expect(cubeKey).toMatch(/^guilde_[a-z0-9_]+$/u);
    expect(cube).toMatchObject({ name: "Cube bdes/b copains", owner: "Alice", cardCount: 360 });
    expect((await call("/api/guild-cubes")).json).toMatchObject({
      canCreate: true,
      cubes: [{ cubeKey }],
    });

    // Cubes page, Cards and physical list
    expect((await call(`/data/cubes/${cubeKey}/cube-meta.json`)).json).toMatchObject({
      cubeKey,
      coachReadiness: { status: "partial" },
    });
    const workshopUrl = `/api/proxy-scans/workshop?cube=${cubeKey}`;
    const shown = (await call(workshopUrl)).json.list as {
      base: string;
      cards: { setCode: string; scryfallId: string }[];
      analysis: { archetypes: unknown[]; unknown: string[] } | null;
      suggested: unknown[];
    };
    expect(shown.cards).toHaveLength(360);
    expect(shown.cards.every((card) => card.setCode && card.scryfallId)).toBe(true);
    expect(shown.analysis?.archetypes).toHaveLength(10);
    expect(shown.analysis?.unknown).toEqual([]);
    expect(shown.suggested.length).toBeGreaterThan(10);

    // Drafts
    expect((await call(`/api/multiplayer/cube-list?cubeKey=${cubeKey}`)).json).toMatchObject({
      list: { kind: "published", cardCount: 360, reason: null },
    });
    expect(
      await call("/api/multiplayer/lobby/join", {
        playerName: "Alice",
        expectedRevision: 0,
        cubeKey,
      }),
    ).toMatchObject({ json: { ok: true } });
    const solo = await call("/api/draft/start", { playerName: "Alice", cubeKey, seed: 7 });
    expect(solo.json).toMatchObject({ ok: true, session: { cubeKey, isHomologated: false } });

    // Tournaments
    const catalog = createTournamentCubeCatalog({
      projectRoot: process.cwd(),
      guildCubes: {
        list: () => Promise.resolve([]),
        directory: createCubeDirectory(process.cwd(), directory),
      },
    });
    expect(await catalog.loadSnapshot(cubeKey)).toMatchObject({
      ok: true,
      value: { cubeKey, cubeName: cube.name },
    });
  });

  it("resumes a solo draft on a guild cube after a restart", async () => {
    await start({ ai: fakeCubeAi().generateJson });
    const { cubeKey } = await createCube();
    const solo = await call("/api/draft/start", { playerName: "Alice", cubeKey, seed: 7 });
    const { sessionId } = solo.json.session as { sessionId: string };
    server?.closeAllConnections();
    await new Promise((done) => server?.close(done));
    await start();
    expect((await call(`/api/draft/session?sessionId=${sessionId}`)).json).toMatchObject({
      ok: true,
      session: { sessionId, cubeKey, isHomologated: false },
    });
  });

  it("hides a retired cube but keeps it readable for what already uses it", async () => {
    await start({ ai: fakeCubeAi().generateJson });
    const { cubeKey } = await createCube();
    expect((await call("/api/guild-cubes/retire", { cubeKey })).status).toBe(200);
    expect((await call("/api/guild-cubes")).json.cubes).toEqual([]);
    expect((await call("/api/guild-cubes/retire", { cubeKey })).status).toBe(404);
    const context = await loadCoachContext(
      process.cwd(),
      cubeKey,
      createCubeDirectory(process.cwd(), directory)(cubeKey),
    );
    expect(context.ok).toBe(true);
  });

  it("saves a proposal once and refuses a name already taken", async () => {
    await start({ ai: fakeCubeAi().generateJson });
    const { proposalId } = await propose();
    const save = () => call("/api/guild-cubes", { proposalId, name: "Unique", owner: "Alice" });
    const statuses = (await Promise.all([save(), save()])).map(({ status }) => status).sort();
    expect(statuses).toEqual([200, 410]);
    const second = await propose();
    const again = { proposalId: second.proposalId, name: "unique", owner: "Bob" };
    expect((await call("/api/guild-cubes", again)).status).toBe(409);
    expect((await call("/api/guild-cubes", { ...again, name: "Autre" })).status).toBe(200);
  });
});

describe("refusals", () => {
  it("rejects bad briefs, foreign pages and path tricks", async () => {
    const ai = fakeCubeAi();
    await start({ ai: ai.generateJson });
    for (const bad of [{ idea: "court" }, { size: 100 }, { power: "alpha" }])
      expect((await call("/api/guild-cubes/proposals", { ...brief, ...bad })).status).toBe(400);
    expect(
      (await call("/api/guild-cubes/proposals", brief, { "Sec-Fetch-Site": "cross-site" })).status,
    ).toBe(403);
    expect((await call("/api/guild-cubes/retire", { cubeKey: "titou_tribal" })).status).toBe(404);
    expect((await call("/api/guild-cubes/retire", { cubeKey: "guilde_../x" })).status).toBe(404);
    expect(ai.calls).toHaveLength(0);
    await writeFile(join(directory, "secret.json"), "{}");
    const escape = await fetch(`${base}/data/cubes/guilde_x%2F..%2F..%2Fsecret.json`, {
      headers: { Cookie: cookie },
    });
    expect(escape.status).toBe(404);
  });

  it("asks for the guild login", async () => {
    const ai = fakeCubeAi();
    await start({ ai: ai.generateJson });
    cookie = "";
    expect((await call("/api/guild-cubes/proposals", brief)).status).toBe(401);
    expect(ai.calls).toHaveLength(0);
  });

  it("stays read-only on a site without a password", async () => {
    await start({ ai: fakeCubeAi().generateJson, protectedSite: false });
    expect((await call("/api/guild-cubes")).json).toMatchObject({ canCreate: false });
    expect((await call("/api/guild-cubes/proposals", brief)).status).toBe(403);
  });

  it("says so when no AI is configured, answers nothing, or answers nonsense", async () => {
    await start();
    expect((await call("/api/guild-cubes")).json).toMatchObject({ canCreate: false });
    expect((await call("/api/guild-cubes/proposals", brief)).status).toBe(503);
    const create = (content: unknown, success = true) =>
      createGuildCubes({
        workshopDirectory: directory,
        loadLibrary: () => loadCardLibrary(process.cwd()),
        askAi: () => Promise.resolve({ success, content, provider: "Test" }),
      }).propose(brief);
    await expect(create(null, false)).rejects.toThrow(/ne répond pas/u);
    await expect(create({ hello: "world" })).rejects.toThrow(/exploitable/u);
  });

  it("runs one creation at a time and lets the engine replace a silent archetype", async () => {
    const cubes = createGuildCubes({
      workshopDirectory: directory,
      loadLibrary: () => loadCardLibrary(process.cwd()),
      askAi: (_system, user) =>
        Promise.resolve(
          user.includes("CANDIDATES")
            ? { success: false, content: null, provider: "None" }
            : { success: true, content: conceptAnswer(), provider: "Test" },
        ),
    });
    const [first, second] = await Promise.allSettled([cubes.propose(brief), cubes.propose(brief)]);
    expect(second).toMatchObject({ status: "rejected", reason: { status: 429 } });
    if (first.status !== "fulfilled") throw first.reason;
    expect(first.value.cards).toHaveLength(360);
    expect(first.value.warnings.join("\n")).toMatch(/sans l’IA/u);
  });
});

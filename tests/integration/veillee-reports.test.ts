import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { exportReports } from "../../scripts/export-veillee.mjs";
import { createRequestHandler } from "../../scripts/serve-web.mjs";
import { createSupabaseLumenStore } from "../../src/lumen/supabase-store.ts";
import { readReport, type VeilleeReport } from "../../src/veillee/reports.ts";
import { createFakeIdentity, createMemoryLumenStore, gameId } from "../helpers/lumen.ts";

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]).toString("base64");
const report = (changes: Readonly<Record<string, unknown>> = {}) => ({
  id: gameId(1),
  kind: "game",
  build: "2026-12-30 ebbeae7",
  playedAt: "2026-12-30T18:00:00.000Z",
  summary: { won: true, grade: 9 },
  body: gzipSync("Start(seed:1)\n").toString("base64"),
  images: [{ rank: 1, body: JPEG }],
  ...changes,
});

describe("Veillée reports over HTTP", () => {
  let server: Server | undefined;
  let base = "";
  let refused = new Set<string>();
  let reports = new Map<string, VeilleeReport>();

  async function post(path: string, body: object, headers: Record<string, string> = {}) {
    const response = await fetch(`${base}/api/lumen${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
    });
    return {
      status: response.status,
      cookie: (response.headers.get("set-cookie") ?? "").split(";")[0] ?? "",
      body: (await response.json()) as Record<string, string>,
    };
  }

  beforeEach(async () => {
    refused = new Set();
    reports = new Map();
    server = createServer(
      createRequestHandler({
        lumenStore: createMemoryLumenStore([], reports),
        lumenIdentity: createFakeIdentity([], refused),
      }),
    );
    await new Promise<void>((done) => server?.listen(0, "127.0.0.1", done));
    base = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
  });
  afterEach(async () => {
    await new Promise((done) => server?.close(done));
  });

  async function connect(user: string) {
    const { cookie } = await post("/site/session", { accessToken: user });
    const { body } = await post("/site/pairing", {}, { Cookie: cookie });
    return (await post("/device/pair", { code: body.code, label: "Veillée" })).body;
  }

  it("keeps a report under the account of the device that sends it", async () => {
    const { id, token } = await connect("user-a");
    expect(id).toBe("user-a");
    const headers = { Authorization: `Bearer ${token ?? ""}` };
    expect((await post("/device/me", {}, headers)).body.id).toBe("user-a");
    expect((await post("/device/veillee", report())).status).toBe(401);
    expect((await post("/device/veillee", report(), headers)).body.saved).toBe(gameId(1));
    const again = report({ summary: { won: true, grade: 7 } });
    expect((await post("/device/veillee", again, headers)).status).toBe(200);
    expect([...reports.keys()]).toEqual([`user-a/${gameId(1)}`]);
    expect([...reports.values()][0]?.summary).toEqual({ won: true, grade: 7 });
    refused.add("user-a");
    expect((await post("/device/veillee", report(), headers)).status).toBe(401);
  });

  it("shows a finished game and its draft next to the games of Arena", async () => {
    const { cookie } = await post("/site/session", { accessToken: "user-a" });
    const { body } = await post("/site/pairing", {}, { Cookie: cookie });
    const { token } = (await post("/device/pair", { code: body.code, label: "Veillée" })).body;
    const headers = { Authorization: `Bearer ${token ?? ""}` };
    // Goblin Guide has a sheet; Armus only exists in the Arena cube.
    const [guide, armus] = [
      "51d9564b-44fc-4de1-9119-09d7b4089378",
      "42c77c4d-90bb-45d6-a9e0-36704b5a2b11",
    ];
    const pack = (text: string) => gzipSync(text).toString("base64");
    const draft = report({
      id: gameId(7),
      kind: "draft",
      images: [],
      summary: { cube: "titou_tribal" },
      body: pack(
        JSON.stringify({
          detail: { picks: [{ pack: [guide, armus], taken: guide }], deck: [guide] },
        }),
      ),
    });
    const game = report({
      summary: {
        finished: true,
        won: false,
        turns: 8,
        series: { draft: gameId(7), cube: "titou_tribal", foe: "Rémi" },
      },
      body: pack(`Start(seed:1,decks:None,me:(0))\nLists(decks:([("${guide}")],[("${armus}")]))\n`),
    });
    const unreadable = report({ id: gameId(3), kind: "draft", images: [], body: pack("[") });
    for (const sent of [draft, game, unreadable, report({ id: gameId(4) })])
      expect((await post("/device/veillee", sent, headers)).status).toBe(200);
    expect(reports.size).toBe(4);

    const read = async (path: string) => {
      const answer = await fetch(`${base}/api/lumen/site${path}`, { headers: { Cookie: cookie } });
      return (await answer.json()) as Record<string, unknown>;
    };
    const { matches, decks } = await read("/matches?source=veillee");
    expect((matches as { id: string }[]).map(({ id }) => id).sort()).toEqual([
      gameId(1),
      gameId(7),
    ]);
    expect(decks).toMatchObject([{ key: gameId(7), colors: "R", losses: 1, gameIds: [gameId(1)] }]);
    expect((await read("/matches?source=arena")).matches).toEqual([]);
    const { match } = await read(`/matches/${gameId(7)}`);
    expect((match as { body: { cards: object } }).body.cards).toEqual({
      "1": ["Goblin Guide", "Goblin Guide", 0],
      "2": ["Armus, Skin of Evil", "", 0],
    });
  });
});

describe("Veillée report validation", () => {
  it("accepts a draft without picture", () => {
    expect(readReport(report({ kind: "draft", images: undefined })).images).toEqual([]);
  });

  it.each([
    ["an unknown kind", { kind: "autre" }],
    ["a foreign identifier", { id: "../../etc" }],
    ["a build that is not a version", { build: "<script>" }],
    ["a bad date", { playedAt: "hier" }],
    ["a journal that is not gzip", { body: "AAAA" }],
    ["a summary that is a list", { summary: [] }],
    ["an endless summary", { summary: { text: "x".repeat(9000) } }],
    ["a picture that is not a JPEG", { images: [{ rank: 1, body: "AAAA" }] }],
    ["a picture without rank", { images: [{ rank: 0, body: JPEG }] }],
    [
      "two pictures of one moment",
      {
        images: [
          { rank: 1, body: JPEG },
          { rank: 1, body: JPEG },
        ],
      },
    ],
  ])("refuses %s", (_name, changes) => {
    expect(() => readReport(report(changes))).toThrow("Envoi illisible");
  });
});

/** Just enough of the Supabase query builder to keep and read rows of two tables. */
function createFakeClient() {
  const tables: Record<string, Record<string, unknown>[]> = {
    veillee_reports: [],
    veillee_images: [],
  };
  const from = (name: string) => {
    let found = tables[name] ?? [];
    const query = {
      upsert(values: Record<string, unknown> | Record<string, unknown>[]) {
        found = [values].flat();
        tables[name]?.push(...found);
        return query;
      },
      select: () => query,
      order: () => query,
      eq(column: string, value: unknown) {
        found = found.filter((row) => row[column] === value);
        return query;
      },
      gte(column: string, value: string) {
        found = found.filter((row) => String(row[column]) >= value);
        return query;
      },
      range(first: number, last: number) {
        found = found.slice(first, last + 1);
        return query;
      },
      then: (done: (reply: object) => unknown) =>
        Promise.resolve({ data: found, error: null }).then(done),
    };
    return query;
  };
  return { client: { from } as unknown as SupabaseClient, tables };
}

describe("Veillée export", () => {
  it("writes journals and pictures once, then only what is new", async () => {
    const { client, tables } = createFakeClient();
    const store = createSupabaseLumenStore(client);
    const player = "0a1b2c3d-0000-4000-8000-000000000000";
    const folder = await mkdtemp(join(tmpdir(), "veillee-export-"));
    try {
      await store.saveReport(player, readReport(report()));
      expect(await exportReports(client, folder)).toBe(1);
      const name = `0a1b2c3d-${gameId(1)}`;
      expect((await readdir(folder)).sort()).toEqual([
        `${name}.1.jpg`,
        `${name}.json`,
        `${name}.ron`,
        "releve.json",
      ]);
      expect(await readFile(join(folder, `${name}.ron`), "utf8")).toBe("Start(seed:1)\n");

      const [first] = tables.veillee_reports ?? [];
      if (first) first.updated_at = "2026-12-01T00:00:00.000Z";
      await store.saveReport(player, readReport(report({ id: gameId(2), images: [] })));
      expect(await exportReports(client, folder)).toBe(1);
      expect(await exportReports(client, folder, true)).toBe(2);
    } finally {
      await rm(folder, { recursive: true });
    }
  });
});

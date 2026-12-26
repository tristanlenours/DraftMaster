import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  createDailyPick,
  type DailyPack,
  type PickResult,
} from "../../src/daily-pick/daily-pick.ts";
import { createDailyPickHttpHandler } from "../../src/daily-pick/http-handler.ts";
import { createPublishedCubes } from "../../src/daily-pick/cubes.ts";
import type { PackCard } from "../../src/daily-pick/pack.ts";

const ALICE = "11111111-1111-4111-8111-111111111111";
const BRUNO = "22222222-2222-4222-8222-222222222222";
const cards = (offset: number): PackCard[] =>
  Array.from({ length: 40 }, (_, index) => ({
    oracleId: `card-${String(index + offset)}`,
    name: `Card ${String(index + offset)}`,
    elo: 1300 + index * 5,
    pickCount: 9000,
  }));

let directory = "";
let server: Server | undefined;
let base = "";
let now = new Date("2026-12-26T12:00:00Z");
let list = cards(0);

async function start(canRecord = true) {
  const handler = createDailyPickHttpHandler({
    dailyPick: createDailyPick({
      directory: join(directory, "daily-picks"),
      listCubes: () =>
        Promise.resolve([
          { cubeKey: "b", name: "B" },
          { cubeKey: "a", name: "A" },
        ]),
      loadCards: () => Promise.resolve(list),
      now: () => now,
    }),
    canRecord,
  });
  server = createServer((request, response) => void handler(request, response));
  await new Promise<void>((done) => server?.listen(0, "127.0.0.1", done));
  base = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}/api/daily-pick`;
}

async function get(path = "", member = ALICE) {
  const response = await fetch(base + path, { headers: { "X-Guild-Member": member } });
  return {
    status: response.status,
    body: (await response.json()) as DailyPack & { error: string },
  };
}

async function post(path: string, body: object, headers: Record<string, string> = {}) {
  const response = await fetch(base + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  return {
    status: response.status,
    body: (await response.json()) as { ok: boolean; error: string; result: PickResult },
  };
}

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "dm-daily-"));
  now = new Date("2026-12-26T12:00:00Z");
  list = cards(0);
});
afterEach(async () => {
  await new Promise((done) => {
    if (server) server.close(done);
    else done(undefined);
  });
  server = undefined;
  await rm(directory, { recursive: true, force: true });
});

describe("Pick du jour over HTTP", () => {
  it("gives everyone the same pack without its answers", async () => {
    await start();
    const [alice, bruno] = [await get(), await get("", BRUNO)];

    expect(alice.body.cards).toHaveLength(15);
    expect(bruno.body.cards).toEqual(alice.body.cards);
    expect(alice.body.result).toBeNull();
    expect(JSON.stringify(alice.body)).not.toMatch(/elo|ratings|level/u);
  });

  it("reveals the verdict and the other picks only to those who picked", async () => {
    await start();
    const { cards: pack } = (await get()).body;
    const first = await post("", {
      member: ALICE,
      name: "Alice",
      oracleId: pack[0],
      take: "Tempo",
    });
    expect(first.body.result).toMatchObject({ picked: pack[0], recorded: true });
    expect(first.body.result.ratings).toHaveLength(15);

    const before = (await get("", BRUNO)).body;
    expect(before).toMatchObject({ players: 1, result: null });
    expect(JSON.stringify(before)).not.toContain("Tempo");

    const second = await post("", { member: BRUNO, name: "Bruno", oracleId: pack[1] });
    expect(second.body.result.picks).toEqual([
      { name: "Alice", oracleId: pack[0], take: "Tempo", mine: false },
      { name: "Bruno", oracleId: pack[1], take: "", mine: true },
    ]);
  });

  it("keeps the first pick but lets its take change", async () => {
    await start();
    const { cards: pack } = (await get()).body;
    await post("", { member: ALICE, name: "Alice", oracleId: pack[0] });
    const again = await post("", { member: ALICE, name: "Alice", oracleId: pack[3] });
    expect(again.body.result.picked).toBe(pack[0]);

    const edited = await post("/take", { member: ALICE, take: "  Deux\n lignes " });
    expect(edited.body.result.picks[0]?.take).toBe("Deux lignes");
    expect((await post("/take", { member: BRUNO, take: "x" })).status).toBe(409);
  });

  it("counts every pick sent at the same time", async () => {
    await start();
    const { cards: pack } = (await get()).body;
    const members = Array.from({ length: 12 }, (_, index) =>
      ALICE.replace(/^11/u, String(index + 10)),
    );
    await Promise.all(members.map((member) => post("", { member, name: "M", oracleId: pack[0] })));

    expect((await get()).body.players).toBe(12);
  });

  it("freezes a played day when the cube changes, and never stores the member number", async () => {
    await start();
    const { cards: pack } = (await get()).body;
    await post("", { member: ALICE, name: "Alice", oracleId: pack[0] });
    list = cards(100);

    expect((await get("", BRUNO)).body.cards).toEqual(pack);
    const [file] = await readdir(join(directory, "daily-picks"));
    expect(file).toBe("2026-12-26.json");
    expect(await readFile(join(directory, "daily-picks", String(file)), "utf8")).not.toContain(
      ALICE,
    );
  });

  it("rejects bad input without writing anything", async () => {
    await start();
    const { cards: pack } = (await get()).body;
    const valid = { member: ALICE, name: "Alice", oracleId: pack[0] };
    const statuses = [
      await post("", { ...valid, oracleId: "elsewhere" }),
      await post("", { ...valid, member: "me" }),
      await post("", { ...valid, name: "  " }),
      await post("", { ...valid, take: "x".repeat(281) }),
      await post("", { ...valid, date: "2026-12-27" }),
      await post("", { ...valid, date: "../../x" }),
      await post("", valid, { "Sec-Fetch-Site": "cross-site" }),
    ].map(({ status }) => status);

    expect(statuses).toEqual([409, 400, 400, 400, 404, 404, 403]);
    await expect(readdir(join(directory, "daily-picks"))).rejects.toThrow();
  });

  it("opens the last six days and closes the others", async () => {
    await start();

    expect((await get("?date=2026-12-20")).status).toBe(200);
    expect((await get("?date=2026-12-19")).status).toBe(404);
  });

  it("judges without recording when the site is open to anyone", async () => {
    await start(false);
    const { cards: pack } = (await get()).body;
    const answer = await post("", { oracleId: pack[0] });

    expect(answer.body.result).toMatchObject({ recorded: false, picks: [] });
    expect((await post("/take", { member: ALICE, take: "x" })).status).toBe(403);
    await expect(readdir(join(directory, "daily-picks"))).rejects.toThrow();
  });

  it("replays a practice pack from its seed and keeps no trace", async () => {
    await start();
    const pack = (await get("/practice?cube=a&seed=abc")).body.cards;
    const answer = await post("/practice", { cube: "a", seed: "abc", oracleId: pack[2] });

    expect(pack).toHaveLength(15);
    expect(answer.body.result).toMatchObject({ picked: pack[2], recorded: false });
    expect((await get("/practice?cube=zzz&seed=abc")).status).toBe(404);
    await expect(readdir(join(directory, "daily-picks"))).rejects.toThrow();
  });
});

it("finds rated cards in every published cube", async () => {
  const published = createPublishedCubes(process.cwd(), () => Promise.resolve(true));
  const cubes = await published.listCubes();

  expect(cubes.length).toBeGreaterThan(0);
  for (const { cubeKey } of cubes) {
    const list = await published.loadCards(cubeKey);
    expect(list.filter(({ elo }) => elo !== null).length).toBeGreaterThan(300);
  }
});

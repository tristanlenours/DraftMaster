import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createRequestHandler } from "../../scripts/serve-web.mjs";

describe("Site vitrine", () => {
  const server = createServer();
  let directory: string;
  let base: string;
  const entry = { id: "archive", playerName: "Nico", overallScore: 90 };
  const draft = { id: "draft-1", sessionId: "session-1", seats: [] };

  beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), "vitrine-"));
    const leaderboardPath = join(directory, "records.json");
    const adminDraftsPath = join(directory, "admin.json");
    await writeFile(leaderboardPath, JSON.stringify([entry]));
    await writeFile(adminDraftsPath, JSON.stringify([draft]));
    await writeFile(join(directory, "archive.html"), "<h1>Archive</h1>");
    server.on(
      "request",
      createRequestHandler({
        authEnabled: false,
        leaderboardPath,
        adminDraftsPath,
        reportsDirectory: directory,
      }),
    );
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    base = "http://127.0.0.1:" + String((server.address() as AddressInfo).port);
  });
  afterAll(async () => {
    await new Promise<void>((resolve) =>
      server.close(() => {
        resolve();
      }),
    );
    await rm(directory, { recursive: true, force: true });
  });

  it.each([
    ["GET", "/api/draft/session"],
    ["POST", "/api/draft/start"],
    ["POST", "/api/draft/pick"],
    ["POST", "/api/draft/publish"],
    ["GET", "/api/multiplayer/lobby"],
    ["POST", "/api/multiplayer/salons"],
    ["PUT", "/api/multiplayer/deck"],
    ["GET", "/api/tournaments"],
    ["POST", "/api/tournaments"],
    ["POST", "/api/tournaments/recognize-deck"],
    ["POST", "/api/deck-lab/analyze"],
    ["GET", "/api/lumen/site/tournaments"],
    ["GET", "/api/unknown"],
    ["POST", "/api/admin/drafts"],
    ["POST", "/api/reports"],
    ["PUT", "/api/deck/archive"],
    ...["POST", "PUT", "PATCH", "DELETE"].map((method) => [method, "/api/leaderboard"]),
  ])("%s %s returns a JSON 404", async (method, route) => {
    const response = await fetch(base + route, { method });
    expect(response.status).toBe(404);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(await response.json()).toMatchObject({ ok: false });
  });

  // An identifier or a final slash would break every relative asset of the page.
  it.each([
    "/draft",
    "/multi",
    "/tournaments",
    "/deck-lab",
    "/draft/",
    "/multi/ABCD",
    "/Tournaments/s.1",
  ])("sends %s to the home page", async (route) => {
    const response = await fetch(base + route, { redirect: "manual" });
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/");
  });

  it("does not take a longer word for an old address", async () => {
    expect((await fetch(base + "/drafting", { redirect: "manual" })).status).toBe(200);
  });

  it("reads records, shared decks, Magiciens, reports and admin archives without changing files", async () => {
    async function get(route: string): Promise<unknown> {
      const response = await fetch(base + "/api/" + route);
      expect(response.status).toBe(200);
      return response.json();
    }
    const ranked = { ...entry, rank: 1 };
    expect(await get("leaderboard")).toEqual({ ok: true, entries: [ranked] });
    expect(await get("deck/archive")).toEqual({ ok: true, deck: ranked });
    const profiles = await get("magiciens");
    expect(profiles).toMatchObject({ ok: true });
    expect(profiles).toHaveProperty(
      "magiciens",
      expect.arrayContaining([expect.objectContaining({ slug: "nico", bestScore: 90 })]),
    );
    expect(await get("reports")).toMatchObject({
      ok: true,
      reports: [{ url: "/reports/archive.html" }],
    });
    expect(await (await fetch(base + "/reports/archive.html")).text()).toBe("<h1>Archive</h1>");
    expect(await get("admin/drafts")).toEqual({ ok: true, drafts: [draft] });
    expect(await get("admin/drafts/session-1")).toEqual({ ok: true, draft });
    expect((await readdir(directory)).sort()).toEqual([
      "admin.json",
      "archive.html",
      "records.json",
    ]);
    expect(await readFile(join(directory, "records.json"), "utf8")).toBe(JSON.stringify([entry]));
    expect(await readFile(join(directory, "admin.json"), "utf8")).toBe(JSON.stringify([draft]));
  });
});

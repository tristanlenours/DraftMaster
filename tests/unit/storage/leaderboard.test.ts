import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { rankLeaderboardEntries, getLeaderboard } from "../../../src/storage/local-leaderboard.ts";
import type { LeaderboardEntry } from "../../../src/storage/record-types.ts";

describe("Mur des Records", () => {
  let directory: string;
  let file: string;
  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), "leaderboard-"));
    file = join(directory, "leaderboard.json");
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await rm(directory, { recursive: true, force: true });
  });

  it("ranks entries by score descending, then duration ascending", () => {
    const entries: LeaderboardEntry[] = [
      {
        id: "1",
        playerName: "Player Slow 85",
        overallScore: 85,
        macroAxes: { power: 85, synergy: 85, consistency: 85 },
        radar: { power: 85, synergy: 85, curve: 85, mana: 85, interaction: 85 },
        archetype: {
          category: "aggro",
          primaryColors: ["R"],
          splashColors: [],
          label: "Aggro",
          description: "",
        },
        draftDurationSeconds: 500,
        totalDurationSeconds: 1000,
        seed: 1,
        cubeKey: "titou_tribal",
        occurredAt: "2026-09-01T10:00:00.000Z",
        isHomologated: true,
        reports: { walkthroughUrl: "", boostersUrl: "" },
        maindeckCards: [],
        basicLands: { Plains: 0, Island: 0, Swamp: 0, Mountain: 17, Forest: 0 },
      },
      {
        id: "2",
        playerName: "Player Fast 85",
        overallScore: 85,
        macroAxes: { power: 85, synergy: 85, consistency: 85 },
        radar: { power: 85, synergy: 85, curve: 85, mana: 85, interaction: 85 },
        archetype: {
          category: "aggro",
          primaryColors: ["R"],
          splashColors: [],
          label: "Aggro",
          description: "",
        },
        draftDurationSeconds: 300,
        totalDurationSeconds: 600,
        seed: 2,
        cubeKey: "titou_tribal",
        occurredAt: "2026-09-02T10:00:00.000Z",
        isHomologated: true,
        reports: { walkthroughUrl: "", boostersUrl: "" },
        maindeckCards: [],
        basicLands: { Plains: 0, Island: 0, Swamp: 0, Mountain: 17, Forest: 0 },
      },
      {
        id: "3",
        playerName: "Champion 92",
        overallScore: 92,
        macroAxes: { power: 92, synergy: 92, consistency: 92 },
        radar: { power: 92, synergy: 92, curve: 92, mana: 92, interaction: 92 },
        archetype: {
          category: "control",
          primaryColors: ["U", "W"],
          splashColors: [],
          label: "Control",
          description: "",
        },
        draftDurationSeconds: 400,
        totalDurationSeconds: 800,
        seed: 3,
        cubeKey: "titou_tribal",
        occurredAt: "2026-09-03T10:00:00.000Z",
        isHomologated: true,
        reports: { walkthroughUrl: "", boostersUrl: "" },
        maindeckCards: [],
        basicLands: { Plains: 9, Island: 8, Swamp: 0, Mountain: 0, Forest: 0 },
      },
    ];

    const ranked = rankLeaderboardEntries(entries);
    expect(ranked[0]?.playerName).toBe("Champion 92");
    expect(ranked[0]?.rank).toBe(1);

    expect(ranked[1]?.playerName).toBe("Player Fast 85");
    expect(ranked[1]?.rank).toBe(2);

    expect(ranked[2]?.playerName).toBe("Player Slow 85");
    expect(ranked[2]?.rank).toBe(3);
  });

  it("loads empty records if file is absent", async () => {
    const list = await getLeaderboard(file);
    expect(list.length).toBe(0);
  });

  it("reads the seed without writing it, then prefers the runtime file", async () => {
    const seedFile = join(directory, "seed.json");
    const seeded = {
      id: "rec-seed",
      playerName: "Seed Champion",
      overallScore: 88,
      macroAxes: { power: 88, synergy: 88, consistency: 88 },
      radar: { power: 88, synergy: 88, curve: 88, mana: 88, interaction: 88 },
      archetype: {
        category: "aggro" as const,
        primaryColors: ["R" as const],
        splashColors: [],
        label: "Mono-Red",
        description: "",
      },
      draftDurationSeconds: 200,
      totalDurationSeconds: 400,
      seed: 1,
      cubeKey: "titou_tribal",
      occurredAt: "2026-09-14T16:50:00.000Z",
      isHomologated: true,
      reports: { walkthroughUrl: "/reports/s.html", boostersUrl: "/reports/s-boosters.html" },
      maindeckCards: [],
      basicLands: { Plains: 0, Island: 0, Swamp: 0, Mountain: 17, Forest: 0 },
    };
    await writeFile(seedFile, JSON.stringify([seeded]), "utf8");
    try {
      const fromSeed = await getLeaderboard(file, { seedPath: seedFile });
      expect(fromSeed.map((entry) => entry.playerName)).toEqual(["Seed Champion"]);

      expect(await readdir(directory)).toEqual(["seed.json"]);
      await writeFile(file, JSON.stringify([seeded]));
      await writeFile(seedFile, "[]", "utf8");
      const later = await getLeaderboard(file, { seedPath: seedFile });
      expect(later.map((entry) => entry.playerName)).toEqual(["Seed Champion"]);
    } finally {
      await rm(seedFile, { force: true });
    }
  });

  it("leaves an unreadable file in place", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const damaged = '[{"id":"rec-precious","playerName":"Champion"';
    await writeFile(file, damaged, "utf8");

    expect(await getLeaderboard(file)).toEqual([]);

    expect(await readdir(directory)).toEqual(["leaderboard.json"]);
    expect(await readFile(file, "utf8")).toBe(damaged);
    expect(warn).toHaveBeenCalledOnce();
  });
});

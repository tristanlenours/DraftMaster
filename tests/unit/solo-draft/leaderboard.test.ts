import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  rankLeaderboardEntries,
  getLeaderboard,
  addLeaderboardEntry,
} from "../../../src/storage/local-leaderboard.ts";
import type { LeaderboardEntry } from "../../../src/solo-draft/solo-draft-types.ts";

const TEST_LEADERBOARD_FILE = "data/test-leaderboard.json";

describe("Mur des Records / Leaderboard", () => {
  beforeEach(async () => {
    try {
      await rm(TEST_LEADERBOARD_FILE, { force: true });
    } catch {
      // ignore
    }
  });

  afterEach(async () => {
    try {
      await rm(TEST_LEADERBOARD_FILE, { force: true });
    } catch {
      // ignore
    }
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
    const list = await getLeaderboard(TEST_LEADERBOARD_FILE);
    expect(list.length).toBe(0);
  });

  it("starts a missing runtime leaderboard from the versioned seed, then keeps its own file", async () => {
    const seedFile = "data/test-leaderboard-seed.json";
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
      const fromSeed = await getLeaderboard(TEST_LEADERBOARD_FILE, { seedPath: seedFile });
      expect(fromSeed.map((entry) => entry.playerName)).toEqual(["Seed Champion"]);

      // The runtime file now exists: later changes to the seed no longer leak in.
      await writeFile(seedFile, "[]", "utf8");
      const later = await getLeaderboard(TEST_LEADERBOARD_FILE, { seedPath: seedFile });
      expect(later.map((entry) => entry.playerName)).toEqual(["Seed Champion"]);
    } finally {
      await rm(seedFile, { force: true });
    }
  });

  it("adds a new high score at rank 1 and flags isNewHighScore", async () => {
    const result = await addLeaderboardEntry(
      {
        playerName: "Super Grand Master",
        overallScore: 99,
        macroAxes: { power: 99, synergy: 99, consistency: 99 },
        radar: { power: 99, synergy: 99, curve: 99, mana: 99, interaction: 99 },
        archetype: {
          category: "combo",
          primaryColors: ["W", "U", "B", "R", "G"],
          splashColors: [],
          label: "God Tier Cube",
          description: "",
        },
        draftDurationSeconds: 250,
        totalDurationSeconds: 500,
        seed: 42,
        cubeKey: "titou_tribal",
        occurredAt: new Date().toISOString(),
        isHomologated: true,
        reports: {
          walkthroughUrl: "/reports/test.html",
          boostersUrl: "/reports/test-boosters.html",
        },
        maindeckCards: [],
        basicLands: { Plains: 4, Island: 4, Swamp: 3, Mountain: 3, Forest: 3 },
      },
      TEST_LEADERBOARD_FILE,
    );

    expect(result.isNewHighScore).toBe(true);
    expect(result.entry.rank).toBe(1);
    expect(result.allEntries[0]?.playerName).toBe("Super Grand Master");

    // Persisted properly
    const reloaded = await getLeaderboard(TEST_LEADERBOARD_FILE);
    expect(reloaded[0]?.playerName).toBe("Super Grand Master");
  });

  it("upserts an entry published twice under the same id instead of duplicating it", async () => {
    const payload = {
      playerName: "Idempotent Drafter",
      overallScore: 77,
      macroAxes: { power: 77, synergy: 77, consistency: 77 },
      radar: { power: 77, synergy: 77, curve: 77, mana: 77, interaction: 77 },
      archetype: {
        category: "midrange" as const,
        primaryColors: ["G" as const],
        splashColors: [],
        label: "Mono-Green",
        description: "",
      },
      draftDurationSeconds: 300,
      totalDurationSeconds: 600,
      seed: 7,
      cubeKey: "titou_tribal",
      occurredAt: "2026-10-25T10:00:00.000Z",
      isHomologated: true,
      reports: { walkthroughUrl: "/reports/a.html", boostersUrl: "/reports/a-boosters.html" },
      maindeckCards: [],
      basicLands: { Plains: 0, Island: 0, Swamp: 0, Mountain: 0, Forest: 17 },
    };

    const first = await addLeaderboardEntry(payload, TEST_LEADERBOARD_FILE, "rec-session-1");
    const second = await addLeaderboardEntry(payload, TEST_LEADERBOARD_FILE, "rec-session-1");

    expect(first.entry.id).toBe("rec-session-1");
    expect(second.entry.id).toBe("rec-session-1");
    const reloaded = await getLeaderboard(TEST_LEADERBOARD_FILE);
    expect(reloaded.filter((entry) => entry.id === "rec-session-1")).toHaveLength(1);
  });

  describe("durability", () => {
    let directory: string;
    let file: string;
    const payload = (playerName: string) => ({
      playerName,
      overallScore: 70,
      macroAxes: { power: 70, synergy: 70, consistency: 70 },
      radar: { power: 70, synergy: 70, curve: 70, mana: 70, interaction: 70 },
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
      reports: { walkthroughUrl: "", boostersUrl: "" },
      maindeckCards: [],
      basicLands: { Plains: 0, Island: 0, Swamp: 0, Mountain: 17, Forest: 0 },
    });

    beforeEach(async () => {
      directory = await mkdtemp(join(tmpdir(), "leaderboard-"));
      file = join(directory, "leaderboard.json");
    });
    afterEach(async () => {
      vi.restoreAllMocks();
      await rm(directory, { recursive: true, force: true });
    });

    it("keeps every record published at the same time", async () => {
      await Promise.all(
        Array.from({ length: 10 }, (_, index) =>
          addLeaderboardEntry(payload(`Player ${String(index)}`), file, `rec-${String(index)}`),
        ),
      );
      expect(new Set((await getLeaderboard(file)).map(({ id }) => id)).size).toBe(10);
      expect(await readdir(directory)).toEqual(["leaderboard.json"]);
    });

    it("sets an unreadable file aside instead of overwriting it", async () => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
      const damaged = '[{"id":"rec-precious","playerName":"Champion"';
      await writeFile(file, damaged, "utf8");

      expect(await getLeaderboard(file)).toEqual([]);

      const kept = (await readdir(directory)).filter((name) => name.includes(".corrupt-"));
      expect(kept).toHaveLength(1);
      expect(await readFile(join(directory, kept[0] ?? ""), "utf8")).toBe(damaged);
      expect(warn).toHaveBeenCalledOnce();
    });
  });
});

import { readJsonArray } from "./atomic-file.ts";
import type { LeaderboardEntry } from "./record-types.ts";

const DEFAULT_LEADERBOARD_PATH = "data/leaderboard.json";
/** Versioned reference records; the runtime file above is local state, not versioned. */
const DEFAULT_LEADERBOARD_SEED_PATH = "data/seeds/leaderboard.json";

export function rankLeaderboardEntries(entries: readonly LeaderboardEntry[]): LeaderboardEntry[] {
  const sorted = [...entries].sort((a, b) => {
    // 1. Overall Score descending
    if (b.overallScore !== a.overallScore) {
      return b.overallScore - a.overallScore;
    }
    // 2. Total Duration ascending (speedrun tiebreaker)
    if (a.totalDurationSeconds !== b.totalDurationSeconds) {
      return a.totalDurationSeconds - b.totalDurationSeconds;
    }
    // 3. Most recent date first
    return Date.parse(b.occurredAt) - Date.parse(a.occurredAt);
  });

  return sorted.map((entry, index) => ({
    ...entry,
    rank: index + 1,
  }));
}

/**
 * Reads the local leaderboard. When the runtime file does not exist yet (fresh clone
 * or deployment), it starts from the seed: the default one for the default path,
 * none for custom paths unless `seedPath` is given.
 */
export async function getLeaderboard(
  customPath: string = DEFAULT_LEADERBOARD_PATH,
  options: { readonly seedPath?: string | undefined } = {},
): Promise<LeaderboardEntry[]> {
  const existing = await readJsonArray<LeaderboardEntry>(customPath);
  if (existing) return rankLeaderboardEntries(existing);

  const seedPath =
    options.seedPath ??
    (customPath === DEFAULT_LEADERBOARD_PATH ? DEFAULT_LEADERBOARD_SEED_PATH : undefined);
  const seeded = seedPath ? ((await readJsonArray<LeaderboardEntry>(seedPath)) ?? []) : [];
  return rankLeaderboardEntries(seeded);
}

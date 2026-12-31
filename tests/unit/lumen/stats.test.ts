import { describe, expect, it } from "vitest";

import { computeDecks, computeStats, dayOf } from "../../../src/lumen/stats.ts";
import type { MatchSummary } from "../../../src/lumen/types.ts";

const game = (minute: number, changes: Partial<MatchSummary> = {}): MatchSummary => ({
  id: String(minute),
  kind: "game",
  event: "Cube",
  playedAt: new Date(Date.UTC(2026, 11, 20, 12, minute)).toISOString(),
  result: "V",
  onPlay: true,
  turns: 10,
  colors: "UG",
  opponentColors: "R",
  opponent: "",
  draftId: null,
  ...changes,
});

describe("Lumen stats", () => {
  it("counts results without letting draws or drafts change the win rate", () => {
    const stats = computeStats([
      game(1),
      game(2, { result: "D", onPlay: false }),
      game(3, { result: "V", onPlay: false }),
      game(4, { result: "N", onPlay: null }),
      game(5, { kind: "draft", result: null }),
    ]);
    expect(stats.total).toEqual({ wins: 2, losses: 1, draws: 1, winRate: 2 / 3 });
    expect(stats.onPlay.winRate).toBe(1);
    expect(stats.onDraw.winRate).toBe(0.5);
  });

  it("reads the current streak from the latest decided games, whatever the input order", () => {
    const games = [game(1), game(2, { result: "D" }), game(3, { result: "D" })];
    expect(computeStats(games).streak).toBe(-2);
    expect(computeStats([...games].reverse()).streak).toBe(-2);
    expect(computeStats([...games, game(4, { result: "N" })]).streak).toBe(-2);
    expect(computeStats([...games, game(4)]).streak).toBe(1);
  });

  it("groups by format, colours and opponent, most played first", () => {
    const stats = computeStats([
      game(1, { colors: "WR", opponent: "Elfes" }),
      game(2),
      game(3, { event: "Ladder" }),
    ]);
    expect(stats.byEvent.map(({ key }) => key)).toEqual(["Cube", "Ladder"]);
    expect(stats.byColors.map(({ key }) => key)).toEqual(["UG", "WR"]);
    expect(stats.byOpponent.map(({ key }) => key)).toEqual(["R", "Elfes"]);
  });

  it("has no rate, streak or average without games", () => {
    const stats = computeStats([]);
    expect(stats.total.winRate).toBeNull();
    expect(stats.streak).toBe(0);
    expect(stats.averageTurns).toBeNull();
  });

  it("gives one line per deck, a draft keeping its own whatever its colours", () => {
    const decks = computeDecks([
      game(1, { draftId: "d", colors: "UG" }),
      game(5, { draftId: "d", colors: "UBG", result: "D", onPlay: false }),
      game(2),
      game(3, { event: "Ladder" }),
      game(4),
      game(6, { kind: "draft", id: "d", result: null }),
    ]);
    expect(decks.map(({ key }) => key)).toEqual(["d", "Cube|UG", "Ladder|UG"]);
    expect(decks[0]).toMatchObject({
      draftId: "d",
      colors: "UBG",
      wins: 1,
      losses: 1,
      gameIds: ["5", "1"],
    });
    expect(decks[0]?.onDraw.losses).toBe(1);
  });

  it("files a late game under the player's own evening", () => {
    expect(dayOf("2026-12-20T23:30:00.000Z")).toBe("2026-12-21");
    expect(dayOf("2026-07-20T21:30:00.000Z")).toBe("2026-07-20");
  });
});

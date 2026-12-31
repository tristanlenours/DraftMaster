import type { MatchSummary } from "./types.ts";

export interface Tally {
  readonly wins: number;
  readonly losses: number;
  readonly draws: number;
  /** Wins among decided games, 0 to 1; null without any. */
  readonly winRate: number | null;
}

export interface TallyLine extends Tally {
  readonly key: string;
}

export interface MatchStats {
  readonly total: Tally;
  readonly onPlay: Tally;
  readonly onDraw: Tally;
  /** Positive for wins in a row, negative for losses in a row. Draws are skipped. */
  readonly streak: number;
  readonly averageTurns: number | null;
  readonly byEvent: readonly TallyLine[];
  readonly byColors: readonly TallyLine[];
  readonly byOpponent: readonly TallyLine[];
  /** One line per day played, oldest first. */
  readonly byDay: readonly TallyLine[];
}

export function tally(games: readonly MatchSummary[]): Tally {
  const count = (result: string) => games.filter((game) => game.result === result).length;
  const wins = count("V");
  const losses = count("D");
  return {
    wins,
    losses,
    draws: count("N"),
    winRate: wins + losses > 0 ? wins / (wins + losses) : null,
  };
}

function group(games: readonly MatchSummary[], keyOf: (game: MatchSummary) => string): TallyLine[] {
  return [...Map.groupBy(games, keyOf)].map(([key, items]) => ({ key, ...tally(items) }));
}

const played = (line: Tally) => line.wins + line.losses + line.draws;
const mostPlayed = (lines: TallyLine[]) =>
  lines.sort((a, b) => played(b) - played(a) || a.key.localeCompare(b.key));

/** Day in Paris time: a session that ends after midnight UTC stays on the player's evening. */
export function dayOf(playedAt: string): string {
  return new Date(playedAt).toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
}

function currentStreak(newestFirst: readonly MatchSummary[]): number {
  const decided = newestFirst.filter(({ result }) => result === "V" || result === "D");
  const last = decided[0]?.result;
  if (!last) return 0;
  const end = decided.findIndex(({ result }) => result !== last);
  const length = end === -1 ? decided.length : end;
  return last === "V" ? length : -length;
}

/** Results of the games of `matches`; drafts have no result and are ignored. */
export function computeStats(matches: readonly MatchSummary[]): MatchStats {
  const games = matches
    .filter(({ kind }) => kind === "game")
    .sort((a, b) => b.playedAt.localeCompare(a.playedAt));
  const lengths = games.flatMap(({ turns }) => (turns === null ? [] : [turns]));
  return {
    total: tally(games),
    onPlay: tally(games.filter(({ onPlay }) => onPlay === true)),
    onDraw: tally(games.filter(({ onPlay }) => onPlay === false)),
    streak: currentStreak(games),
    averageTurns:
      lengths.length > 0 ? lengths.reduce((sum, turns) => sum + turns, 0) / lengths.length : null,
    byEvent: mostPlayed(group(games, ({ event }) => event)),
    byColors: mostPlayed(group(games, ({ colors }) => colors)),
    byOpponent: mostPlayed(
      group(games, ({ opponent, opponentColors }) => opponent || opponentColors),
    ),
    byDay: group(games, ({ playedAt }) => dayOf(playedAt)).sort((a, b) =>
      a.key.localeCompare(b.key),
    ),
  };
}

export interface DeckLine extends Tally {
  /** The draft the deck comes from, else its format and colours. */
  readonly key: string;
  readonly draftId: string | null;
  readonly event: string;
  readonly colors: string;
  /** ISO date of the latest game. */
  readonly lastPlayedAt: string;
  /** Oldest last, like the games of the page. The first one holds the list shown. */
  readonly gameIds: readonly string[];
  readonly onPlay: Tally;
  readonly onDraw: Tally;
}

/** One line per deck, latest played first. A draft gives one deck, whatever its later changes. */
export function computeDecks(matches: readonly MatchSummary[]): DeckLine[] {
  const games = matches
    .filter(({ kind }) => kind === "game")
    .sort((a, b) => b.playedAt.localeCompare(a.playedAt));
  const keyOf = ({ draftId, event, colors }: MatchSummary) => draftId ?? `${event}|${colors}`;
  return [...Map.groupBy(games, keyOf)].flatMap(([key, items]) => {
    const [latest] = items;
    if (!latest) return [];
    return [
      {
        key,
        draftId: latest.draftId,
        event: latest.event,
        colors: latest.colors,
        lastPlayedAt: latest.playedAt,
        gameIds: items.map(({ id }) => id),
        ...tally(items),
        onPlay: tally(items.filter(({ onPlay }) => onPlay === true)),
        onDraw: tally(items.filter(({ onPlay }) => onPlay === false)),
      },
    ];
  });
}

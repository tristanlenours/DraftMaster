import { gunzipSync } from "node:zlib";

import type { LumenCard, MatchBody, MatchResult, UploadedMatch } from "../lumen/types.ts";
import type { VeilleeReport } from "./reports.ts";

/** What the page needs to know about a card named by its Oracle identity. */
export interface KnownCard {
  readonly name: string;
  readonly frenchName: string;
  /** Subset of "WUBRG". */
  readonly colors: string;
  readonly land: boolean;
}
export type FindCard = (oracleId: string) => KnownCard | undefined;

type Fields = Readonly<Record<string, unknown>>;

/** Every event of Veillée starts with this word; Arena never uses it. */
export const VEILLEE_EVENT = "Veillee";
const MAX_JOURNAL_BYTES = 16 * 1024 * 1024;
const MATCH_ID = /^[0-9a-f]{32}$/u;
const COLORS = [
  ["W", "White", "Plains", "Plaine"],
  ["U", "Blue", "Island", "Île"],
  ["B", "Black", "Swamp", "Marais"],
  ["R", "Red", "Mountain", "Montagne"],
  ["G", "Green", "Forest", "Forêt"],
] as const;
const BASICS = new Map<string, KnownCard>(
  COLORS.map(([, mana, name, frenchName]) => [
    `basic-${mana}`,
    { name, frenchName, colors: "", land: true },
  ]),
);

const isFields = (value: unknown): value is Fields =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const text = (value: unknown, max: number) =>
  typeof value === "string" ? value.slice(0, max) : "";
const strings = (value: unknown, max: number): string[] =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string").slice(0, max)
    : [];
const matchId = (value: unknown) =>
  typeof value === "string" && MATCH_ID.test(value) ? value : null;
const eventOf = (value: unknown) => {
  const cube = text(value, 80).replace(/[^\w-]/gu, "");
  return cube ? `${VEILLEE_EVENT}_${cube}` : VEILLEE_EVENT;
};

/** Numbers the cards of one match: the page names them through `cards`, as it does for Arena. */
function numberCards(find: FindCard) {
  const numbers = new Map<string, number>();
  const cards: Record<string, LumenCard> = {};
  const known = (id: string) => BASICS.get(id) ?? find(id);
  const number = (id: string): number => {
    const seen = numbers.get(id);
    if (seen !== undefined) return seen;
    const next = numbers.size + 1;
    numbers.set(id, next);
    const card = known(id);
    cards[String(next)] = [card?.name ?? "", card?.frenchName ?? "", card?.land ? 1 : 0];
    return next;
  };
  return { cards, known, all: (ids: readonly string[]) => ids.map(number) };
}

/** Same rule as Lumen: three cards make a colour of the deck, a splash does not. */
function colorsOf(ids: readonly string[], known: FindCard): string {
  const spells = ids.map(known).filter((card) => card !== undefined && !card.land);
  const having = (least: number) =>
    COLORS.map(([color]) => color)
      .filter((color) => spells.filter((card) => card?.colors.includes(color)).length >= least)
      .join("");
  return having(3) || having(1);
}

/** Decks written by the game in its journal, by seat, and the seat of the player. */
function readDecks(journal: string): { readonly mine: string[]; readonly theirs: string[] } {
  const lines = journal.split("\n", 6);
  const seat = /^Start\(.*\bme:\((\d)\)/u.exec(lines[0] ?? "")?.[1] === "1" ? 1 : 0;
  const lists = lines.find((line) => line.startsWith("Lists(")) ?? "";
  const decks = [...lists.matchAll(/\[([^[\]]*)\]/gu)].map(([, deck = ""]) =>
    [...deck.matchAll(/"([\w-]{1,60})"/gu)].map(([, id = ""]) => id).slice(0, 300),
  );
  return { mine: decks[seat] ?? [], theirs: decks[1 - seat] ?? [] };
}

function readGame(report: VeilleeReport, journal: string, find: FindCard): UploadedMatch | null {
  const { summary } = report;
  // A game left before its end has no result: it stays a report for the makers of the game.
  if (summary.finished !== true) return null;
  const result: MatchResult = summary.won === true ? "V" : summary.won === false ? "D" : "N";
  const series = isFields(summary.series) ? summary.series : {};
  const { mine, theirs } = readDecks(journal);
  const { all, cards, known } = numberCards(find);
  const { turns } = summary;
  const body: MatchBody = {
    hand: [],
    actions: [],
    deck: all(mine),
    side: [],
    cards,
    topic: "",
    note: text(summary.word, 5000),
  };
  return {
    id: report.id,
    kind: "game",
    event: eventOf(series.cube),
    playedAt: report.playedAt,
    result,
    onPlay: null,
    turns:
      typeof turns === "number" && Number.isInteger(turns) && turns >= 0 && turns <= 500
        ? turns
        : null,
    colors: colorsOf(mine, known),
    opponentColors: colorsOf(theirs, known),
    opponent: text(series.foe, 80),
    draftId: matchId(series.draft),
    body,
    replay: null,
  };
}

function readDraft(report: VeilleeReport, journal: string, find: FindCard): UploadedMatch | null {
  const note: unknown = JSON.parse(journal);
  const detail = isFields(note) && isFields(note.detail) ? note.detail : {};
  const { all, cards, known } = numberCards(find);
  const picked = Array.isArray(detail.picks) ? detail.picks.filter(isFields).slice(0, 60) : [];
  if (picked.length === 0) return null;
  let pack = 0;
  let pick = 0;
  let size = 0;
  const picks = picked.map((item) => {
    const offered = strings(item.pack, 30);
    // A booster only shrinks: a bigger one opens the next round.
    if (offered.length > size) [pack, pick] = [pack + 1, 0];
    size = offered.length;
    pick += 1;
    return [pack, pick, all(offered), all(strings([item.taken], 1))] as const;
  });
  const basics = Array.isArray(detail.basics) ? (detail.basics as unknown[]) : [];
  const deck = [
    ...strings(detail.deck, 100),
    ...COLORS.flatMap(([, mana], index) => {
      const count = Number(basics[index]);
      return Array.from({ length: count > 0 && count <= 40 ? count : 0 }, () => `basic-${mana}`);
    }),
  ];
  return {
    id: report.id,
    kind: "draft",
    event: eventOf(report.summary.cube),
    playedAt: report.playedAt,
    result: null,
    onPlay: null,
    turns: null,
    colors: colorsOf(deck, known),
    opponentColors: "",
    opponent: "",
    draftId: null,
    body: { picks, deck: all(deck), cards, topic: "", note: "" },
    replay: null,
  };
}

/** A report of Veillée as « Mes matchs » shows it, or null when it has nothing to show. */
export function toMatch(report: VeilleeReport, find: FindCard): UploadedMatch | null {
  if (report.kind === "crash") return null;
  const journal = gunzipSync(Buffer.from(report.body, "base64"), {
    maxOutputLength: MAX_JOURNAL_BYTES,
  }).toString("utf8");
  return (report.kind === "game" ? readGame : readDraft)(report, journal, find);
}

import { gunzipSync } from "node:zlib";

import { LumenError, type LumenCard, type MatchResult, type UploadedMatch } from "./types.ts";

export const MAX_MATCHES_PER_UPLOAD = 20;
const MAX_REPLAY_BASE64 = 400_000;
const MAX_REPLAY_BYTES = 8 * 1024 * 1024;

type Fields = Readonly<Record<string, unknown>>;

function refuse(): never {
  throw new LumenError("Partie illisible. Mettez Lumen à jour puis réessayez.");
}
function fields(value: unknown): Fields {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Fields)
    : refuse();
}
function text(value: unknown, max: number): string {
  if (value === undefined || value === null) return "";
  return typeof value === "string" ? value.slice(0, max) : refuse();
}
function integer(value: unknown, max = Number.MAX_SAFE_INTEGER): number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= max
    ? value
    : refuse();
}
function list<T>(value: unknown, max: number, read: (item: unknown) => T): T[] {
  return Array.isArray(value) && value.length <= max ? value.map((item) => read(item)) : refuse();
}
const cardIds = (value: unknown, max: number) => list(value, max, (id) => integer(id));

function colors(value: unknown): string {
  const read = text(value, 5);
  return /^W?U?B?R?G?$/u.test(read) ? read : refuse();
}
function matchId(value: unknown): string {
  return typeof value === "string" && /^[0-9a-f]{32}$/u.test(value) ? value : refuse();
}
function card(value: unknown): LumenCard {
  const [en, fr, land] = Array.isArray(value) ? (value as unknown[]) : refuse();
  return [text(en, 200), text(fr, 200), land === 1 ? 1 : 0];
}

/** Turns of a stored replay. Throws on a corrupted or oversized one. */
export function readReplay(encoded: string): unknown[] {
  const json = gunzipSync(Buffer.from(encoded, "base64"), { maxOutputLength: MAX_REPLAY_BYTES });
  const turns = JSON.parse(json.toString("utf8")) as unknown;
  return Array.isArray(turns) ? turns : refuse();
}

function replay(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string" || value.length > MAX_REPLAY_BASE64) return refuse();
  try {
    readReplay(value);
  } catch {
    return refuse();
  }
  return value;
}

function readMatch(value: unknown): UploadedMatch {
  const input = fields(value);
  const body = fields(input.body);
  const kind = input.kind === "game" || input.kind === "draft" ? input.kind : refuse();
  const playedAt = new Date(typeof input.playedAt === "string" ? input.playedAt : "");
  if (Number.isNaN(playedAt.getTime())) refuse();
  const result = input.result ?? null;
  if (kind === "game" ? !["V", "D", "N"].includes(result as string) : result !== null) refuse();
  const cards = Object.entries(fields(body.cards));
  if (cards.length > 1500) refuse();
  return {
    id: matchId(input.id),
    kind,
    event: text(input.event, 120),
    playedAt: playedAt.toISOString(),
    result: result as MatchResult | null,
    onPlay: typeof input.onPlay === "boolean" ? input.onPlay : null,
    turns: input.turns === undefined || input.turns === null ? null : integer(input.turns, 500),
    colors: colors(input.colors),
    opponentColors: colors(input.opponentColors),
    opponent: text(input.opponent, 80),
    draftId: input.draftId === undefined || input.draftId === null ? null : matchId(input.draftId),
    body: {
      cards: Object.fromEntries(
        cards.map(([id, item]) => [String(integer(Number(id))), card(item)] as const),
      ),
      ...(kind === "game"
        ? {
            hand: cardIds(body.hand, 20),
            actions: list(body.actions, 1000, (item) => {
              const [turn, action, id] = Array.isArray(item) ? (item as unknown[]) : refuse();
              return [integer(turn, 500), text(action, 20), integer(id)] as const;
            }),
            deck: cardIds(body.deck, 300),
            side: cardIds(body.side, 300),
          }
        : {
            picks: list(body.picks, 60, (item) => {
              const [pack, pick, offered, chosen] = Array.isArray(item)
                ? (item as unknown[])
                : refuse();
              return [
                integer(pack, 10),
                integer(pick, 30),
                cardIds(offered, 30),
                cardIds(chosen, 5),
              ] as const;
            }),
          }),
      topic: text(body.topic, 40),
      note: text(body.note, 5000),
    },
    replay: replay(input.replay),
  };
}

/** Validates what a Lumen device sends. Nothing is kept unless every match is readable. */
export function readUpload(value: unknown): UploadedMatch[] {
  const matches = list(value, MAX_MATCHES_PER_UPLOAD, readMatch);
  if (new Set(matches.map(({ id }) => id)).size !== matches.length) refuse();
  return matches;
}

import { gunzipSync } from "node:zlib";

import { LumenError } from "../lumen/types.ts";

export type ReportKind = "game" | "draft" | "crash";

export interface ReportImage {
  readonly rank: number;
  /** JPEG, base64. */
  readonly body: string;
}

/** What the Veillée client sends after a game, a draft or a crash. */
export interface VeilleeReport {
  readonly id: string;
  readonly kind: ReportKind;
  /** Version of the client: tells whether a defect was seen before or after its fix. */
  readonly build: string;
  /** ISO date. */
  readonly playedAt: string;
  /** Readable without opening the journal. */
  readonly summary: Readonly<Record<string, unknown>>;
  /** Raw journal, gzip then base64. The analysis tool reads it; the server never does. */
  readonly body: string;
  readonly images: readonly ReportImage[];
}

const KINDS: readonly unknown[] = ["game", "draft", "crash"];
const MAX_BODY_BASE64 = 1_500_000;
const MAX_JOURNAL_BYTES = 16 * 1024 * 1024;
const MAX_IMAGE_BASE64 = 1_500_000;
const MAX_IMAGES = 6;
const MAX_SUMMARY = 8_000;
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/u;

function refuse(): never {
  throw new LumenError("Envoi illisible. Mettez Veillée à jour.");
}
function fields(value: unknown): Readonly<Record<string, unknown>> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Readonly<Record<string, unknown>>)
    : refuse();
}
function matching(value: unknown, pattern: RegExp): string {
  return typeof value === "string" && pattern.test(value) ? value : refuse();
}
function encoded(value: unknown, max: number): string {
  return typeof value === "string" && value.length <= max && BASE64.test(value) ? value : refuse();
}

function journal(value: unknown): string {
  const body = encoded(value, MAX_BODY_BASE64);
  try {
    gunzipSync(Buffer.from(body, "base64"), { maxOutputLength: MAX_JOURNAL_BYTES });
  } catch {
    return refuse();
  }
  return body;
}

function image(value: unknown): ReportImage {
  const { rank, body } = fields(value);
  if (typeof rank !== "number" || !Number.isInteger(rank) || rank < 1 || rank > 99) return refuse();
  const read = encoded(body, MAX_IMAGE_BASE64);
  const [first, second] = Buffer.from(read.slice(0, 4), "base64");
  return first === 0xff && second === 0xd8 ? { rank, body: read } : refuse();
}

/** Validates one report. Nothing is kept unless all of it is readable. */
export function readReport(value: unknown): VeilleeReport {
  const input = fields(value);
  const playedAt = new Date(typeof input.playedAt === "string" ? input.playedAt : "");
  if (Number.isNaN(playedAt.getTime()) || !KINDS.includes(input.kind)) refuse();
  const summary = fields(input.summary);
  if (JSON.stringify(summary).length > MAX_SUMMARY) refuse();
  const images = input.images ?? [];
  if (!Array.isArray(images) || images.length > MAX_IMAGES) refuse();
  const read = images.map(image);
  if (new Set(read.map(({ rank }) => rank)).size !== read.length) refuse();
  return {
    id: matching(input.id, /^[0-9a-f]{32}$/u),
    kind: input.kind as ReportKind,
    build: matching(input.build, /^[\w .+-]{1,60}$/u),
    playedAt: playedAt.toISOString(),
    summary,
    body: journal(input.body),
    images: read,
  };
}

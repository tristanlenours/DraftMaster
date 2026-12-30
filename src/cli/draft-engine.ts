// The shared draft engine as a local process for Lumen: one JSON request per line on stdin, one
// JSON answer per line on stdout. No network, no file written; the end of stdin stops it.
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline";

import type { CubeGuide } from "../mtgcoachdraft/arena.ts";
import { session, fingerprint } from "../../mtgcoachdraft/runtime.mjs";
const lines = createInterface({ input: process.stdin })[Symbol.asyncIterator]();
const { api, revision } = await session(lines);
const { answerDraftRequest, DraftEngineError } = api;

const GUIDES: Readonly<Record<string, URL>> = {
  arena_powered: new URL("../../data/arena-cubes/arena_powered/guide.json", import.meta.url),
};
const loaded = new Map<string, CubeGuide>();

function findGuide(key: string): CubeGuide | undefined {
  const known = loaded.get(key);
  if (known) return known;
  const file = Object.hasOwn(GUIDES, key) ? GUIDES[key] : undefined;
  if (!file) return undefined;
  const guide = JSON.parse(readFileSync(file, "utf8")) as CubeGuide;
  loaded.set(key, guide);
  return guide;
}

function answer(line: string): object {
  let id: unknown;
  try {
    const request = JSON.parse(line) as unknown;
    id = (request as { readonly id?: unknown } | null)?.id;
    const result = answerDraftRequest(request, findGuide);
    const { items, guide } = request as { items: unknown; guide?: string };
    return { ...result, revision, data: fingerprint([items, guide ? findGuide(guide) : null]) };
  } catch (error) {
    const known = error instanceof DraftEngineError || error instanceof SyntaxError;
    if (!known) console.error(error);
    return {
      v: 1,
      id: typeof id === "string" ? id : null,
      error: {
        code: error instanceof DraftEngineError ? error.code : known ? "INVALID_REQUEST" : "FAILED",
        message: error instanceof DraftEngineError ? error.message : "demande illisible",
      },
    };
  }
}

for await (const line of lines)
  if (line.trim() !== "") process.stdout.write(`${JSON.stringify(answer(line))}\n`);

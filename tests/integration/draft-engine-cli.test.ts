import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const SCRIPT = fileURLToPath(new URL("../../src/cli/draft-engine.ts", import.meta.url));

interface Answer {
  readonly id: string | null;
  readonly items?: readonly unknown[];
  readonly error?: { readonly code: string };
}

/** Runs the engine as Lumen does, with every write, child process and connection forbidden. */
function run(lines: readonly string[]): Promise<{ code: number | null; answers: Answer[] }> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [
      "--no-warnings",
      "--experimental-strip-types",
      "--permission",
      "--allow-fs-read=*",
      SCRIPT,
    ]);
    let output = "";
    child.stdout.setEncoding("utf8").on("data", (chunk: string) => (output += chunk));
    child.on("error", reject);
    child.on("close", (code) => {
      const answers = output.split("\n").filter(Boolean);
      resolve({ code, answers: answers.map((line) => JSON.parse(line) as Answer) });
    });
    child.stdin.end(lines.map((line) => `${line}\n`).join(""));
  });
}

const ask = (id: string, more: object = {}) =>
  JSON.stringify({ v: 1, id, calibration: "arena-powered@1", items: [], ...more });

describe("draft engine process", () => {
  it("answers line by line, survives bad lines and stops with its input", async () => {
    const card = {
      id: 1,
      name: "Sélesnya’s Test",
      note: 5,
      cmc: 1,
      manaCost: "{G}",
      colors: ["G"],
      land: false,
      produces: [],
    };
    const { code, answers } = await run([
      ask("a", {
        guide: "arena_powered",
        items: [{ pack: 1, pick: 1, offered: [card], pool: [] }],
      }),
      "pas du JSON",
      "",
      "null",
      ask("b", { guide: "constructor" }),
      ask("c", { v: 9 }),
      ask("d"),
    ]);
    expect(code).toBe(0);
    expect(answers.map(({ id, error }) => [id, error?.code])).toEqual([
      ["a", undefined],
      [null, "INVALID_REQUEST"],
      [null, "INVALID_REQUEST"],
      ["b", "UNKNOWN_GUIDE"],
      ["c", "UNSUPPORTED_VERSION"],
      ["d", undefined],
    ]);
    expect(answers[0]?.items).toHaveLength(1);
  });

  it("imports only what it needs to read lines and its guide", () => {
    const imports = readFileSync(SCRIPT, "utf8").match(/from "node:[^"]+"/gu);
    expect(imports).toEqual(['from "node:fs"', 'from "node:readline"']);
  });
});

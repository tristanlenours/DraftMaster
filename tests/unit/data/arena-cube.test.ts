import { execFileSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";

import { describe, expect, it } from "vitest";

describe("Arena cube reference", () => {
  it("only names cards of the cube, and its generated files are up to date", () => {
    const output = execFileSync(process.execPath, ["scripts/build-arena-cube.mjs", "--check"], {
      encoding: "utf8",
    });
    expect(output).toContain("540");
  });

  it("stays out of the folder of community cubes", () => {
    expect(existsSync("data/arena-cubes/arena_powered/guide.json")).toBe(true);
    expect(readdirSync("data/cubes").filter((name) => name.includes("powered"))).toEqual([]);
  });
});

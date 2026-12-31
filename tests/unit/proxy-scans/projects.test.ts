import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { projects } from "../../../src/proxy-scans/projects.ts";
import { InvalidChange } from "../../../src/cube-workshop/workshop.ts";

/** The store reads a PNG's signature, its header and its last chunk, never the pixels. */
function png(width: number, height: number): string {
  const bytes = Buffer.alloc(45);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(bytes);
  bytes.writeUInt32BE(13, 8);
  bytes.write("IHDR", 12, "ascii");
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  bytes.write("IEND", 37, "ascii");
  return bytes.toString("base64");
}

describe("saved proxy projects", () => {
  const none = new URLSearchParams();
  let root: string;
  let front: string;
  const item = (changes: object = {}) => ({
    id: "card-1",
    name: "Counterspell",
    quantity: 2,
    front,
    french: { name: "Contresort" },
    edition: "LEA",
    lang: "fr",
    ...changes,
  });
  const project = (changes: object = {}) => ({
    name: " Mes proxies ",
    cube: "titou_tribal",
    profile: { paper: "A4" },
    offsets: { "card-1": [3, -4] },
    items: [item()],
    ...changes,
  });

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "projects-"));
    front = ((await projects(root, none, { png: png(750, 1050) })) as { asset: string }).asset;
  });
  afterEach(() => rm(root, { recursive: true, force: true }));

  it("keeps a project and gives it back with its images", async () => {
    const { id } = (await projects(root, none, project())) as { id: string };
    expect(await projects(root, none)).toMatchObject({
      ok: true,
      list: [{ id, name: "Mes proxies", cube: "titou_tribal" }],
    });
    expect(await projects(root, new URLSearchParams({ id }))).toMatchObject({
      project: { id, offsets: { "card-1": [3, -4] }, items: [{ front, back: null, quantity: 2 }] },
    });
    const image = await projects(root, new URLSearchParams({ asset: front }));
    expect((image as Buffer).toString("base64")).toBe(png(750, 1050));
  });

  it.each([
    ["no card", () => project({ items: [] })],
    ["no name", () => project({ name: "  " })],
    ["an image never sent", () => project({ items: [item({ front: "0".repeat(64) })] })],
    ["the same card twice", () => project({ items: [item(), item()] })],
    ["a fractional quantity", () => project({ items: [item({ quantity: 1.5 })] })],
    ["a path as identifier", () => project({ items: [item({ id: "../card" })] })],
    ["an offset out of the page", () => project({ offsets: { "card-1": [0, 901] } })],
    ["an oversized image", () => ({ png: png(9000, 9000) })],
  ])("refuses %s and writes nothing", async (_, body) => {
    const before = await readdir(join(root, "projects"));
    await expect(projects(root, none, body())).rejects.toThrow(InvalidChange);
    expect(await readdir(join(root, "projects"))).toEqual(before);
  });

  it.each([{ asset: "../../secret" }, { id: "../../secret" }])(
    "refuses to read outside its folder: %o",
    async (query) => {
      await expect(projects(root, new URLSearchParams(query))).rejects.toThrow(InvalidChange);
    },
  );
});

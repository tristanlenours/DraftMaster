// The source is read-only. Refuse an incomplete migration if new kinds of data appear.
import { readFile, readdir, lstat } from "node:fs/promises";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { revisionName } from "./workshop-cloud.ts";
interface Entry {
  folder: string;
  name: string;
  hash: string;
}
interface Reader {
  read(folder: string, name: string): Promise<{ body: string } | null>;
}
const digest = (text: string) => createHash("sha256").update(text).digest("hex");
export async function inspectSource(root: string) {
  const entries: (Entry & { body: string })[] = [];
  for (const item of await readdir(root, { recursive: true })) {
    const stat = await lstat(join(root, item));
    if (stat.isDirectory()) continue;
    const match = /^([a-z0-9_]+)\/(\d+)\.json$/.exec(item.replaceAll("\\", "/"));
    if (!stat.isFile() || !match) throw new Error("Unmapped workshop file: " + item);
    const [, cube, number] = match;
    const body = await readFile(join(root, item), "utf8");
    const { revision } = JSON.parse(body) as { revision: number };
    if (!cube || !Number.isSafeInteger(revision) || revision < 1 || String(revision) !== number)
      throw new Error("Invalid revision");
    entries.push({
      folder: "revisions/" + cube,
      name: revisionName(revision),
      hash: digest(body),
      body,
    });
  }
  if (!entries.length) throw new Error("No workshop revisions found");
  return entries.sort((a, b) => (a.folder + a.name).localeCompare(b.folder + b.name));
}
export async function verifyWorkshop(cloud: Reader, source?: string) {
  const marker = await cloud.read("migration", "volume-v1");
  if (!marker) throw new Error("Missing volume migration");
  const { entries } = JSON.parse(marker.body) as { entries?: Entry[] };
  if (!entries?.length) throw new Error("Empty volume migration");
  if (source) {
    const files = await inspectSource(source);
    if (
      JSON.stringify(files.map(({ folder, name, hash }) => ({ folder, name, hash }))) !==
      JSON.stringify(entries)
    )
      throw new Error("Volume changed since import");
  }
  for (const { folder, name, hash } of entries) {
    const row = await cloud.read(folder, name);
    if (!row || digest(row.body) !== hash)
      throw new Error("Workshop verification failed: " + folder + "/" + name);
  }
  return entries.length;
}

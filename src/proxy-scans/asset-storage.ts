import { randomUUID } from "node:crypto";
import { writeFile, rename, unlink } from "node:fs/promises";
import { join } from "node:path";
import { InvalidChange } from "../cube-workshop/workshop.ts";

export function pngDimensions(bytes: Buffer) {
  if (
    bytes.length < 45 ||
    bytes.toString("hex", 0, 8) !== "89504e470d0a1a0a" ||
    bytes.readUInt32BE(8) !== 13 ||
    bytes.toString("ascii", 12, 16) !== "IHDR" ||
    bytes.toString("ascii", bytes.length - 8, bytes.length - 4) !== "IEND"
  )
    throw new InvalidChange("PNG incomplet.");
  const width = bytes.readUInt32BE(16),
    height = bytes.readUInt32BE(20);
  if (!width || !height) throw new InvalidChange("Dimensions PNG invalides.");
  return { width, height };
}
export async function publishFile(dir: string, name: string, content: Buffer | string) {
  const tmp = join(dir, randomUUID() + ".tmp");
  try {
    await writeFile(tmp, content, { flag: "wx", flush: true });
    await rename(tmp, join(dir, name));
  } finally {
    await unlink(tmp).catch(() => undefined);
  }
}

import type { WorkshopCloud } from "../storage/workshop-cloud.ts";
import { randomUUID } from "node:crypto";
import { readFile, mkdir, readdir, stat, writeFile, rename, unlink } from "node:fs/promises";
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

export function proxyFiles(root: string, folder: string, cloud?: WorkshopCloud) {
  const dir = join(root, folder);
  return {
    async names() {
      if (cloud) return cloud.names(folder);
      try {
        return await readdir(dir);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
        throw error;
      }
    },
    async text(name: string) {
      if (!cloud) return readFile(join(dir, name), "utf8");
      const row = await cloud.read(folder, name);
      if (!row) throw new Error("Missing proxy document");
      return row.body;
    },
    image: (name: string) => (cloud ? cloud.image(folder + "/" + name) : readFile(join(dir, name))),
    exists: (name: string) =>
      cloud
        ? cloud.hasImage(folder + "/" + name)
        : stat(join(dir, name)).then(
            () => true,
            () => false,
          ),
    async publish(name: string, content: string | Buffer) {
      if (cloud) return cloud.publish(folder, name, content);
      await mkdir(dir, { recursive: true });
      await publishFile(dir, name, content);
    },
  };
}

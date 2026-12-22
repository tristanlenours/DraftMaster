import { createHash, randomUUID } from "node:crypto";
import { access, mkdir, rename, writeFile, unlink } from "node:fs/promises";
import { join, resolve } from "node:path";
import { createWorkshopStore } from "../src/cube-workshop/store.ts";
import { scanUrl } from "../src/web/workshop-print.js";
import { CUBE_CONFIGS } from "../src/web/cube-config.js";

const args = process.argv.slice(2);
const cube = args.includes("--cube") ? args[args.indexOf("--cube") + 1] : null;
if (cube !== null && !Object.hasOwn(CUBE_CONFIGS, cube)) throw Error("Cube inconnu.");
const store = createWorkshopStore(
  process.cwd(),
  resolve(process.env.CUBE_WORKSHOP_DIR || ".cube-workshop"),
);
const target = resolve("data/cards/images/proxy-cache");
const urls = new Set();
for (const key of cube ? [cube] : Object.keys(CUBE_CONFIGS)) {
  const list = await store.load(key);
  for (const card of list.cards) {
    if (!card.scryfallId) {
      console.warn("Édition manquante · " + card.name);
      process.exitCode = 1;
      continue;
    }
    for (const side of card.doubleFaced ? ["front", "back"] : ["front"]) {
      urls.add(scanUrl(card.scryfallId, "normal", side));
      urls.add(scanUrl(card.scryfallId, "png", side));
    }
  }
}
console.log(urls.size + " images Scryfall · " + target);
if (!args.includes("--dry-run")) {
  await mkdir(target, { recursive: true });
  let downloaded = 0,
    skipped = 0,
    failed = 0;
  for (const url of urls) {
    const hash = createHash("sha256").update(url).digest("hex").slice(0, 32);
    const file = join(target, hash + url.slice(-4));
    if (
      !args.includes("--refresh") &&
      (await access(file).then(
        () => true,
        () => false,
      ))
    ) {
      skipped++;
      continue;
    }
    const temp = file + "." + randomUUID() + ".tmp";
    try {
      const res = await fetch(url, {
        headers: {
          "User-Agent": "DraftMaster/1.0 (github.com/tristanlenours/DraftMaster)",
          Accept: "image/jpeg,image/png",
        },
        signal: AbortSignal.timeout(30000),
      });
      if (res.status === 429) throw Error("Limite Scryfall atteinte. Réessayez plus tard.");
      if (!res.ok) throw Error("HTTP " + res.status);
      const bytes = Buffer.from(await res.arrayBuffer());
      if (
        bytes.length < 1000 ||
        !(url.endsWith(".png")
          ? bytes.readUInt32BE(0) === 0x89504e47
          : bytes.readUInt16BE(0) === 0xffd8)
      )
        throw Error("Image invalide");
      await writeFile(temp, bytes, { flag: "wx" });
      await rename(temp, file);
      downloaded++;
    } catch (error) {
      await unlink(temp).catch(() => {});
      console.warn(url, error.message);
      failed++;
      process.exitCode = 1;
      if (error.message.startsWith("Limite") || failed >= 10) break;
    }
  }
  console.log({ downloaded, skipped, failed });
}

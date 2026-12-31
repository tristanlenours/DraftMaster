import type { WorkshopCloud } from "../storage/workshop-cloud.ts";
import { proxyFiles, pngDimensions } from "./asset-storage.ts";
import { createHash, randomUUID } from "node:crypto";
import { InvalidChange } from "../cube-workshop/workshop.ts";
const hash = /^[a-f0-9]{64}$/u;
function invalid(): never {
  throw new InvalidChange("Projet incomplet ou invalide.");
}
function object(v: unknown): Record<string, unknown> {
  if (!v || typeof v !== "object" || Array.isArray(v)) invalid();
  return v as Record<string, unknown>;
}
function label(v: unknown, max = 200): string {
  if (typeof v !== "string" || !v.trim() || v.length > max) invalid();
  return v.trim();
}
export async function projects(
  root: string,
  query: URLSearchParams,
  body?: unknown,
  cloud?: WorkshopCloud,
) {
  const store = proxyFiles(root, "projects", cloud);
  const asset = query.get("asset");
  if (asset !== null) {
    if (!hash.test(asset)) invalid();
    return store.image(asset + ".png");
  }
  if (body !== undefined) {
    const input = object(body);
    if (typeof input.png === "string") {
      const bytes = Buffer.from(input.png, "base64");
      const { width, height } = pngDimensions(bytes);
      if (width > 6500 || height > 9000) invalid();
      const id = createHash("sha256").update(bytes).digest("hex");
      await store.publish(id + ".png", bytes);
      return { ok: true, asset: id };
    }
    if (!Array.isArray(input.items) || !input.items.length || input.items.length > 1200) invalid();
    const name = label(input.name, 100),
      cube = label(input.cube, 80),
      profile = object(input.profile);
    const items = [],
      seen = new Set<string>();
    for (const raw of input.items as unknown[]) {
      const item = object(raw),
        id = label(item.id);
      if (
        !/^[a-z0-9-]+$/iu.test(id) ||
        seen.has(id) ||
        typeof item.quantity !== "number" ||
        !Number.isInteger(item.quantity) ||
        item.quantity < 1 ||
        item.quantity > 500
      )
        invalid();
      seen.add(id);
      const front = label(item.front),
        back = item.back ? label(item.back) : null;
      for (const key of [front, back])
        if (key && (!hash.test(key) || !(await store.exists(key + ".png")))) invalid();
      const text = object(item.french);
      if (Object.values(text).some((v) => typeof v !== "string" || v.length > 8000)) invalid();
      items.push({
        id,
        name: label(item.name),
        quantity: item.quantity,
        front,
        back,
        french: text,
        edition: label(item.edition),
        printId: typeof item.printId === "string" ? item.printId.slice(0, 110) : undefined,
        number: typeof item.number === "string" ? item.number.slice(0, 40) : "",
        lang: label(item.lang, 12),
      });
    }
    const id = randomUUID(),
      at = new Date().toISOString();
    const offsets = object(input.offsets);
    for (const value of Object.values(offsets)) {
      if (
        !Array.isArray(value) ||
        value.length !== 2 ||
        value.some((n) => typeof n !== "number" || Math.abs(n) > 900)
      )
        invalid();
    }
    await store.publish(
      id + ".json",
      JSON.stringify({ name, id, cube, at, profile, items, offsets }),
    );
    return { ok: true, id };
  }
  const id = query.get("id");
  if (id !== null) {
    if (!/^[a-f0-9-]{36}$/u.test(id)) invalid();
    return {
      ok: true,
      project: JSON.parse(await store.text(id + ".json")) as unknown,
    };
  }
  const list = [];
  for (const file of await store.names()) {
    if (!file.endsWith(".json")) continue;
    const { name, id, at, cube } = object(JSON.parse(await store.text(file)));
    list.push({ name, id, at, cube });
  }
  return { ok: true, list };
}

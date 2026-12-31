import type { WorkshopCloud } from "../storage/workshop-cloud.ts";
import { proxyFiles, pngDimensions } from "./asset-storage.ts";
import { createHash } from "node:crypto";
import { InvalidChange } from "../cube-workshop/workshop.ts";

export function communityCard(directory: string, oracleId: string, cloud?: WorkshopCloud) {
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iu.test(oracleId))
    throw new InvalidChange("Identité invalide.");
  const store = proxyFiles(directory, "library/" + oracleId, cloud);
  async function list() {
    const files = await store.names();
    return Promise.all(
      files
        .filter((f) => f.endsWith(".json"))
        .map(async (f) => JSON.parse(await store.text(f)) as unknown),
    );
  }
  async function image(id: string) {
    if (!/^[0-9a-f]{64}$/u.test(id)) throw new InvalidChange("Version inconnue.");
    return store.image(id + ".png");
  }
  async function save(input: Record<string, unknown>) {
    const { print, edition, key, png, translation } = input;
    if (
      typeof print !== "string" ||
      !print ||
      print.length > 180 ||
      typeof edition !== "string" ||
      edition.length > 100 ||
      typeof key !== "string" ||
      key.length > 24000
    )
      throw new InvalidChange("Édition ou rendu invalide.");
    const french = translation as Record<string, unknown> | null;
    if (
      french &&
      (["name", "typeLine", "rulesText", "flavorText"].some(
        (field) => typeof french[field] !== "string" || french[field].length > 6000,
      ) ||
        typeof french.name !== "string" ||
        !french.name.trim())
    )
      throw new InvalidChange("Texte invalide.");
    const text = french
      ? {
          name: french.name,
          typeLine: french.typeLine,
          rulesText: french.rulesText,
          flavorText: french.flavorText,
        }
      : null;
    const bytes = typeof png === "string" ? Buffer.from(png, "base64") : null;
    let width = 0,
      height = 0;
    if (bytes) {
      ({ width, height } = pngDimensions(bytes));
      if (
        width < 745 ||
        height < 1040 ||
        height > 6500 ||
        Math.abs(width / height - 63 / 88) > 0.04
      )
        throw new InvalidChange("Dimensions incompatibles avec une carte HD.");
    } else if (!text) throw new InvalidChange("Rendu vide.");
    const id = createHash("sha256")
      .update(JSON.stringify([oracleId, print, key, text]))
      .update(bytes ?? "")
      .digest("hex");
    const record = { id, print, edition, key, width, height, text, at: new Date().toISOString() };

    if (bytes) await store.publish(id + ".png", bytes);
    await store.publish(id + ".json", JSON.stringify(record));
    return record;
  }
  return { save, list, image };
}

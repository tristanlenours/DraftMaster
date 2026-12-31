import { createHash } from "node:crypto";
import { calculateSnapshotDigest } from "../cubes/canonical-snapshot.ts";
import { validateSnapshot, type CubeSnapshot } from "../cubes/validate-snapshot.ts";
import { InvalidChange, type WorkshopCard } from "./workshop.ts";

/** Freezes a list of exact printings kept by DraftMaster itself, not by CubeCobra. */
export function guildSnapshot(list: {
  readonly cubeKey: string;
  readonly cubeName: string;
  readonly revision: number;
  readonly at: string;
  readonly cards: readonly WorkshopCard[];
}): CubeSnapshot {
  const { cubeKey, at } = list;
  const rawSha256 = createHash("sha256")
    .update(JSON.stringify({ cubeKey, revision: list.revision, at, cards: list.cards }))
    .digest("hex");
  // Reserve a content-derived version, independent of the published revision counter.
  const version =
    at.slice(0, 10) + "." + String(1000000000000 + Number.parseInt(rawSha256.slice(0, 10), 16));
  const snapshotId = cubeKey + "@" + version;
  const cards = list.cards.map((c, sourceIndex) => {
    if (!c.scryfallId || !c.setCode || !c.collectorNumber)
      throw new InvalidChange("Choisissez l’édition de " + c.name + ".");
    return {
      sourceIndex,
      instanceId: snapshotId + "/mainboard/" + String(sourceIndex).padStart(3, "0"),
      printingId: c.scryfallId,
      oracleId: c.oracleId,
      name: c.name,
      setCode: c.setCode,
      collectorNumber: c.collectorNumber,
      lang: c.lang ?? "en",
      doubleFaced: c.doubleFaced ?? false,
    };
  });
  const snapshot: CubeSnapshot = {
    schemaVersion: 1,
    snapshotId,
    cubeKey,
    version,
    cards,
    source: {
      provider: "DraftMaster",
      cubeId: cubeKey,
      shortId: cubeKey,
      cubeName: list.cubeName,
      owner: "Guilde",
      board: "mainboard",
      url: "urn:draftmaster:workshop:" + cubeKey + ":" + rawSha256,
      cubeRevision: list.revision,
      cubeUpdatedAt: at,
      retrievedAt: at,
      importerVersion: "workshop@1",
      rawSha256,
      attribution:
        "DraftMaster · données CubeCobra et Scryfall · Magic: The Gathering © Wizards of the Coast",
    },
    integrity: {
      cardCount: cards.length,
      uniqueInstanceCount: cards.length,
      uniquePrintingCount: new Set(cards.map((c) => c.printingId)).size,
      uniqueOracleCount: new Set(cards.map((c) => c.oracleId)).size,
      canonicalSha256: "",
    },
  };
  const result = validateSnapshot({
    ...snapshot,
    integrity: { ...snapshot.integrity, canonicalSha256: calculateSnapshotDigest(snapshot) },
  });
  if (!result.ok) throw new InvalidChange("La liste physique du cube est invalide.");
  return result.value;
}

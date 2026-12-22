import { createHash } from "node:crypto";
import { calculateSnapshotDigest } from "../cubes/canonical-snapshot.ts";
import { computeBombThreshold, type CoachContext } from "../cubes/coach-context.ts";
import { validateSnapshot, type CubeSnapshot } from "../cubes/validate-snapshot.ts";
import { InvalidChange, type Workshop, type WorkshopCard } from "./workshop.ts";

export function trainingSnapshot(
  cubeKey: string,
  list: Workshop & { revision: number },
): CubeSnapshot {
  const at = list.history.at(-1)?.at;
  if (!at || list.cards.length < 360)
    throw new InvalidChange("Une révision de 360 cartes minimum est nécessaire.");
  const { cards, revision } = list;
  const cubeName = cubeKey + " · atelier v" + String(revision);
  return guildSnapshot({ cubeKey, cubeName, revision, at, cards });
}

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
  if (!result.ok) throw new InvalidChange("La liste physique ne permet pas de lancer un draft.");
  return result.value;
}
export function practiceContext(base: CoachContext, input: CubeSnapshot): CoachContext {
  if (input.source.provider !== "DraftMaster")
    throw new InvalidChange("Révision de l’atelier invalide.");
  return contextWithSnapshot(base, input);
}

/** The cube's coaching data applied to another list than the published one. */
export function contextWithSnapshot(base: CoachContext, input: CubeSnapshot): CoachContext {
  const result = validateSnapshot(input);
  if (!result.ok || input.cubeKey !== base.cubeKey)
    throw new InvalidChange("Révision du cube invalide.");
  const snapshot = result.value;
  for (const c of snapshot.cards) {
    const doc = base.catalog.getCardByOracleId(c.oracleId);
    if (!doc || !Number.isFinite(doc.cmc) || doc.cmc > 25)
      throw new InvalidChange("Carte absente du catalogue validé · " + c.name);
  }
  return {
    ...base,
    snapshot,
    snapshotId: snapshot.snapshotId,
    deckEvaluationOptions: {
      ...base.deckEvaluationOptions,
      bombThreshold: computeBombThreshold(snapshot, base.catalog),
    },
    provenance: {
      ...base.provenance,
      snapshotSha256: snapshot.integrity.canonicalSha256,
      snapshotSourceSha256: snapshot.source.rawSha256,
    },
  };
}

import { computeBombThreshold, type CoachContext } from "../cubes/coach-context.ts";
import { validateSnapshot, type CubeSnapshot } from "../cubes/validate-snapshot.ts";
import { InvalidChange } from "./workshop.ts";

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

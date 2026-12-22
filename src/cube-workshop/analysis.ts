import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { assignRelativeTiers, type CardWithScore } from "../cards/relative-tier-engine.ts";
import { publishedCubeDirectory } from "../cubes/cube-directory.ts";
import type { ArchetypeSynergyProfileDocument } from "../cubes/archetype-synergy-profile-types.ts";
import type { WorkshopCard } from "./workshop.ts";

interface Candidate {
  card: { oracleId: string };
  rankingScore?: number;
  archetypes?: string[];
  replacesCards?: { name: string }[];
}
async function document<T>(path: string): Promise<T> {
  return JSON.parse(await readFile(path, "utf8")) as T;
}

export async function loadWorkshopAnalysis(
  root: string,
  cube: string,
  dir = publishedCubeDirectory(root, cube),
) {
  const [profile, report, catalog, manifest] = await Promise.all([
    document<ArchetypeSynergyProfileDocument>(join(dir, "archetype-synergy-v1.json")),
    document<{ snapshotId: string; cubeKey: string; maybeboard: Candidate[] }>(
      join(dir, "cube-suggestions.json"),
    ),
    document<{ cards: Record<string, CardWithScore & { oracleId: string }> }>(
      join(root, "data", "cards", "master-cards.json"),
    ),
    document<{ activeSnapshotId: string }>(join(dir, "cube.json")),
  ]);
  if (
    profile.cubeKey !== cube ||
    report.cubeKey !== cube ||
    profile.cubeSnapshotId !== manifest.activeSnapshotId ||
    report.snapshotId !== manifest.activeSnapshotId
  )
    throw new Error("Sources incompatibles");
  const scores = new Map(
    Object.values(catalog.cards).map(({ oracleId, name, powerScore }) => [
      oracleId,
      { oracleId, name, score: powerScore?.score ?? 0 },
    ]),
  );
  return (cards: readonly WorkshopCard[]) => {
    const ids = new Set(cards.map((c) => c.oracleId));
    const known = [...ids].flatMap((id) => scores.get(id) ?? []);
    const tiers: Record<string, string> = Object.fromEntries(
      assignRelativeTiers(known).map(({ card, tier }) => [card.oracleId, tier]),
    );
    const names = new Map(cards.map((c) => [scores.get(c.oracleId)?.name ?? c.name, c.oracleId]));
    const critical = new Set<string>();
    const archetypes = profile.archetypes.map((arch) => {
      const members = arch.cards.filter((c) => ids.has(c.oracleId));
      const families = arch.requiredFamilies.map((f) => {
        const contributors = members.filter((c) => c.families.includes(f.id));
        if (contributors.length <= f.minimum)
          for (const card of contributors) critical.add(card.oracleId);
        return { name: f.name, count: contributors.length, minimum: f.minimum };
      });
      return {
        id: arch.id,
        name: arch.name,
        members: members.map((c) => c.oracleId),
        affinities: report.maybeboard
          .filter(
            (c) =>
              ids.has(c.card.oracleId) &&
              c.archetypes?.includes(arch.id) &&
              !members.some((m) => m.oracleId === c.card.oracleId),
          )
          .map((c) => c.card.oracleId),
        baseline: arch.cards.length,
        families,
      };
    });
    const weakened = new Set(
      archetypes.filter((a) => a.members.length < a.baseline).map((a) => a.id),
    );
    // Keep only compiled affinities and viable replacements. Protect scarce contributors.
    const recommendations = report.maybeboard
      .filter((c) => !ids.has(c.card.oracleId))
      .map((c) => {
        const targets = (c.replacesCards ?? [])
          .filter((t) => names.has(t.name) && !critical.has(names.get(t.name) ?? ""))
          .map((t) => t.name);
        const affected = (c.archetypes ?? []).filter((id) => weakened.has(id));
        return { id: c.card.oracleId, targets, affected, score: c.rankingScore ?? 0 };
      })
      .sort(
        (a, b) =>
          Number(!!b.targets.length) - Number(!!a.targets.length) ||
          b.affected.length - a.affected.length ||
          b.score - a.score,
      );
    return {
      snapshot: profile.cubeSnapshotId,
      model: profile.modelVersion,
      tiers,
      archetypes,
      recommendations,
      critical: [...critical],
      unknown: cards.filter((c) => !scores.has(c.oracleId)).map((c) => c.name),
      unique: ids.size,
    };
  };
}

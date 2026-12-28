/** Version of the pack evaluation algorithm. Settings are versioned apart, in each calibration. */
export const PACK_EVALUATION_VERSION = "pack-evaluation@1" as const;

/**
 * Settings of the one pack evaluation algorithm. A calibration holds numbers and named modes only:
 * a rule that needs its own code belongs to the engine, never to a cube.
 */
export interface PackCalibration {
  readonly id: string;
  /** How much of an off-color card's value is at stake. */
  readonly commitment:
    | { readonly kind: "pick-progress" }
    /** Grows from `open` to `settled` until the pool holds `settledAt` spells. */
    | {
        readonly kind: "pool-size";
        readonly open: number;
        readonly settled: number;
        readonly settledAt: number;
      };
  readonly colorFit:
    /** The two main colors count fully, a splash partly. */
    | { readonly kind: "main-colors" }
    /** Every color counts in proportion to its weight. */
    | {
        readonly kind: "graded";
        /** Share added by each missing color after the widest gap. */
        readonly furtherColorWeight: number;
        /** Share a land loses when it makes none of the deck's colors, even early. */
        readonly strayLandShare: number;
        /** Bonus of a land that makes both deck colors, once the pool is settled. */
        readonly dualLandBonus: number;
      };
  /** Below this score a card has no value left to lose. */
  readonly valueFloor: number;
  /** Factor applied to cards that fit perfectly, in the first pack then afterwards. */
  readonly onColorFactor: { readonly firstPack: number; readonly later: number };
  /** Highest color factor of an off-color one-drop; null for no special case. */
  readonly offColorOneDropCap: number | null;
  readonly curveWeight: number;
  /** Highest archetype bonus; null for none. */
  readonly planBonusCap: number | null;
}

/** Settings of the community cubes and of every draft played on the site. */
export const COMMUNITY_CUBES_CALIBRATION: PackCalibration = Object.freeze({
  id: "community-cubes@1",
  commitment: { kind: "pick-progress" },
  colorFit: { kind: "main-colors" },
  valueFloor: 0,
  onColorFactor: { firstPack: 0.92, later: 0.95 },
  offColorOneDropCap: 0.4,
  curveWeight: 1,
  planBonusCap: null,
} as const);

/**
 * Settings of Arena drafts, measured on 1 076 Powered Cube picks graded by Draftsmith
 * (specs/027-moteur-draft-commun/research.md). Those picks now guard against regressions:
 * do not tune these numbers on them again.
 */
export const ARENA_POWERED_CALIBRATION: PackCalibration = Object.freeze({
  id: "arena-powered@1",
  commitment: { kind: "pool-size", open: 0.33, settled: 0.5, settledAt: 12 },
  colorFit: {
    kind: "graded",
    furtherColorWeight: 0.3,
    strayLandShare: 0.35,
    // 0.5 out of 10 on Lumen's scale.
    dualLandBonus: 2.7,
  },
  // 1.8 out of 10 on Lumen's scale.
  valueFloor: 10.72,
  onColorFactor: { firstPack: 1, later: 1 },
  offColorOneDropCap: null,
  curveWeight: 0.25,
  // 0.3 out of 10 on Lumen's scale.
  planBonusCap: 1.62,
} as const);

const CALIBRATIONS: ReadonlyMap<string, PackCalibration> = new Map(
  [COMMUNITY_CUBES_CALIBRATION, ARENA_POWERED_CALIBRATION].map((entry) => [entry.id, entry]),
);

export function findPackCalibration(id: string): PackCalibration | undefined {
  return CALIBRATIONS.get(id);
}

import type { RawCubeRow } from "../cube-workshop/raw-card.ts";
import type { CubeArchetypeDefinition, MetaPacing } from "../cubes/cube-meta-types.ts";
import type { MtGColor } from "../domain/coaching/types.ts";

export const CUBE_SIZES = [360, 450, 540] as const;
export type CubeSize = (typeof CUBE_SIZES)[number];

export const POWER_LEVELS = ["pauper", "peasant", "synergy", "vintage"] as const;
export type PowerLevel = (typeof POWER_LEVELS)[number];

export interface CubeBrief {
  readonly idea: string;
  readonly size: CubeSize;
  readonly power: PowerLevel;
}

/** A card the guild already knows, in one exact printing allowed at the chosen power level. */
export interface LibraryCard {
  readonly oracleId: string;
  readonly name: string;
  readonly score: number;
  readonly cmc: number;
  readonly typeLine: string;
  readonly subtypes: readonly string[];
  readonly oracleText: string;
  readonly isLand: boolean;
  readonly isCreature: boolean;
  readonly isInteraction: boolean;
  /** Colors needed to play it. Empty for colorless cards. */
  readonly colors: readonly MtGColor[];
  /** Colors a land gives access to. Empty for spells and utility lands. */
  readonly fixes: readonly MtGColor[];
  readonly tags: ReadonlySet<string>;
  /** The CubeCobra row of the retained printing, kept as is. */
  readonly source: CubeCobraRow;
}

export type CubeCobraRow = RawCubeRow & {
  readonly details: Readonly<Record<string, unknown>>;
};

export type ArchetypeCategory = CubeArchetypeDefinition["category"];

export interface ArchetypeConcept {
  readonly colors: readonly [MtGColor, MtGColor];
  readonly name: string;
  readonly category: ArchetypeCategory;
  readonly themes: readonly string[];
  readonly tribe: string | null;
  readonly description: string;
  readonly gameplan: string;
}

export interface CubeConcept {
  readonly name: string;
  readonly description: string;
  readonly philosophy: string;
  readonly pacing: MetaPacing;
  readonly archetypes: readonly ArchetypeConcept[];
}

/** Cards retained for one archetype, by Oracle ID. */
export interface ArchetypeChoice {
  readonly keys: readonly string[];
  readonly supports: readonly string[];
}

export class CreationError extends Error {
  readonly status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

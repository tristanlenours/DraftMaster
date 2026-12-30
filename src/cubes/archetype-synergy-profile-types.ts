export interface DeckSynergyArchetypeProfile {
  readonly id: string;
  readonly name: string;
  readonly keyCards: readonly string[];
  readonly supportCards: readonly string[];
  readonly targetPoints?: number | undefined;
  readonly requiredFamilies?: readonly DeckSynergyFamilyProfile[] | undefined;
  readonly affinities?: readonly DeckSynergyCardAffinity[] | undefined;
}

export interface DeckSynergyCardAffinity {
  readonly oracleId: string;
  readonly name: string;
  readonly strength: "key" | "support";
  readonly roles: readonly string[];
  readonly families: readonly string[];
  readonly evidence: readonly {
    readonly source: string;
    readonly detail: string;
  }[];
  readonly confidence: "A" | "B" | "C" | "D";
}

export interface DeckSynergyFamilyProfile {
  readonly id: string;
  readonly name: string;
  readonly minimum: number;
  readonly cardIds: readonly string[];
}

export interface DeckSynergyProfile {
  readonly modelVersion?: string | undefined;
  readonly cubeKey?: string | undefined;
  readonly cubeSnapshotId?: string | undefined;
  readonly provenance?:
    | {
        readonly sourceRawSha256: string;
        readonly generatorVersion: string;
      }
    | undefined;
  readonly archetypes: readonly DeckSynergyArchetypeProfile[];
}

export type ArchetypeRole =
  | "payoff"
  | "enabler"
  | "body"
  | "bridge"
  | "fixer"
  | "combo_piece"
  | "outlet"
  | "target"
  | "mana"
  | "velocity"
  | "interaction"
  | "fodder"
  | "recursion";

export type ArchetypeEvidenceSource =
  "owner_tag" | "owner_description" | "oracle_rule" | "curated_inference";

export interface ArchetypeCardEvidence {
  readonly source: ArchetypeEvidenceSource;
  readonly detail: string;
}

export interface ArchetypeCardRoleDefinition {
  readonly oracleId: string;
  readonly name: string;
  readonly strength: "key" | "support";
  readonly roles: readonly ArchetypeRole[];
  readonly families: readonly string[];
  readonly evidence: readonly ArchetypeCardEvidence[];
  readonly confidence: "A" | "B" | "C" | "D";
}

export interface ArchetypeRequiredFamilyDefinition {
  readonly id: string;
  readonly name: string;
  readonly minimum: number;
}

export interface ArchetypeSynergyDefinition {
  readonly id: string;
  readonly name: string;
  readonly targetPoints: number;
  readonly requiredFamilies: readonly ArchetypeRequiredFamilyDefinition[];
  readonly cards: readonly ArchetypeCardRoleDefinition[];
}

export interface ArchetypeSynergyProfileDocument {
  readonly schemaVersion: 1;
  readonly modelVersion: "archetype-synergy@2";
  readonly cubeKey: string;
  readonly cubeSnapshotId: string;
  readonly provenance: {
    readonly sourceRawSha256: string;
    readonly generatorVersion: "build-archetype-synergy-profiles@2";
  };
  readonly archetypes: readonly ArchetypeSynergyDefinition[];
}

export interface LoadedArchetypeSynergyProfile {
  readonly document: ArchetypeSynergyProfileDocument;
  readonly evaluationProfile: DeckSynergyProfile;
}

export declare const CUBE_KEYS: {
  readonly NICO: "nico_candyshop";
  readonly HUGUES: "hugues_pauper";
  readonly TITOU: "titou_tribal";
  readonly CEDRIC: "cedric_cube";
  readonly PAPAYOU: "papayou_cube";
  readonly TITOU_PEASANT: "titou_arena_peasant_plus";
};

export type CubeKeyValue = (typeof CUBE_KEYS)[keyof typeof CUBE_KEYS];

export interface CubeConfigEntry {
  readonly key: CubeKeyValue;
  readonly name: string;
  readonly author: string;
  readonly metaPath: string;
  readonly publishedPrints?: boolean;
}

export declare const CUBE_CONFIGS: Record<CubeKeyValue, CubeConfigEntry>;

export interface CubeFormatPhase {
  readonly phaseNumber: number;
  readonly title: string;
  readonly description: string;
}

export interface CubeFormatDetail {
  readonly name: string;
  readonly inventedYear: number;
  readonly description: string;
  readonly phases: readonly CubeFormatPhase[];
}

export declare const CUBE_FORMAT_DETAILS: Partial<Record<CubeKeyValue, CubeFormatDetail>>;

export interface CubeStrategicPackage {
  readonly category: string;
  readonly name: string;
  readonly description: string;
  readonly cards: readonly string[];
}

export interface CubeSignatureComboKryptonites {
  readonly summary: string;
  readonly cards: readonly string[];
}

export interface CubeSignatureCombo {
  readonly name: string;
  readonly category: string;
  readonly difficulty?: string;
  readonly howItWorks: string;
  readonly cards: readonly string[];
  readonly kryptonites: CubeSignatureComboKryptonites;
}

export interface CubeKryptoniteMatchup {
  readonly threat: string;
  readonly advantage: string;
  readonly explanation: string;
  readonly cards: readonly string[];
}

export interface CubeStrategicAdviceEntry {
  readonly title: string;
  readonly subtitle: string;
  readonly presentation: string;
  readonly keyFacts: readonly { readonly label: string; readonly value: string }[];
  readonly rulesOfDraft: readonly {
    readonly icon: string;
    readonly title: string;
    readonly description: string;
  }[];
  readonly keyPackages: readonly CubeStrategicPackage[];
  readonly signatureCombos: readonly CubeSignatureCombo[];
  readonly kryptonites: readonly CubeKryptoniteMatchup[];
}

export declare const CUBE_STRATEGIC_ADVICE: Record<CubeKeyValue, CubeStrategicAdviceEntry>;

export interface KnowledgePartner {
  readonly cardName: string;
  readonly synergyType: string;
  readonly description: string;
}
export interface KnowledgeNote {
  readonly name: string;
  readonly summary?: string;
  readonly quadrants?: string;
  readonly synergies: readonly KnowledgePartner[];
  readonly kryptonites: readonly KnowledgePartner[];
}
export interface CubeAnalysis {
  readonly analysis: string;
  readonly pedagogy: {
    readonly howToPlay: string;
    readonly keySynergies: readonly KnowledgePartner[];
    readonly kryptonites?: readonly KnowledgePartner[];
    readonly matchups?: {
      readonly favorable: readonly string[];
      readonly unfavorable: readonly string[];
    };
  };
}
export interface CuratorNote {
  readonly verdict: string;
  readonly note: string;
}
export const MATCHUP_ARCHETYPES: Readonly<Record<string, Readonly<Record<string, string>>>>;
export const MAYBEBOARD_VERDICTS: readonly string[];
export function frontName(name: string): string;
export function isGenericText(text: string | undefined): boolean;
export function hasFullAnalysis(analysis: unknown): boolean;
export function parseKnowledge(text: string): KnowledgeNote[];
export function parseQuadrants(value: string): {
  opening: number;
  developing: number;
  parity: number;
  behind: number;
};
export function analysisForCube(
  note: KnowledgeNote | undefined,
  cubeKey: string,
  context: {
    readonly cubeNames: ReadonlySet<string>;
    readonly archetypeNames: ReadonlyMap<string, string>;
    readonly isLand: boolean;
  },
): CubeAnalysis & { readonly dropped: readonly string[] };
export function stalePartners(
  analysis: Partial<CubeAnalysis> | undefined,
  cubeNames: ReadonlySet<string>,
): string[];
export function withCuratorNotes<T extends { readonly card: { readonly name: string } }>(
  maybeboard: readonly T[],
  notesDocument: { readonly notes: Readonly<Record<string, CuratorNote>> } | undefined,
): (T & { readonly curatorNote?: CuratorNote })[];

export interface ProSource {
  readonly player: string;
  readonly title: string;
  readonly date: string;
  readonly video?: string;
  readonly url?: string;
}
export interface ProVoice {
  readonly source: string;
  readonly at?: number;
  readonly stance: "for" | "against" | "depends" | null;
  readonly cards: readonly string[];
  readonly say: string;
}
export const PRO_PLAYERS: Readonly<
  Record<string, { readonly name: string; readonly alias: string }>
>;
export const PRO_SOURCES: Readonly<Record<string, ProSource>>;
export const PRO_VOICES: readonly ProVoice[];
export function voicesFor(cardName: string): readonly ProVoice[];
export function voicesForPack(
  cardNames: readonly string[],
): readonly { readonly name: string; readonly voice: ProVoice }[];
export function principleFor(key: string): ProVoice;

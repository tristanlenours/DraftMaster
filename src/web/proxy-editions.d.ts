export interface Edition {
  readonly scryfallId: string;
  readonly [field: string]: unknown;
}
interface ExactCard {
  readonly name: string;
  readonly scryfallId: string;
  readonly workshopPrint: string;
  readonly oracleText?: string;
  readonly frenchText?: string;
  readonly typeLine?: string;
}
interface Entry {
  readonly classic?: Edition | null;
  readonly original?: Edition | null;
  readonly isFallback?: boolean;
  readonly french?: { readonly source?: string; readonly rulesText?: string };
}
export function createEditionBook(fetchImpl?: typeof fetch): {
  find(card: { readonly workshopPrint: string }, entry?: Entry): Edition | undefined;
  load(ids: readonly (string | undefined)[]): Promise<boolean>;
};
export function exactEntry(
  card: ExactCard,
  base: Entry,
  edition?: Edition,
): Entry & { readonly classic: Edition; readonly original: null };
export function canTranslateExact(
  card: Pick<ExactCard, "oracleText" | "frenchText" | "typeLine">,
  entry: Entry,
  edition?: Edition,
): boolean;

export interface StoredBasketItem {
  readonly quantity: number;
  readonly card?: object;
}
export interface BasketState {
  readonly cube: string | null;
  readonly projectMode?: boolean;
  readonly projectEntries: ReadonlyMap<string, unknown>;
  readonly defaultVariant: string;
  readonly perCardVariant: ReadonlyMap<string, string>;
  readonly cardModes: ReadonlyMap<string, string>;
  readonly offsets: Readonly<Record<string, readonly number[]>>;
  readonly basket: ReadonlyMap<string, StoredBasketItem>;
}
export interface RestoredBasket {
  readonly cube: string | null;
  readonly projectMode: boolean;
  readonly defaultVariant: "classic" | "original";
  readonly basket: readonly (readonly [string, StoredBasketItem])[];
  readonly cards: readonly object[];
  readonly variants: readonly (readonly [string, "classic" | "original"])[];
  readonly modes: readonly (readonly [string, "hybrid" | "force_fr" | "raw"])[];
  readonly entries: readonly (readonly [string, object])[];
  readonly offsets: Readonly<Record<string, readonly number[]>>;
}
export function serializeBasket(
  state: BasketState,
  library: ReadonlyMap<string, object>,
  catalogIds: ReadonlySet<string>,
): string;
export function restoreBasket(raw: string | null): RestoredBasket | null;
export function readBasket(): RestoredBasket | null;
export function writeBasket(
  state: BasketState,
  library: ReadonlyMap<string, object>,
  catalogIds: ReadonlySet<string>,
): boolean;

export interface PrintableDeckCard {
  readonly name: string;
  readonly oracleId?: string;
  readonly count?: number;
  readonly workshopPrint?: string;
}

export interface PrintableDeck {
  readonly cards?: readonly PrintableDeckCard[];
  readonly basicLands?: Readonly<Record<string, number>>;
}

export function decksToPrint(
  cube: {
    readonly payload: {
      readonly source: { readonly provider: string };
      readonly cards: readonly {
        readonly oracleId: string;
        readonly printingId: string;
        readonly setCode: string;
        readonly collectorNumber: string;
        readonly lang?: string;
        readonly doubleFaced?: boolean;
      }[];
    };
  } | null,
  decks: readonly PrintableDeck[],
): { cards: PrintableDeckCard[]; basicLands: Record<string, number> };

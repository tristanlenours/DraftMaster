export interface OpeningPickCard {
  readonly name: string;
  readonly isLand?: boolean;
  readonly presentInCubes?: readonly string[];
  readonly powerScore?: { readonly score?: number };
}

export interface PickVerdict<Card> {
  readonly picked: Card;
  readonly best: Card;
  readonly agrees: boolean;
}

export function dealOpeningPack<Card extends OpeningPickCard>(
  cards: readonly Card[],
  cubeKey: string,
  size?: number,
  random?: () => number,
): Card[];

export function judgePick<Card extends OpeningPickCard>(
  pack: readonly Card[],
  pickedIndex: number,
): PickVerdict<Card> | null;

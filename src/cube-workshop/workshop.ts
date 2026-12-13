export interface WorkshopCard {
  readonly oracleId: string;
  readonly name: string;
  readonly scryfallId?: string;
  readonly imageUrl?: string;
  readonly typeLine?: string;
  readonly oracleText?: string;
  readonly manaCost?: string;
}
export type Change =
  | { action: "suggest" | "withdraw"; card: WorkshopCard }
  | { action: "swap"; card: WorkshopCard; slot: number }
  | {
      action: "review";
      exchange: number;
      author: string;
      verdict: "keep" | "retry" | "cut";
      comment: string;
    }
  | { action: "undo" };
type Event = Change & {
  at: string;
  removed?: WorkshopCard;
  fromMaybes?: boolean;
  reverses?: number;
};
export interface Workshop {
  readonly cards: readonly WorkshopCard[];
  readonly maybes: readonly WorkshopCard[];
  readonly history: readonly Event[];
}
export class InvalidChange extends Error {}

export function changeList(current: Workshop, change: Change, at: string): Workshop {
  const cards = [...current.cards];
  let maybes = [...current.maybes];
  let event: Event = { ...change, at };
  if (change.action === "review") {
    const swap = current.history[change.exchange];
    if (
      !Number.isInteger(change.exchange) ||
      swap?.action !== "swap" ||
      current.history.some((item) => item.reverses === change.exchange) ||
      current.history
        .slice(change.exchange + 1)
        .some(
          (item, offset) =>
            item.action === "swap" &&
            item.slot === swap.slot &&
            !current.history.some((h) => h.reverses === change.exchange + 1 + offset),
        )
    )
      throw new InvalidChange("Échange inactif.");
    if (
      !change.author.trim() ||
      change.author.length > 60 ||
      change.comment.length > 600 ||
      !["keep", "retry", "cut"].includes(change.verdict)
    )
      throw new InvalidChange("Vérifiez le pseudo et l’avis.");
    event = { ...change, author: change.author.trim(), comment: change.comment.trim(), at };
  } else if (change.action === "undo") {
    const reversed = new Set(current.history.map((item) => item.reverses));
    const index = current.history.findLastIndex(
      (item, i) => item.action === "swap" && !reversed.has(i),
    );
    const last = current.history[index];
    if (
      last?.action !== "swap" ||
      !last.removed ||
      cards[last.slot]?.oracleId !== last.card.oracleId
    )
      throw new InvalidChange("Aucun échange à annuler.");
    cards[last.slot] = last.removed;
    maybes = maybes.filter((c) => c.oracleId !== last.removed?.oracleId);
    if (last.fromMaybes) maybes.unshift(last.card);
    event = { ...event, reverses: index };
  } else {
    const matches = (card: WorkshopCard) => card.oracleId === change.card.oracleId;
    const listed = maybes.some(matches);
    if (cards.some(matches)) throw new InvalidChange("Cette carte est déjà dans le cube.");
    if (change.action === "suggest") {
      if (listed) throw new InvalidChange("Carte déjà proposée.");
      maybes.unshift(change.card);
    } else {
      if (change.action === "withdraw" && !listed) throw new InvalidChange("Suggestion absente.");
      maybes = maybes.filter((card) => !matches(card));
      if (change.action === "swap") {
        const removed = cards[change.slot];
        if (!Number.isSafeInteger(change.slot) || !removed)
          throw new InvalidChange("Choisissez la carte à sortir.");
        cards[change.slot] = change.card;
        event = { ...event, removed, fromMaybes: listed };
      }
    }
  }
  return { cards, maybes, history: [...current.history, event] };
}

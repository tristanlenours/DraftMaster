export interface WorkshopCard {
  readonly oracleId: string;
  readonly name: string;
  readonly scryfallId?: string;
  readonly imageUrl?: string;
  readonly typeLine?: string;
  readonly oracleText?: string;
  readonly manaCost?: string;
  readonly cmc?: number;
  readonly colors?: readonly string[];
  readonly setCode?: string;
  readonly collectorNumber?: string;
  readonly lang?: string;
  readonly doubleFaced?: boolean;
  readonly metadata?: Readonly<Record<string, string>>;
}
type Edit =
  | { action: "add"; card: WorkshopCard }
  | { action: "edition"; card: WorkshopCard; slot: number }
  | { action: "remove"; slot: number }
  | { action: "suggest" | "withdraw" | "dismiss" | "maybe-edition"; card: WorkshopCard }
  | { action: "swap"; card: WorkshopCard; slot: number }
  | {
      action: "review";
      exchange: number;
      author: string;
      verdict: "keep" | "retry" | "cut";
      comment: string;
    }
  | { action: "undo" };
export type Change = Edit | { action: "import"; cards: readonly WorkshopCard[] };
type Event = (Edit | { action: "import"; count: number }) & {
  at: string;
  removed?: WorkshopCard;
  fromMaybes?: boolean;
  previousMaybe?: WorkshopCard;
  reverses?: number;
};
export interface Workshop {
  readonly cards: readonly WorkshopCard[];
  readonly maybes: readonly WorkshopCard[];
  readonly history: readonly Event[];
}
export class InvalidChange extends Error {}

export function dismissedSuggestions(list: Workshop): Set<string> {
  const dismissed = new Set<string>();
  for (const event of list.history) {
    if (event.action === "dismiss" || event.action === "withdraw")
      dismissed.add(event.card.oracleId);
    if (event.action === "suggest" || event.action === "maybe-edition")
      dismissed.delete(event.card.oracleId);
  }
  return dismissed;
}

export function changeList(current: Workshop, change: Change, at: string): Workshop {
  const cards = [...current.cards];
  let maybes = [...current.maybes];
  const boundary = current.history.findLastIndex(
    (e) => e.action === "import" || e.action === "remove",
  );
  if (change.action === "import") {
    if (
      !change.cards.length ||
      change.cards.length > 2000 ||
      change.cards.some((c) => !c.scryfallId)
    )
      throw new InvalidChange("La liste doit contenir de 1 à 2 000 impressions identifiées.");
    const ids = new Set(change.cards.map((c) => c.oracleId));
    return {
      cards: [...change.cards],
      maybes: maybes.filter((c) => !ids.has(c.oracleId)),
      history: [...current.history, { action: "import", count: change.cards.length, at }],
    };
  }
  let event: Event = { ...change, at };
  if (change.action === "add") {
    if (!change.card.scryfallId || cards.length >= 2000)
      throw new InvalidChange("Impression manquante ou limite de 2 000 cartes atteinte.");
    cards.push(change.card);
    maybes = maybes.filter((c) => c.oracleId !== change.card.oracleId);
  } else if (change.action === "edition" || change.action === "remove") {
    const removed = cards[change.slot];
    if (!removed || !Number.isSafeInteger(change.slot))
      throw new InvalidChange("Exemplaire introuvable.");
    if (change.action === "remove") cards.splice(change.slot, 1);
    else {
      if (!change.card.scryfallId || removed.oracleId !== change.card.oracleId)
        throw new InvalidChange("Édition incompatible.");
      cards[change.slot] = removed.metadata
        ? {
            ...change.card,
            metadata: {
              ...removed.metadata,
              "MTGO ID": "",
              Artist: "",
              Rarity: "",
              ...change.card.metadata,
            },
          }
        : change.card;
    }
    event = { ...event, removed };
  } else if (change.action === "review") {
    const swap = current.history[change.exchange];
    if (
      !Number.isInteger(change.exchange) ||
      change.exchange <= boundary ||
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
      (item, i) => i > boundary && item.action === "swap" && !reversed.has(i),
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
    // Older revisions only recorded whether the card came from the maybeboard.
    if (last.fromMaybes && !cards.some((card) => card.oracleId === last.card.oracleId))
      maybes.unshift(last.previousMaybe ?? last.card);
    event = { ...event, reverses: index };
  } else {
    const matches = (card: WorkshopCard) => card.oracleId === change.card.oracleId;
    const index = maybes.findIndex(matches);
    const listed = index >= 0;
    const previousMaybe = maybes[index];
    if (cards.some(matches)) throw new InvalidChange("Cette carte est déjà dans le cube.");
    if (
      (change.action === "maybe-edition" || change.action === "dismiss") &&
      dismissedSuggestions(current).has(change.card.oracleId)
    )
      throw new InvalidChange("Suggestion déjà retirée.");
    if (change.action === "maybe-edition") {
      if (!change.card.scryfallId) throw new InvalidChange("Édition manquante.");
      if (listed) maybes[index] = change.card;
      else maybes.unshift(change.card);
    } else if (change.action === "suggest") {
      if (listed) throw new InvalidChange("Carte déjà proposée.");
      maybes.unshift(change.card);
    } else {
      if (change.action === "withdraw" && !listed) throw new InvalidChange("Suggestion absente.");
      if (change.action === "dismiss" && listed)
        throw new InvalidChange("Suggestion déjà partagée.");
      maybes = maybes.filter((card) => !matches(card));
      if (change.action === "swap") {
        const removed = cards[change.slot];
        if (!Number.isSafeInteger(change.slot) || !removed)
          throw new InvalidChange("Choisissez la carte à sortir.");
        cards[change.slot] = change.card;
        event = {
          ...event,
          removed,
          fromMaybes: listed,
          ...(previousMaybe ? { previousMaybe } : {}),
        };
      }
    }
  }
  return { cards, maybes, history: [...current.history, event] };
}

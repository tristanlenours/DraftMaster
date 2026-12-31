import type { CardCatalog } from "../cards/card-catalog.ts";
import arenaCards from "../../data/arena-cubes/arena_powered/oracle-cards.json" with { type: "json" };
import type { FindCard, KnownCard } from "./matches.ts";

/** Cards of the Arena cube without a sheet in the catalogue: only their name is needed here. */
const others = new Map(Object.entries(arenaCards.cards));

/** Names the cards of the cubes played in Veillée. */
export function createCardFinder(catalog: CardCatalog): FindCard {
  return (oracleId): KnownCard | undefined => {
    const card = catalog.getCardByOracleId(oracleId);
    if (card)
      return {
        name: card.name,
        frenchName: card.frenchName ?? "",
        colors: card.colors.join(""),
        land: card.isLand,
      };
    const other = others.get(oracleId);
    return other && { ...other, frenchName: "" };
  };
}

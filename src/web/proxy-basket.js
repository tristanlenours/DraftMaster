/** Browser storage of the print basket: what to print, and with which image. */
const STORAGE_KEY = "draftmaster_proxy_basket_v1";

// Cards also carry analyses that would exhaust localStorage on a whole cube.
const CARD_FIELDS = [
  ..."oracleId name slug frenchName frenchText colors cmc typeLine types manaCost".split(" "),
  ..."oracleText power toughness loyalty isLand isToken imageUrl frenchImageUrl".split(" "),
  ..."scryfallId setCode collectorNumber lang rarity doubleFaced metadata".split(" "),
  ..."printKey workshopPrint proxyEntry".split(" "),
];
const slim = (card) =>
  Object.fromEntries(CARD_FIELDS.filter((key) => card[key] != null).map((key) => [key, card[key]]));

export function serializeBasket(state, library, catalogIds) {
  const ids = [...state.basket.keys()];
  const kept = (map) => [...map].filter(([id]) => state.basket.has(id));
  return JSON.stringify({
    version: 1,
    cube: state.cube,
    projectMode: Boolean(state.projectMode),
    defaultVariant: state.defaultVariant,
    basket: [...state.basket].map(([id, { quantity, card }]) => [
      id,
      card ? { quantity, card: slim(card) } : { quantity },
    ]),
    cards: ids
      .filter((id) => !state.basket.get(id).card && !catalogIds.has(id) && library.has(id))
      .map((id) => slim(library.get(id))),
    variants: kept(state.perCardVariant),
    modes: kept(state.cardModes),
    entries: state.projectMode ? kept(state.projectEntries) : [],
    offsets: state.offsets,
  });
}

/** Parses stored text; invalid rows are dropped, unreadable content gives null. */
export function restoreBasket(raw) {
  let saved;
  try {
    saved = JSON.parse(raw);
  } catch {
    return null;
  }
  if (saved?.version !== 1 || !Array.isArray(saved.basket)) return null;
  const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
  const pairs = (rows, valid) =>
    (Array.isArray(rows) ? rows : []).filter(
      (row) => Array.isArray(row) && typeof row[0] === "string" && valid(row[1]),
    );
  const oneOf = (values) => (value) => values.includes(value);
  return {
    cube: typeof saved.cube === "string" ? saved.cube : null,
    projectMode: saved.projectMode === true,
    defaultVariant: saved.defaultVariant === "original" ? "original" : "classic",
    basket: pairs(
      saved.basket,
      (item) =>
        isObject(item) &&
        Number.isInteger(item.quantity) &&
        item.quantity >= 1 &&
        item.quantity <= 500 &&
        (item.card === undefined || (isObject(item.card) && Boolean(item.card.name))),
    ),
    cards: (Array.isArray(saved.cards) ? saved.cards : []).filter((c) => c?.oracleId && c.name),
    variants: pairs(saved.variants, oneOf(["classic", "original"])),
    modes: pairs(saved.modes, oneOf(["hybrid", "force_fr", "raw"])),
    entries: pairs(saved.entries, (entry) => isObject(entry) && isObject(entry.classic)),
    offsets: Object.fromEntries(
      Object.entries(isObject(saved.offsets) ? saved.offsets : {}).filter(
        ([, value]) => Array.isArray(value) && value.length === 2 && value.every(Number.isFinite),
      ),
    ),
  };
}

export function readBasket() {
  try {
    return restoreBasket(localStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

/** Returns false when the browser refuses to store the basket. */
export function writeBasket(state, library, catalogIds) {
  try {
    localStorage.setItem(STORAGE_KEY, serializeBasket(state, library, catalogIds));
    return true;
  } catch {
    return false;
  }
}

import { inWorkshop, workshop } from "./cube-workshop.js";
import { state } from "./app-state.js";

const key = "draftmaster_personal_maybeboard_v1";
const extra = new Map();
let personal = {};
try {
  const saved = JSON.parse(localStorage.getItem(key) || "{}");
  for (const [cube, cards] of Object.entries(saved)) {
    if (Array.isArray(cards)) personal[cube] = cards.filter((c) => c?.oracleId && c.name);
  }
} catch {
  /* Private browsing can disable storage. */
}

export function rememberCard(card) {
  extra.set(card.oracleId, card);
}

export function libraryCards() {
  const all = new Map(extra);
  for (const card of Object.values(personal).flat()) all.set(card.oracleId, card);
  for (const cube of Object.keys(state.cubesSuggestions)) {
    const list = workshop(cube);
    if (list)
      for (const card of [...list.cards, ...list.maybes])
        if (!all.has(card.oracleId)) all.set(card.oracleId, { ...card, slug: card.oracleId });
  }
  for (const card of state.cards) all.set(card.oracleId, card);
  return all;
}

export function myCards(cube) {
  return personal[cube] || [];
}

export function savePersonalPrinting(cube, card, variant) {
  const current = myCards(cube);
  const existing = current.find((item) => item.oracleId === card.oracleId);
  if (
    !existing &&
    (inWorkshop(card, cube) || maybeCards(cube).some((item) => item.oracleId === card.oracleId))
  )
    throw Error("Cette carte est déjà dans le cube ou la maybeboard.");
  const {
    oracleId,
    name,
    slug,
    frenchName,
    colors,
    cmc,
    typeLine,
    manaCost,
    oracleText,
    power,
    toughness,
    loyalty,
  } = card;
  const saved = {
    ...existing,
    oracleId,
    name,
    slug,
    frenchName,
    colors,
    cmc,
    typeLine,
    manaCost,
    oracleText,
    power,
    toughness,
    loyalty,
    ...variant,
  };
  const rest = current.filter((item) => item.oracleId !== oracleId);
  const next = { ...personal, [cube]: variant ? [saved, ...rest] : rest };
  localStorage.setItem(key, JSON.stringify(next));
  personal = next;
}

export function maybeCards(cube, resolveSuggestion) {
  const all = libraryCards();
  const list = workshop(cube);
  const releases = new Map(list?.suggested?.map((ref) => [ref.oracleId, ref]));
  const suggestions = (state.cubesSuggestions[cube]?.maybeboard || []).map((item) => item.card);
  const rank = new Map(list?.analysis?.recommendations.map((item, i) => [item.id, i]));
  if (list?.revision)
    suggestions.sort(
      (a, b) => (rank.get(a.oracleId) ?? Infinity) - (rank.get(b.oracleId) ?? Infinity),
    );
  const merged = new Map();
  // An explicitly chosen print takes precedence over the generic catalog profile.
  function include(ref, origin) {
    if (merged.has(ref.oracleId) || inWorkshop(ref, cube)) return;
    const catalog = all.get(ref.oracleId);
    const card =
      origin === "suggested"
        ? {
            ...(resolveSuggestion?.(ref, cube) || catalog || ref),
            ...releases.get(ref.oracleId),
            suggested: true,
          }
        : {
            ...catalog,
            ...ref,
            personal: origin === "personal",
            workshopPrint: origin === "shared" || ref.chosenPrinting ? ref.scryfallId : undefined,
          };
    merged.set(ref.oracleId, card);
  }
  for (const ref of list?.maybes || []) include(ref, "shared");
  for (const ref of myCards(cube)) include(ref, "personal");
  for (const ref of suggestions) include(ref, "suggested");
  return [...merged.values()];
}

export function togglePersonal(cube, card, entry) {
  const remove = myCards(cube).some((item) => item.oracleId === card.oracleId);
  if (
    !remove &&
    (inWorkshop(card, cube) || maybeCards(cube).some((c) => c.oracleId === card.oracleId))
  )
    return;
  const external = !state.cards.some((c) => c.oracleId === card.oracleId);
  savePersonalPrinting(
    cube,
    card,
    remove
      ? null
      : {
          ...(external && !entry.isFallback ? { proxyEntry: entry } : {}),
          scryfallId: card.scryfallId,
          setCode: card.setCode,
          collectorNumber: card.collectorNumber,
          lang: card.lang,
          doubleFaced: card.doubleFaced,
          rarity: card.metadata?.Rarity || card.rarity,
          imageUrl: card.imageUrl,
          frenchName: entry.french?.name || card.frenchName,
        },
  );
  rememberCard(card);
}

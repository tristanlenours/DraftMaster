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

export function maybeCards(cube) {
  const all = libraryCards();
  const suggestions = (state.cubesSuggestions[cube]?.maybeboard || []).map((item) => item.card);
  const rank = new Map(workshop(cube)?.analysis?.recommendations.map((item, i) => [item.id, i]));
  if (workshop(cube)?.revision)
    suggestions.sort(
      (a, b) => (rank.get(a.oracleId) ?? Infinity) - (rank.get(b.oracleId) ?? Infinity),
    );
  const merged = new Map();
  for (const ref of [...(workshop(cube)?.maybes || []), ...myCards(cube), ...suggestions]) {
    const card = all.get(ref.oracleId) || ref;
    if (!inWorkshop(card, cube)) merged.set(card.oracleId, card);
  }
  return [...merged.values()];
}

export function togglePersonal(cube, card, entry) {
  const current = myCards(cube);
  const remove = current.some((item) => item.oracleId === card.oracleId);
  if (
    !remove &&
    (inWorkshop(card, cube) || maybeCards(cube).some((c) => c.oracleId === card.oracleId))
  )
    return;
  const {
    oracleId,
    name,
    slug,
    scryfallId,
    imageUrl,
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
  const external = !state.cards.some((c) => c.oracleId === oracleId);
  const saved = {
    ...(external && !entry.isFallback ? { proxyEntry: entry } : {}),
    oracleId,
    name,
    slug,
    scryfallId,
    imageUrl,
    frenchName: entry.french?.name || frenchName,
    colors,
    cmc,
    typeLine,
    manaCost,
    oracleText,
    power,
    toughness,
    loyalty,
  };
  const next = {
    ...personal,
    [cube]: remove ? current.filter((c) => c.oracleId !== oracleId) : [saved, ...current],
  };
  localStorage.setItem(key, JSON.stringify(next));
  personal = next;
  rememberCard(card);
}

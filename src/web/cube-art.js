// Cover art: every cube is represented by the illustration of one of its own cards.
import { state } from "./app-state.js";
import { getCardArtUrl } from "./card-language.js";

const SIGNATURE_CARDS = {
  titou_tribal: "Goblin Guide",
  nico_candyshop: "Bolas's Citadel",
  hugues_pauper: "Counterspell",
  cedric_cube: "Sword of Fire and Ice",
  titou_arena_peasant_plus: "Deadly Dispute",
  papayou_cube: "Griselbrand",
};

/** Guild cubes have no signature card yet: the first key card of their archetypes stands in. */
export function cubeArt(cubeKey) {
  const keyCards = (state.cubesMeta[cubeKey]?.archetypes || []).flatMap(
    (archetype) => archetype.keyCards || [],
  );
  const card = [SIGNATURE_CARDS[cubeKey], ...keyCards]
    .filter(Boolean)
    .map((ref) => state.cards.find((item) => item.name === ref || item.oracleId === ref))
    .find((item) => item && getCardArtUrl(item));
  return card ? { url: getCardArtUrl(card), cardName: card.name } : null;
}

/** Fills every `[data-cube-art]` image placeholder found under `root`. */
export function paintCubeArt(root = document) {
  for (const image of root.querySelectorAll("img[data-cube-art]")) {
    const art = cubeArt(image.dataset.cubeArt);
    if (!art) {
      image.remove();
      continue;
    }
    image.onerror = () => image.remove();
    image.src = art.url;
    image.title = art.cardName;
  }
}

/** Each bot is introduced by the illustration of its first favourite card. */
export function paintBotArt() {
  const used = new Set();
  for (const bot of document.querySelectorAll(".bot-card:not(:has(.bot-art))")) {
    const url = [...bot.querySelectorAll(".sig-card-chip")]
      .map((chip) => chip.dataset.search || chip.textContent.trim())
      .map((name) => state.cards.find((card) => card.name === name))
      .map((card) => card && getCardArtUrl(card))
      .find(
        (candidate) => candidate && !candidate.startsWith("https://api.") && !used.has(candidate),
      );
    if (!url) continue;
    used.add(url);
    const image = new Image();
    image.className = "bot-art";
    image.alt = "";
    image.loading = "lazy";
    image.onerror = () => image.remove();
    image.src = url;
    bot.prepend(image);
  }
}

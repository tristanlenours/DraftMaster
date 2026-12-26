// Home page: the opening pick and the cube gallery.
import { escapeHtml, state } from "./app-state.js";
import { loadImageWithFallback } from "./card-image.js";
import { getCardDisplayName, getCardImageFallbackUrl, getCardImageUrl } from "./card-language.js";
import { openCardModal } from "./card-modal.js";
import { getCardTier } from "./card-ranking.js";
import { CUBE_CONFIGS } from "./cube-config.js";
import { paintBotArt, paintCubeArt } from "./cube-art.js";
import { dealOpeningPack, judgePick } from "./opening-pick.js";

const el = (id) => document.getElementById(id);
const nameOf = (card) => getCardDisplayName(card, state.cardLanguage);
const scoreOf = (card) => Math.round(card.powerScore.score * 10) / 10;

let pack = [];
let pickedIndex = null;
let cubeKey = "";

/** The card leans towards the pointer and its foil catches the light. */
function followPointer(button) {
  if (!matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)").matches) return;
  button.addEventListener("pointermove", (event) => {
    const box = button.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width;
    const y = (event.clientY - box.top) / box.height;
    button.style.setProperty("--tilt-x", `${((0.5 - y) * 14).toFixed(1)}deg`);
    button.style.setProperty("--tilt-y", `${((x - 0.5) * 16).toFixed(1)}deg`);
    button.style.setProperty("--light", `${(x * 100).toFixed(0)}% ${(y * 100).toFixed(0)}%`);
  });
  button.addEventListener("pointerleave", () => {
    button.style.removeProperty("--tilt-x");
    button.style.removeProperty("--tilt-y");
  });
}

function showVerdict() {
  const { picked, best, agrees } = judgePick(pack, pickedIndex);
  el("pick-lead").textContent = agrees
    ? `${nameOf(picked)}, ${scoreOf(picked)} sur 55 : c’est aussi le choix de notre classement. Touchez une carte pour lire sa fiche.`
    : `Vous prenez ${nameOf(picked)} (${scoreOf(picked)} sur 55). Notre classement préfère ${nameOf(best)}, notée ${scoreOf(best)}. Touchez une carte pour lire sa fiche.`;
  el("pick-cards").classList.add("is-revealed");
  [...el("pick-cards").children].forEach((item, index) => {
    const card = pack[index];
    item.classList.toggle("is-picked", index === pickedIndex);
    item.querySelector("button").setAttribute("aria-label", `Lire la fiche de ${nameOf(card)}`);
    const grade = item.querySelector(".pick-grade");
    const tier = getCardTier(card, cubeKey);
    grade.dataset.tier = tier;
    grade.innerHTML = `<b>${escapeHtml(tier)}</b> ${scoreOf(card)}`;
  });
}

function choose(index) {
  if (pickedIndex === null) {
    pickedIndex = index;
    showVerdict();
    return;
  }
  state.activeCubeKey = cubeKey;
  openCardModal(pack[index]);
}

function renderPack() {
  el("pick-cards").classList.remove("is-revealed");
  el("pick-cards").replaceChildren(
    ...pack.map((card, index) => {
      const item = document.createElement("li");
      item.style.setProperty("--seat", index - (pack.length - 1) / 2);
      item.style.setProperty("--order", index);
      item.innerHTML = `
        <button type="button" class="pick-card"><img alt="" width="488" height="680" /></button>
        <span class="pick-grade"></span>
      `;
      const button = item.querySelector("button");
      button.setAttribute("aria-label", `Prendre ${nameOf(card)}`);
      button.addEventListener("click", () => choose(index));
      followPointer(button);
      loadImageWithFallback(
        button.querySelector("img"),
        getCardImageUrl(card, state.cardLanguage),
        getCardImageFallbackUrl(card, state.cardLanguage),
      );
      return item;
    }),
  );
}

function openPack() {
  cubeKey = el("pick-cube").value;
  pack = dealOpeningPack(state.cards, cubeKey);
  pickedIndex = null;
  el("home-pick").hidden = pack.length === 0;
  if (pack.length === 0) return;
  el("pick-lead").textContent =
    "Cinq cartes au hasard. Prenez-en une, et comparez votre premier choix à notre classement.";
  renderPack();
}

/** Redraws names and scans after a change of card language, without dealing again. */
export function refreshOpeningPick() {
  if (pack.length === 0) return;
  renderPack();
  if (pickedIndex !== null) showVerdict();
}

export function initHomeView(navigateTo) {
  const published = Object.values(CUBE_CONFIGS).filter(
    (config) =>
      !config.guild && state.cards.some((card) => card.presentInCubes?.includes(config.key)),
  );
  el("pick-cube").replaceChildren(
    ...published.map((config) => new Option(config.name, config.key)),
  );
  if (published.length > 0) {
    el("pick-cube").value = published[Math.floor(Math.random() * published.length)].key;
  }
  el("pick-cube").addEventListener("change", openPack);
  el("pick-again").addEventListener("click", openPack);
  el("home-cta-pick").addEventListener("click", () => navigateTo("pick"));
  el("home-cta-quiz").addEventListener("click", () => navigateTo("quiz"));
  el("home-cta-draft").addEventListener("click", () => navigateTo("draft", cubeKey || null));
  openPack();
  paintCubeArt();
  paintBotArt();
}

// Guild cubes: made in the app with the AI, then used like any published cube.
import { MANA_SVGS, elements, state } from "./app-state.js";
import { attachHoverCardPreview, hideCardPopover } from "./card-explorer.js";
import { getCardDisplayName } from "./card-language.js";
import { formatPowerTier, openCardModal } from "./card-modal.js";
import { CUBE_CONFIGS } from "./cube-config.js";
import { selectCube } from "./cubes-view.js";

const OWNER_KEY = "draftmaster_guild_cube_owner";
const COLUMNS = [
  ["W", "Blanc"],
  ["U", "Bleu"],
  ["B", "Noir"],
  ["R", "Rouge"],
  ["G", "Vert"],
  ["MULTI", "Multicolores"],
  ["COLORLESS", "Incolores"],
  ["LAND", "Terrains"],
];
const CATEGORY_LABELS = {
  aggro: "Agression",
  midrange: "Milieu de partie",
  control: "Contrôle",
  ramp: "Accélération",
  combo: "Combo",
};

let cubes = [];
let canCreate = false;
let canRetire = false;
let proposal = null;
let busy = false;
let navigate = () => {};

const byId = (id) => document.getElementById(id);

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function button(className, text, onClick) {
  const element = node("button", className, text);
  element.type = "button";
  element.addEventListener("click", onClick);
  return element;
}

async function request(path, body) {
  let response;
  try {
    response = await fetch(`/api/guild-cubes${path}`, {
      cache: "no-store",
      ...(body
        ? {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }
        : {}),
    });
  } catch {
    throw new Error("Connexion perdue. Vérifiez le réseau, puis réessayez.");
  }
  const result = await response.json().catch(() => ({}));
  if (!result.ok) throw new Error(result.error || "Demande refusée. Réessayez.");
  return result;
}

/** Every page keeps its own cube selector: guild cubes follow the published ones in each. */
function syncSelectors() {
  for (const id of ["cube-select", "solo-cube", "multi-cube-select", "multi-salon-cube"]) {
    const select = byId(id);
    if (!select?.options.length) continue;
    const current = select.value;
    for (const option of select.querySelectorAll('option[value^="guilde_"]')) option.remove();
    for (const cube of cubes) select.add(new Option(cube.name, cube.cubeKey));
    if ([...select.options].some((option) => option.value === current)) select.value = current;
  }
  window.dispatchEvent(new Event("draftmaster-cubes-change"));
}

function install(list) {
  cubes = list;
  for (const [key, config] of Object.entries(CUBE_CONFIGS))
    if (config.guild && !cubes.some((cube) => cube.cubeKey === key)) delete CUBE_CONFIGS[key];
  for (const { cubeKey, name, owner } of cubes)
    CUBE_CONFIGS[cubeKey] = {
      key: cubeKey,
      name,
      author: owner,
      metaPath: `/data/cubes/${cubeKey}/cube-meta.json`,
      guild: true,
    };
  syncSelectors();
}

/** Runs before the cube data loads, so guild cubes load with the published ones. */
export async function loadGuildCubes() {
  try {
    const result = await request("");
    canCreate = result.canCreate;
    canRetire = result.canRetire;
    install(result.cubes);
  } catch (error) {
    console.warn("Guild cubes unavailable:", error.message);
  }
}

async function loadCubeData(cubeKey) {
  const read = async (file) => {
    const response = await fetch(`/data/cubes/${cubeKey}/${file}`);
    return response.ok ? response.json() : undefined;
  };
  const [meta, suggestions] = await Promise.all([
    read("cube-meta.json"),
    read("cube-suggestions.json"),
  ]);
  if (meta) state.cubesMeta[cubeKey] = meta;
  if (suggestions) state.cubesSuggestions[cubeKey] = suggestions;
}

function isSelected(cubeKey) {
  return (state.detailCubeKey || state.activeCubeKey) === cubeKey;
}

function renderList() {
  const list = byId("guild-cubes-list");
  byId("guild-cube-new").hidden = !canCreate;
  byId("guild-cubes").hidden = !canCreate && cubes.length === 0;
  list.replaceChildren(
    ...cubes.map((cube) => {
      const card = button("guild-cube-card", undefined, () => {
        selectCube(cube.cubeKey);
        elements.cubeDetailPanel?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
      card.dataset.guildCubeKey = cube.cubeKey;
      card.setAttribute("aria-pressed", String(isSelected(cube.cubeKey)));
      card.append(
        node("strong", "", cube.name),
        node("span", "", `${cube.cardCount} cartes · ${formatPowerTier(cube.powerTier)}`),
        node("span", "", `Par ${cube.owner}`),
      );
      return card;
    }),
  );
  if (cubes.length === 0)
    list.append(node("p", "guild-cubes-empty", "Aucun cube créé pour le moment."));
}

/** What a guild cube offers next, under its detailed page. */
function renderActions(cubeKey) {
  const bar = byId("guild-cube-actions");
  const cube = cubes.find((item) => item.cubeKey === cubeKey);
  for (const card of document.querySelectorAll(".guild-cube-card"))
    card.setAttribute("aria-pressed", String(card.dataset.guildCubeKey === cubeKey));
  bar.hidden = !cube;
  if (!cube) return bar.replaceChildren();
  bar.replaceChildren(
    node(
      "p",
      "",
      `${cube.name} : archétypes écrits par l’IA, sans relecture. Les drafts solo de ce cube ne comptent pas pour les records.`,
    ),
    button("guild-btn", "Voir et modifier les cartes", () => navigate("cards", cubeKey)),
    button("guild-btn", "Drafter en solo", () => navigate("draft", cubeKey)),
    button("guild-btn", "Drafter à plusieurs", () => {
      navigate("multi", cubeKey);
      byId("multi-cube-select").value = cubeKey;
      byId("multi-cube-select").dataset.userSelected = "true";
      byId("multi-salon-cube").value = cubeKey;
    }),
    button("guild-btn", "Imprimer", () => {
      navigate("proxies", cubeKey);
      // The studio opens on the maybeboard, empty for a new cube: show the cube itself.
      const source = byId("proxy-source-select");
      source.value = cubeKey;
      source.dispatchEvent(new Event("change"));
    }),
  );
  if (canRetire)
    bar.append(button("guild-btn guild-btn-quiet", "Retirer ce cube", () => void retire(cube)));
}

async function retire(cube) {
  const question = `Retirer « ${cube.name} » pour toute la guilde ? Il quittera les listes. Les drafts déjà commencés continueront.`;
  if (busy || !window.confirm(question)) return;
  busy = true;
  try {
    await request("/retire", { cubeKey: cube.cubeKey });
    const fallback = Object.keys(CUBE_CONFIGS).find((key) => !CUBE_CONFIGS[key].guild);
    install(cubes.filter((item) => item.cubeKey !== cube.cubeKey));
    renderList();
    selectCube(fallback);
  } catch (error) {
    window.alert(error.message);
  } finally {
    busy = false;
  }
}

function say(message, isError = false) {
  const status = byId("guild-creator-status");
  status.textContent = message;
  status.classList.toggle("is-error", isError);
}

function setBusy(value) {
  busy = value;
  byId("guild-creator").setAttribute("aria-busy", String(value));
  for (const control of byId("guild-creator").querySelectorAll("button, input, select, textarea"))
    if (control.id !== "guild-creator-close") control.disabled = value;
}

function toggleCreator(open) {
  byId("guild-creator").hidden = !open;
  byId("guild-cube-new").setAttribute("aria-expanded", String(open));
  if (open) byId(proposal ? "guild-cube-name" : "guild-cube-idea").focus();
}

function known(ref) {
  return state.cards.find((card) => card.oracleId === ref.oracleId) ?? ref;
}

function cardChip(ref) {
  const card = known(ref);
  const chip = button("archetype-card-chip", undefined, () => {
    hideCardPopover();
    openCardModal(card);
  });
  chip.append(node("span", "chip-name", getCardDisplayName(card, state.cardLanguage)));
  attachHoverCardPreview(chip, card);
  return chip;
}

function manaPips(colors) {
  const row = node("span", "guild-pips");
  row.setAttribute("aria-hidden", "true");
  // Built-in icons only, never proposal text.
  row.innerHTML = colors.map((color) => MANA_SVGS[color] ?? "").join("");
  return row;
}

function columnOf(card) {
  if (card.isLand) return "LAND";
  if (card.colors.length === 0) return "COLORLESS";
  return card.colors.length > 1 ? "MULTI" : card.colors[0];
}

function renderArchetype(archetype, cards) {
  const item = node("article", "guild-archetype");
  const title = node("h4");
  title.append(manaPips(archetype.colors), archetype.name);
  const chips = node("div", "arch-chips-wrap");
  chips.append(...archetype.keys.flatMap((id) => (cards.has(id) ? [cardChip(cards.get(id))] : [])));
  item.append(
    title,
    node(
      "p",
      "guild-archetype-facts",
      `${CATEGORY_LABELS[archetype.category]} · ${archetype.cardCount} cartes au service du plan`,
    ),
    node("p", "", archetype.gameplan),
    chips,
  );
  return item;
}

function renderProposal() {
  const panel = byId("guild-proposal");
  panel.hidden = !proposal;
  byId("guild-cube-submit").textContent = proposal ? "Proposer autre chose" : "Proposer un cube";
  if (!proposal) return;
  byId("guild-cube-name").value = proposal.name;
  byId("guild-proposal-text").textContent = `${proposal.description} ${proposal.philosophy}`;
  const { figures, warnings, archetypes } = proposal;
  byId("guild-proposal-figures").replaceChildren(
    ...[
      [figures.cards, "cartes"],
      [`${figures.creaturePercentage} %`, "de créatures"],
      [`${figures.interactionPercentage} %`, "de réponses"],
      [figures.averageCmc, "mana en moyenne"],
      [figures.fixingLands, "terrains multicolores"],
    ].map(([value, label]) => {
      const figure = node("li");
      figure.append(node("strong", "", String(value)), ` ${label}`);
      return figure;
    }),
  );
  byId("guild-proposal-warnings").hidden = warnings.length === 0;
  byId("guild-proposal-warnings-list").replaceChildren(
    ...warnings.map((warning) => node("li", "", warning)),
  );
  const cards = new Map(proposal.cards.map((card) => [card.oracleId, card]));
  byId("guild-proposal-archetypes").replaceChildren(
    ...archetypes.map((archetype) => renderArchetype(archetype, cards)),
  );
  byId("guild-proposal-cards").replaceChildren(
    ...COLUMNS.flatMap(([key, label]) => {
      const own = proposal.cards.filter((card) => columnOf(card) === key);
      if (own.length === 0) return [];
      const group = node("section");
      const chips = node("div", "arch-chips-wrap");
      chips.append(...own.map(cardChip));
      group.append(node("h4", "", `${label} · ${own.length}`), chips);
      return [group];
    }),
  );
}

async function propose(event) {
  event.preventDefault();
  if (busy) return;
  const form = new FormData(byId("guild-cube-form"));
  setBusy(true);
  say("L’IA conçoit le cube et choisit les cartes. Comptez une dizaine de secondes…");
  try {
    const result = await request("/proposals", {
      idea: form.get("idea"),
      size: Number(form.get("size")),
      power: form.get("power"),
    });
    proposal = result.proposal;
    renderProposal();
    say("Proposition prête. Rien n’est encore enregistré.");
    byId("guild-proposal").scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (error) {
    say(error.message, true);
  } finally {
    setBusy(false);
  }
}

async function save(event) {
  event.preventDefault();
  if (busy || !proposal) return;
  const owner = byId("guild-cube-owner").value.trim();
  const { proposalId } = proposal;
  setBusy(true);
  say("Enregistrement…");
  try {
    const { cube } = await request("", {
      proposalId,
      name: byId("guild-cube-name").value,
      owner,
    });
    localStorage.setItem(OWNER_KEY, owner);
    install([...cubes, cube].sort((a, b) => a.name.localeCompare(b.name, "fr")));
    await loadCubeData(cube.cubeKey);
    proposal = null;
    renderProposal();
    byId("guild-cube-form").reset();
    say("");
    toggleCreator(false);
    renderList();
    selectCube(cube.cubeKey);
    byId("guild-cube-actions").scrollIntoView({ behavior: "smooth", block: "center" });
  } catch (error) {
    say(error.message, true);
  } finally {
    setBusy(false);
  }
}

export function initGuildCubes(navigateTo) {
  navigate = navigateTo;
  byId("guild-cube-owner").value = localStorage.getItem(OWNER_KEY) ?? "";
  byId("guild-cube-new").addEventListener("click", () =>
    toggleCreator(byId("guild-creator").hidden),
  );
  byId("guild-creator-close").addEventListener("click", () => toggleCreator(false));
  byId("guild-cube-form").addEventListener("submit", (event) => void propose(event));
  byId("guild-proposal-form").addEventListener("submit", (event) => void save(event));
  window.addEventListener("draftmaster-cube-selected", ({ detail }) => renderActions(detail));
  window.addEventListener("draftmaster:card-language-change", renderProposal);
  renderList();
}

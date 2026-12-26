import { state, elements, COLOR_COLUMNS, MANA_SVGS } from "./app-state.js";
import { getCardDisplayName } from "./card-language.js";
import { CUBE_CONFIGS } from "./cube-config.js";
import { workshop, workshopError, refreshWorkshop, install } from "./cube-workshop.js";
import { scanUrl, backupUrl } from "./workshop-print.js";
import { savePersonalPrinting } from "./proxy-library.js";
import { typeColumns } from "./type-columns.js";

const el = (id) => document.getElementById(id);
let compact = true,
  version = "",
  message = "",
  busy = false;
const selected = new Map();
const rarities = {
  common: "Commune",
  uncommon: "Peu commune",
  rare: "Rare",
  mythic: "Rare mythique",
  special: "Spéciale",
  unknown: "Autre ou non renseignée",
};
export function rarityOf(card) {
  const rarity = (card.metadata?.Rarity || card.rarity || "").trim().toLowerCase();
  return Object.hasOwn(rarities, rarity) ? rarity : "unknown";
}

function resetFilters() {
  state.selectedType = elements.typeSelect.value = "ALL";
  state.selectedColor = "ALL";
  state.selectedCosts.clear();
  state.selectedRarities.clear();
  state.maybeboardSectionFilter = "ALL";
  state.selectedTribe = "ALL";
  elements.cardSearchInput.value = state.searchQuery = "";
  state.onlyShared = state.onlyUpgrades = false;
  elements.upgradeFilterBtn.classList.remove("active");
  elements.sharedFilterBtn.classList.remove("active");
}

function button(label, fn) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = label;
  b.onclick = fn;
  return b;
}
function picture(card) {
  const img = new Image();
  img.loading = "lazy";
  img.decoding = "async";
  img.alt = card.name;
  img.onerror = () => {
    img.onerror = null;
    img.src = backupUrl(card.scryfallId);
  };
  img.src = scanUrl(card.scryfallId);
  return img;
}
function label(c) {
  return (
    [c.setCode?.toUpperCase(), c.collectorNumber && "#" + c.collectorNumber, c.lang?.toUpperCase()]
      .filter(Boolean)
      .join(" · ") || "Édition à choisir"
  );
}

async function json(url, options) {
  const response = await fetch(url, options);
  const data = await response.json();
  if (!data.ok) throw Error(data.error || "Opération impossible.");
  return data;
}

function editor(cube, list, redraw) {
  const maybe = state.cardsViewMode === "maybeboard";
  const url = "/api/proxy-scans/workshop?cube=" + encodeURIComponent(cube);
  const subtitle =
    CUBE_CONFIGS[cube].name +
    (maybe ? " · Maybeboard commune" : " · Cube") +
    " · v" +
    list.revision;
  const send = (change) =>
    json(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ base: list.base, revision: list.revision, ...change }),
    });
  async function save(change, notice, dialog, feedback) {
    if (busy) return;
    busy = true;
    feedback.textContent = "Enregistrement…";
    try {
      const result = await send(change);
      install(cube, result);
      dialog?.close();
      if (cube !== state.activeCubeKey) return;
      compact = true;
      message = notice;
      if (change.action === "import") resetFilters();
      redraw();
    } catch (error) {
      await refreshWorkshop(cube);
      dialog?.close();
      message = error.message;
      redraw();
    } finally {
      busy = false;
    }
  }
  const choose = (copy) => choosePrinting(copy, { cube, list, maybe, redraw, subtitle, save });
  el("cards-add").onclick = () => choose();
  if (!maybe) bindCubeCsv({ cube, list, subtitle, url, send, save });
  return { choose, editable: list.editable };
}

function choosePrinting(copy, { cube, list, maybe, redraw, subtitle, save }) {
  const destination = maybe ? "la maybeboard" : "le cube";
  const dialog = el("edition-dialog"),
    form = el("edition-form"),
    input = el("edition-name"),
    choices = el("edition-choices"),
    info = el("edition-message");
  el("edition-title").textContent = copy
    ? getCardDisplayName(copy, state.cardLanguage)
    : "Ajouter dans " + destination;
  const localOnly = el("edition-local");
  el("edition-private").hidden = !maybe || !!copy;
  localOnly.checked = maybe && (copy ? !!copy.personal : !list.editable);
  localOnly.disabled = !list.editable;
  localOnly.onchange = () => {
    el("edition-cube").textContent = localOnly.checked
      ? CUBE_CONFIGS[cube].name + " · Maybeboard personnelle"
      : subtitle;
  };
  localOnly.onchange();
  function saveLocal(card, variant) {
    try {
      savePersonalPrinting(cube, card, variant && { ...variant, chosenPrinting: true });
      selected.clear();
      dialog.close();
      message =
        card.name +
        (variant ? " · tirage enregistré dans ce navigateur" : " · retirée de ce navigateur");
      compact = true;
      redraw();
    } catch (error) {
      info.textContent = error.message;
    }
  }
  form.hidden = !!copy;
  input.value = copy?.name || elements.cardSearchInput.value.trim();
  const names = el("edition-names");
  const current = el("edition-current");
  current.replaceChildren();
  if (copy) {
    if (copy.workshopPrint) current.append(picture(copy));
    const actions = document.createElement("div");
    const detail = document.createElement("strong");
    detail.textContent = [
      copy.suggested ? "Suggestion IA" : "",
      label(copy),
      rarities[rarityOf(copy)],
    ]
      .filter(Boolean)
      .join(" · ");
    actions.append(detail);
    if (copy.workshopPrint)
      actions.append(
        button("Imprimer", () => {
          dialog.close();
          print([copy]);
        }),
      );
    const remove = button(maybe ? "Retirer de la maybeboard" : "Retirer du cube", () => {
      if (copy.personal) {
        if (confirm("Retirer " + copy.name + " de la maybeboard de ce navigateur ?"))
          saveLocal(copy);
        return;
      }
      const prompt = maybe
        ? "Retirer " + copy.name + " de la maybeboard commune ?"
        : "Retirer cet exemplaire de " +
          copy.name +
          " (" +
          label(copy) +
          ") du cube partagé ? Les échanges antérieurs ne pourront plus être annulés.";
      if (confirm(prompt))
        void save(
          maybe
            ? { action: copy.suggested ? "dismiss" : "withdraw", oracleId: copy.oracleId }
            : { action: "remove", slot: copy.slot },
          copy.name + (maybe ? " · retirée de la maybeboard" : " · exemplaire retiré"),
          dialog,
          info,
        );
    });
    remove.id = "edition-remove";
    actions.append(remove);
    current.append(actions);
  }
  let request = 0;
  function clear() {
    request++;
    names.replaceChildren();
    choices.replaceChildren();
    info.textContent = "";
  }
  clear();
  dialog.onclose = clear;
  input.oninput = () => {
    clear();
    const term = input.value.toLowerCase().trim();
    if (term.length < 2) return;
    const matches = state.cards.filter((card) =>
      [card.name, card.frenchName].some((name) => name?.toLowerCase().includes(term)),
    );
    const starts = (card) =>
      [card.name, card.frenchName].some((name) => name?.toLowerCase().startsWith(term));
    matches.sort((a, b) => Number(starts(b)) - Number(starts(a)) || a.name.localeCompare(b.name));
    for (const card of matches.slice(0, 10)) {
      names.append(
        button([card.name, card.frenchName].filter(Boolean).join(" · "), () => {
          input.value = card.name;
          void search();
        }),
      );
    }
  };
  async function search() {
    clear();
    const key = request;
    const term = input.value.trim().toLowerCase();
    info.textContent = "Recherche des éditions sur Scryfall…";
    try {
      const local = state.cards.find((c) =>
        [c.name, c.frenchName].some((n) => n?.toLowerCase() === term),
      );
      const found =
        copy ||
        local ||
        (await json("/api/proxy-scans/lookup?name=" + encodeURIComponent(term))).card;
      if (key !== request) return;
      const prints = await json(
        "/api/proxy-scans/prints?oracleId=" +
          encodeURIComponent(found.oracleId) +
          "&name=" +
          encodeURIComponent(found.name) +
          "&editions=1",
      );
      if (key !== request) return;
      const variants = prints.editions || prints.candidates || [];
      info.textContent =
        found.name +
        " · " +
        (variants.length
          ? copy
            ? "Changer le visuel"
            : "Choisir une édition pour ajouter dans " + destination
          : "Aucune impression disponible.");
      const borderless = variants.filter((variant) => variant.borderless);
      const others = variants.filter((variant) => !variant.borderless);
      const grouped = borderless.length > 0 && others.length > 0;
      for (const variant of [...borderless, ...others]) {
        if (grouped && (variant === borderless[0] || variant === others[0])) {
          const heading = document.createElement("h3");
          heading.textContent = variant.borderless
            ? "Sans bordure (" + borderless.length + ")"
            : "Autres visuels (" + others.length + ")";
          choices.append(heading);
        }
        const b = button(
          [label(variant), rarities[rarityOf(variant)]].filter(Boolean).join(" · "),
          () => {
            if (localOnly.checked) return saveLocal(found, variant);
            return save(
              {
                action: (maybe ? "maybe-" : "") + (copy ? "edition" : "add"),
                slot: maybe ? undefined : copy?.slot,
                oracleId: found.oracleId,
                scryfallId: variant.scryfallId,
              },
              found.name +
                " · " +
                label(variant) +
                (copy ? " · édition mise à jour" : " · ajoutée dans " + destination),
              dialog,
              info,
            );
          },
        );
        b.prepend(picture({ ...variant, name: found.name }));
        b.disabled = copy?.workshopPrint === variant.scryfallId;
        choices.append(b);
      }
    } catch (error) {
      if (key === request) info.textContent = error.message;
    }
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    void search();
  };
  dialog.showModal();
  dialog.scrollTop = 0;
  if (copy) void search();
  else {
    input.focus();
    input.oninput();
  }
}

function bindCubeCsv({ cube, list, subtitle, url, send, save }) {
  el("cards-export").onclick = async () => {
    try {
      const res = await fetch(url + "&format=csv", { cache: "no-store" });
      if (!res.ok) throw Error((await res.json()).error);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(await res.blob());
      a.download = res.headers.get("Content-Disposition")?.split('"')[1] || cube + ".csv";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch (e) {
      el("cards-status").textContent = e.message;
    }
  };
  el("cards-import").onclick = () => {
    const dialog = el("import-dialog"),
      file = el("cards-file"),
      confirm = el("import-confirm"),
      feedback = el("import-message");
    file.value = feedback.textContent = "";
    confirm.disabled = true;
    el("import-cube").textContent = subtitle;
    file.onchange = async () => {
      confirm.disabled = true;
      const source = file.files[0];
      if (!source) return;
      feedback.textContent = "Vérification des éditions…";
      try {
        if (source.size > 1900000) throw Error("Fichier trop volumineux (1,9 Mo maximum).");
        const csv = await source.text();
        const result = await send({ action: "preview", csv });
        if (source !== file.files[0]) return;
        feedback.textContent =
          list.cards.length +
          " → " +
          result.count +
          " exemplaires · " +
          result.skipped +
          " lignes hors liste ignorées.";
        confirm.disabled = false;
        confirm.onclick = () =>
          save(
            { action: "import", csv },
            "Import terminé · " + result.count + " exemplaires",
            dialog,
            feedback,
          );
      } catch (e) {
        if (source === file.files[0]) feedback.textContent = e.message;
      }
    };
    dialog.showModal();
  };
}

function print(cards) {
  window.dispatchEvent(new CustomEvent("draftmaster-print-card", { detail: { copies: cards } }));
}
function updateSelection() {
  const send = el("cards-print");
  el("cards-selection").hidden = !selected.size;
  el("cards-clear").onclick = () => {
    selected.clear();
    for (const input of document.querySelectorAll(".mana-copy input:checked"))
      input.checked = false;
    updateSelection();
  };
  send.textContent = "Imprimer la sélection (" + selected.size + ")";
  send.onclick = () => {
    const cards = [...selected.values()];
    selected.clear();
    updateSelection();
    print(cards);
  };
}
const types = {
  Creature: "Créatures",
  Planeswalker: "Planeswalkers",
  Instant: "Éphémères",
  Sorcery: "Rituels",
  Artifact: "Artefacts",
  Enchantment: "Enchantements",
  Battle: "Batailles",
};
const guilds = {
  UW: "Azorius",
  BU: "Dimir",
  BR: "Rakdos",
  GR: "Gruul",
  GW: "Selesnya",
  BW: "Orzhov",
  RU: "Izzet",
  BG: "Golgari",
  RW: "Boros",
  GU: "Simic",
};
const columns = [...COLOR_COLUMNS, { key: "LAND", label: "Terrains" }];
const terrainIcon =
  '<svg class="mana-svg" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#d2a679"/><path d="M3 17 10 5l4 7 2-3 5 8Z" fill="#4a3327"/></svg>';
const pencil =
  '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="m3 21 5-1 13-13-4-4L4 16zM14 6l4 4"/></svg>';

function groupBy(items, keyOf) {
  const groups = new Map();
  for (const item of items) {
    const key = keyOf(item);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  return groups;
}

export function colorKeyOf(card) {
  if (card.isLand) return "LAND";
  const colors = card.colors || [];
  if (colors.length > 1) return "MULTI";
  return columns.some(({ key }) => key === colors[0]) ? colors[0] : "COLORLESS";
}

function sectionOf(card, byGuild) {
  const guild = guilds[[...(card.colors || [])].sort().join("")];
  if (card.isLand) return guild || "Autres terrains";
  if (byGuild) return guild || "3 couleurs et +";
  const front = (card.typeLine || "").split(" // ")[0].split(" — ")[0].split(/\s+/u);
  return types[Object.keys(types).find((type) => front.includes(type))] || "Autres";
}

const sectionOrder = [
  ...Object.values(types),
  "Autres terrains",
  ...Object.values(guilds),
  "3 couleurs et +",
  "Autres",
];

/** Cards of one colour, by section, in reading order. */
function sectionsOf(cards, byGuild) {
  const sections = groupBy(cards, (card) => sectionOf(card, byGuild));
  return sectionOrder
    .filter((title) => sections.has(title))
    .map((title) => ({ title, cards: sections.get(title) }));
}

function groupedByTribe() {
  return (
    state.cardsViewMode === "maybeboard" &&
    state.maybeboardGroupBy === "tribe" &&
    (state.cubesSuggestions[state.activeCubeKey]?.maybeboard || []).some(
      (item) => item.section === "tribal",
    )
  );
}

/** The colour the list is narrowed to; the ranking and the tribal board always show them all. */
export function colorFilter() {
  return compact && !groupedByTribe() ? state.selectedColor : "ALL";
}

function copyRow(card, edit, createItem, { showPrinting, showCost }) {
  const row = document.createElement("div");
  row.className = "mana-copy";
  row.dataset.rarity = rarityOf(card);
  row.dataset.color = colorKeyOf(card);
  row.dataset.cost = card.isLand ? "land" : (card.cmc ?? "?");
  const name = getCardDisplayName(card, state.cardLanguage);
  const title = [name, label(card), rarities[row.dataset.rarity]].filter(Boolean).join(" · ");
  if (card.workshopPrint) {
    const check = document.createElement("input");
    check.type = "checkbox";
    check.checked = selected.has(card.slot);
    check.setAttribute("aria-label", "Sélectionner " + title);
    check.onchange = () => {
      if (check.checked) selected.set(card.slot, card);
      else selected.delete(card.slot);
      updateSelection();
    };
    row.append(check);
  }
  const item = createItem(card, "copy-name", true);
  item.title = title;
  const costLabel = card.isLand ? "Terrain" : "Valeur de mana " + row.dataset.cost;
  item.setAttribute(
    "aria-description",
    [label(card), rarities[row.dataset.rarity], costLabel].join(" · "),
  );
  const rarity = document.createElement("span");
  rarity.className = "copy-rarity";
  rarity.textContent = el("rarity-chips").querySelector(
    '[data-rarity="' + row.dataset.rarity + '"]',
  ).textContent;
  item.append(rarity);
  if (showPrinting || card.personal) {
    const caption = document.createElement("small");
    caption.textContent = (card.personal ? "Personnel · " : "") + label(card);
    const text = document.createElement("span");
    text.className = "copy-caption";
    text.append(item.querySelector(".card-item-name"), caption);
    item.prepend(text);
  }
  if (showCost && !card.isLand) {
    const cost = document.createElement("span");
    cost.className = "copy-cost";
    cost.textContent = row.dataset.cost;
    item.prepend(cost);
  }
  row.append(item);
  if (edit && (edit.editable || card.personal)) {
    const change = button("", () => edit.choose(card));
    change.className = "copy-edit";
    change.dataset.slot = card.slot;
    change.innerHTML = pencil;
    change.title = "Changer le visuel ou retirer · " + title;
    change.setAttribute("aria-label", change.title);
    row.append(change);
  }
  return row;
}

const TRIBAL_GROUPS = [
  { key: "Wolf", icon: "🐺", label: "Loups & Garous", accent: "#6ee7b7" },
  { key: "Vampire", icon: "🩸", label: "Vampires", accent: "#f472b6" },
  { key: "Goblin", icon: "🔥", label: "Gobelins", accent: "#fb923c" },
  { key: "Elf", icon: "🌿", label: "Elfes", accent: "#4ade80" },
  { key: "Angel", icon: "🪽", label: "Anges", accent: "#fde68a" },
  { key: "Cleric", icon: "⛪", label: "Clercs", accent: "#e2e8f0" },
  { key: "Dragon", icon: "🐉", label: "Dragons", accent: "#f87171" },
  { key: "Human", icon: "🛡️", label: "Humains", accent: "#fcd34d" },
  { key: "Wizard", icon: "🔮", label: "Sorciers", accent: "#60a5fa" },
  { key: "Universal", icon: "🎭", label: "Changelins & Liant", accent: "#c084fc" },
];
const TRIBE_META = new Map(TRIBAL_GROUPS.map((group) => [group.key, group]));
const SECONDARY_TRIBES = new Set(["Human", "Cleric"]);

function primaryTribeOf(card) {
  const tribes = card.suggestionTribes || [];
  if (state.selectedTribe !== "ALL" && tribes.includes(state.selectedTribe)) {
    return state.selectedTribe;
  }
  const specific = tribes.find((tribe) => !SECONDARY_TRIBES.has(tribe) && TRIBE_META.has(tribe));
  return specific || tribes.find((tribe) => TRIBE_META.has(tribe)) || "Universal";
}

function tribalCaptionOf(card, columnTribe) {
  const parts = [];
  if (typeof card.suggestionEdhrecSynergy === "number") {
    parts.push("EDHREC +" + Math.round(card.suggestionEdhrecSynergy * 100) + " %");
  }
  const otherTribes = (card.suggestionTribes || [])
    .filter((tribe) => tribe !== columnTribe && TRIBE_META.has(tribe))
    .map((tribe) => TRIBE_META.get(tribe).label);
  if (otherTribes.length > 0) {
    parts.push("Pont · " + otherTribes.join(", "));
  }
  return parts.join(" · ");
}

function colorPips(colors) {
  const wrap = document.createElement("span");
  wrap.className = "tribal-color-pips";
  const list = colors && colors.length > 0 ? colors : ["COLORLESS"];
  for (const c of list) {
    const pip = document.createElement("span");
    pip.className = "tribal-pip pip-" + c.toLowerCase();
    pip.title = c;
    wrap.append(pip);
  }
  return wrap;
}

function renderTribalBar(cube, maybe, redraw) {
  const bar = el("tribal-maybeboard-bar");
  if (!bar) return false;
  const allSuggestions = state.cubesSuggestions[cube]?.maybeboard || [];
  const tribalSuggestions = allSuggestions.filter((item) => item.section === "tribal");
  const hasTribal = maybe && tribalSuggestions.length > 0;
  bar.hidden = !hasTribal;
  if (!hasTribal) {
    bar.replaceChildren();
    return false;
  }

  const universalCount = allSuggestions.length - tribalSuggestions.length;
  const tribeCounts = new Map();
  for (const item of tribalSuggestions) {
    for (const tribe of item.tribes || []) {
      tribeCounts.set(tribe, (tribeCounts.get(tribe) || 0) + 1);
    }
  }

  const topRow = document.createElement("div");
  topRow.className = "tribal-bar-row";

  const sectionGroup = document.createElement("div");
  sectionGroup.className = "tribal-chip-group";
  sectionGroup.setAttribute("role", "group");
  sectionGroup.setAttribute("aria-label", "Filtrer par catégorie de suggestion");
  const sections = [
    { key: "ALL", label: "Toutes", count: allSuggestions.length },
    { key: "tribal", label: "Tribales", count: tribalSuggestions.length },
    { key: "universal", label: "Universelles", count: universalCount },
  ];
  for (const sec of sections) {
    const btn = button("", () => {
      state.maybeboardSectionFilter = sec.key;
      if (sec.key === "universal") state.selectedTribe = "ALL";
      redraw();
    });
    btn.className = "tribal-chip";
    btn.dataset.section = sec.key;
    const active = state.maybeboardSectionFilter === sec.key;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", String(active));
    btn.innerHTML = sec.label + "<span>" + sec.count + "</span>";
    sectionGroup.append(btn);
  }
  topRow.append(sectionGroup);

  if (compact) {
    const groupSwitch = document.createElement("div");
    groupSwitch.className = "cards-switch tribal-group-switch";
    groupSwitch.setAttribute("role", "group");
    groupSwitch.setAttribute("aria-label", "Groupement de la maybeboard");
    for (const mode of [
      { key: "tribe", label: "Par tribu" },
      { key: "color", label: "Par couleur" },
    ]) {
      const btn = button(mode.label, () => {
        state.maybeboardGroupBy = mode.key;
        redraw();
      });
      const active = state.maybeboardGroupBy === mode.key;
      btn.setAttribute("aria-pressed", String(active));
      groupSwitch.append(btn);
    }
    topRow.append(groupSwitch);
  }

  const tribeRow = document.createElement("div");
  tribeRow.className = "tribal-chip-group tribal-tribes-row";
  tribeRow.setAttribute("role", "group");
  tribeRow.setAttribute("aria-label", "Filtrer par tribu");
  const allTribesBtn = button("Toutes les tribus", () => {
    state.selectedTribe = "ALL";
    if (state.maybeboardSectionFilter === "universal") state.maybeboardSectionFilter = "ALL";
    redraw();
  });
  allTribesBtn.className = "tribal-chip";
  const allTribesActive = state.selectedTribe === "ALL" && state.maybeboardSectionFilter !== "universal";
  allTribesBtn.classList.toggle("active", allTribesActive);
  allTribesBtn.setAttribute("aria-pressed", String(allTribesActive));
  tribeRow.append(allTribesBtn);

  for (const group of TRIBAL_GROUPS) {
    const count = tribeCounts.get(group.key) || 0;
    if (!count) continue;
    const btn = button("", () => {
      state.selectedTribe = state.selectedTribe === group.key ? "ALL" : group.key;
      if (state.selectedTribe !== "ALL") state.maybeboardSectionFilter = "tribal";
      redraw();
    });
    btn.className = "tribal-chip";
    btn.dataset.tribe = group.key;
    btn.style.setProperty("--tribe-accent", group.accent);
    const active = state.selectedTribe === group.key;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", String(active));
    btn.innerHTML = group.icon + " " + group.label + "<span>" + count + "</span>";
    tribeRow.append(btn);
  }

  bar.replaceChildren(topRow, tribeRow);
  return true;
}

function renderTribalBoard(board, cards, edit, createItem) {
  const tribalCards = cards.filter((card) => card.suggestionSection === "tribal");
  const universalCards = cards.filter((card) => card.suggestionSection !== "tribal");

  const jumps = document.createElement("nav");
  jumps.setAttribute("aria-label", "Aller à une tribu");
  jumps.className = "color-jumps tribal-jumps";

  const nodes = [jumps];
  const sortName = new Intl.Collator(state.cardLanguage).compare;

  if (tribalCards.length > 0) {
    const section = document.createElement("section");
    section.className = "maybeboard-section maybeboard-section-tribal";
    section.setAttribute("aria-label", "Cartes tribales par tribu");

    const header = document.createElement("div");
    header.className = "maybeboard-section-header";
    header.innerHTML =
      "<h3>Cartes tribales <span>" +
      tribalCards.length +
      "</span></h3><p>Meilleures cartes classées par impact tribal, toutes couleurs confondues (splashes et ponts inter-tribus inclus).</p>";
    section.append(header);

    const byTribe = new Map();
    for (const card of tribalCards) {
      const tribeKey = primaryTribeOf(card);
      if (!byTribe.has(tribeKey)) byTribe.set(tribeKey, []);
      byTribe.get(tribeKey).push(card);
    }

    const grid = document.createElement("div");
    grid.className = "cube-columns tribal-columns";

    for (const group of TRIBAL_GROUPS) {
      const list = byTribe.get(group.key);
      if (!list || !list.length) continue;

      list.sort(
        (a, b) =>
          (b.suggestionRankingScore ?? 0) - (a.suggestionRankingScore ?? 0) ||
          (a.cmc ?? Infinity) - (b.cmc ?? Infinity) ||
          sortName(
            getCardDisplayName(a, state.cardLanguage),
            getCardDisplayName(b, state.cardLanguage),
          ),
      );

      const column = document.createElement("section");
      column.className = "cube-column tribal-column";
      column.dataset.tribe = group.key;
      column.style.setProperty("--accent", group.accent);

      const heading = document.createElement("h3");
      heading.tabIndex = -1;
      heading.innerHTML =
        '<span class="tribe-icon" aria-hidden="true">' +
        group.icon +
        "</span>" +
        group.label +
        "<span>" +
        list.length +
        "</span>";
      column.append(heading);

      const jump = button("", () => {
        heading.focus({ preventScroll: true });
        column.scrollIntoView({ block: "start" });
      });
      jump.setAttribute("aria-label", group.label + " · " + list.length);
      jump.textContent = group.icon;
      jumps.append(jump);

      for (const card of list) {
        const row = copyRow(card, edit, createItem, { showPrinting: false, showCost: true });
        const item = row.querySelector(".copy-name");
        const captionText = tribalCaptionOf(card, group.key);
        if (item) {
          item.prepend(colorPips(card.colors));
          if (captionText && !item.querySelector(".copy-caption")) {
            const nameEl = item.querySelector(".card-item-name");
            if (nameEl) {
              const caption = document.createElement("small");
              caption.textContent = captionText;
              const wrap = document.createElement("span");
              wrap.className = "copy-caption";
              nameEl.replaceWith(wrap);
              wrap.append(nameEl, caption);
            }
          }
        }
        column.append(row);
      }
      grid.append(column);
    }

    grid.style.setProperty("--columns", Math.min(5, Math.max(1, grid.childElementCount)));
    section.append(grid);
    nodes.push(section);
  }

  if (universalCards.length > 0) {
    const section = document.createElement("section");
    section.className = "maybeboard-section maybeboard-section-universal";
    section.setAttribute("aria-label", "Cartes universelles et remplacements génériques");

    const header = document.createElement("div");
    header.className = "maybeboard-section-header";
    header.innerHTML =
      "<h3>Cartes universelles &amp; remplacements <span>" +
      universalCards.length +
      "</span></h3><p>Mises à part : interactions, moteurs et remplacements génériques hors-tribu.</p>";
    section.append(header);

    const jump = button("", () => {
      header.scrollIntoView({ block: "start" });
    });
    jump.setAttribute("aria-label", "Cartes universelles · " + universalCards.length);
    jump.textContent = "🌐";
    jumps.append(jump);

    section.append(colorColumns(universalCards, edit, createItem));
    nodes.push(section);
  }

  board.replaceChildren(...nodes);
}

/** Cards of a section in one block per mana value, its cost standing on the left. */
function costGroups(cards, makeRow) {
  const sortName = new Intl.Collator(state.cardLanguage).compare;
  const nameOf = (card) => getCardDisplayName(card, state.cardLanguage);
  const costOf = (card) => (card.isLand ? "land" : (card.cmc ?? "?"));
  const sorted = [...cards].sort(
    (a, b) => (a.cmc ?? Infinity) - (b.cmc ?? Infinity) || sortName(nameOf(a), nameOf(b)),
  );
  return [...groupBy(sorted, costOf)].map(([cost, group]) => {
    const block = document.createElement("div");
    block.className = "cost-group";
    const rows = document.createElement("div");
    rows.className = "cost-cards";
    rows.append(...group.map(makeRow));
    if (cost !== "land") {
      block.setAttribute("role", "group");
      block.setAttribute(
        "aria-label",
        "Valeur de mana " + cost + " · " + group.length + (group.length > 1 ? " cartes" : " carte"),
      );
      const rail = document.createElement("div");
      rail.className = "cost-rail";
      rail.setAttribute("aria-hidden", "true");
      const value = document.createElement("span");
      value.textContent = cost;
      rail.append(value);
      block.append(rail);
    }
    block.append(rows);
    return block;
  });
}

function heading(tag, content, count) {
  const title = document.createElement(tag);
  title.innerHTML = content + "<span>" + count + "</span>";
  return title;
}

function colorBar(board, cards, redraw) {
  const counts = groupBy(cards, colorKeyOf);
  const bar = document.createElement("div");
  bar.className = "color-filter";
  bar.setAttribute("role", "group");
  bar.setAttribute("aria-label", "Filtrer par couleur");
  const current = colorFilter();
  for (const { key, label } of [{ key: "ALL", label: "Toutes" }, ...columns]) {
    const count = key === "ALL" ? cards.length : (counts.get(key)?.length ?? 0);
    const active = key === current;
    const choice = button("", () => {
      state.selectedColor = active ? "ALL" : key;
      redraw();
      board.querySelector('.color-filter [data-color="' + key + '"]').focus({ preventScroll: true });
      if (board.getBoundingClientRect().top < 0) board.scrollIntoView({ block: "start" });
    });
    choice.dataset.color = key;
    choice.disabled = !count && !active;
    choice.setAttribute("aria-pressed", String(active));
    choice.setAttribute("aria-label", label + " · " + count);
    choice.title = label;
    choice.innerHTML =
      (key === "ALL" ? "" : MANA_SVGS[key] || terrainIcon) +
      '<span class="color-name">' +
      label +
      '</span><span class="color-count">' +
      count +
      "</span>";
    bar.append(choice);
  }
  return bar;
}

function rowMaker(cards, edit, createItem) {
  const copies = groupBy(cards, (card) => card.oracleId);
  return (card) =>
    copyRow(card, edit, createItem, {
      showPrinting: copies.get(card.oracleId).length > 1 || cards.length < 10,
      showCost: false,
    });
}

function colorColumns(cards, edit, createItem) {
  const makeRow = rowMaker(cards, edit, createItem);
  const byColor = groupBy(cards, colorKeyOf);
  const grid = document.createElement("div");
  grid.className = "cube-columns";
  for (const { key, label } of columns) {
    const own = byColor.get(key);
    if (!own) continue;
    const column = document.createElement("section");
    column.className = "cube-column";
    column.dataset.color = key;
    column.append(heading("h3", (MANA_SVGS[key] || terrainIcon) + label, own.length));
    for (const section of sectionsOf(own, key === "MULTI"))
      column.append(
        heading("h4", section.title, section.cards.length),
        ...costGroups(section.cards, makeRow),
      );
    grid.append(column);
  }
  grid.style.setProperty("--columns", grid.childElementCount);
  return grid;
}

const TRACK_WIDTH = 200;
let widthWatcher = null;

/** One colour only: its types become the columns and share the whole width. */
function typeBoard(board, cards, color, edit, createItem) {
  const makeCopy = rowMaker(cards, edit, createItem);
  const makeRow = (card) => {
    const row = makeCopy(card);
    if (color === "MULTI") row.querySelector(".copy-name").prepend(colorPips(card.colors));
    return row;
  };
  const sections = new Map();
  for (const section of sectionsOf(cards, false)) {
    const element = document.createElement("section");
    element.className = "cube-column type-section";
    element.dataset.color = color;
    const body = document.createElement("div");
    body.className = "type-cards";
    body.append(...costGroups(section.cards, makeRow));
    element.append(heading("h3", section.title, section.cards.length), body);
    sections.set(section.title, { element, count: section.cards.length });
  }
  const grid = document.createElement("div");
  grid.className = "type-columns";
  const sizes = [...sections].map(([title, { count }]) => ({ title, count }));
  let tracks = 0;
  const arrange = () => {
    const width = board.clientWidth;
    const available = width <= 520 ? 1 : Math.floor(width / TRACK_WIDTH);
    if (available === tracks) return;
    tracks = available;
    const layout = typeColumns(sizes, tracks);
    grid.style.setProperty(
      "--tracks",
      layout.reduce((sum, { span }) => sum + span, 0),
    );
    grid.replaceChildren(
      ...layout.map(({ titles, span }) => {
        const column = document.createElement("div");
        column.className = "type-column";
        column.style.setProperty("--span", span);
        column.append(...titles.map((title) => sections.get(title).element));
        return column;
      }),
    );
  };
  arrange();
  widthWatcher = new ResizeObserver(arrange);
  widthWatcher.observe(board);
  return grid;
}

function renderColumns(board, cards, redraw, edit, createItem) {
  const color = colorFilter();
  const bar = colorBar(board, cards, redraw);
  if (color === "ALL") {
    board.replaceChildren(bar, colorColumns(cards, edit, createItem));
    return;
  }
  const own = cards.filter((card) => colorKeyOf(card) === color);
  if (own.length) {
    board.replaceChildren(bar, typeBoard(board, own, color, edit, createItem));
    return;
  }
  const empty = document.createElement("p");
  empty.className = "color-empty";
  empty.textContent = "Aucune carte de cette couleur avec ces filtres.";
  board.replaceChildren(bar, empty);
}

function syncFilters(view, redraw) {
  for (const chip of view.querySelectorAll(".cmc-chip")) {
    const { cmc, rarity } = chip.dataset;
    const active = rarity
      ? state.selectedRarities.has(rarity)
      : cmc === "ALL"
        ? !state.selectedCosts.size
        : state.selectedCosts.has(cmc);
    chip.classList.toggle("active", active);
    chip.setAttribute("aria-pressed", String(active));
  }
  const count =
    state.selectedCosts.size +
    state.selectedRarities.size +
    Number(state.selectedType !== "ALL") +
    Number(state.onlyShared) +
    Number(state.onlyUpgrades) +
    Number(state.maybeboardSectionFilter !== "ALL") +
    Number(state.selectedTribe !== "ALL");
  const filters = el("cards-filters");
  filters.textContent = count ? "Filtres (" + count + ")" : "Filtres";
  filters.onclick = () =>
    filters.setAttribute("aria-expanded", String(view.classList.toggle("show-filters")));
  el("cards-reset").disabled = !count && !state.searchQuery && colorFilter() === "ALL";
  el("cards-reset").onclick = () => {
    resetFilters();
    redraw();
  };
}

export function renderWorkshopCards(cards, redraw, createItem) {
  const cube = state.activeCubeKey,
    list = workshop(cube);
  const maybe = state.cardsViewMode === "maybeboard";
  const key = cube + "-" + list?.revision + "-" + state.cardsViewMode;
  const board = el("mana-board");
  const select = el("cards-select");
  if (key !== version) {
    selected.clear();
    version = key;
    board.classList.remove("selecting");
  }
  const view = el("view-cards");
  elements.btnViewCubeCards.setAttribute("aria-pressed", String(!maybe));
  elements.btnViewMaybeboard.setAttribute("aria-pressed", String(maybe));
  elements.sharedFilterBtn.setAttribute("aria-pressed", String(state.onlyShared));
  elements.upgradeFilterBtn.setAttribute("aria-pressed", String(state.onlyUpgrades));
  syncFilters(view, redraw);
  board.hidden = !compact;
  el("matrix-container").hidden = compact;
  el("cards-list").setAttribute("aria-pressed", String(compact));
  el("cards-ranking").setAttribute("aria-pressed", String(!compact));
  el("cards-list").onclick = () => {
    compact = true;
    redraw();
  };
  el("cards-ranking").onclick = () => {
    compact = false;
    redraw();
  };
  for (const close of document.querySelectorAll(".cards-close"))
    close.onclick = () => close.closest("dialog").close();
  el("cards-import").hidden = !list?.editable;
  el("cards-add").hidden = !list || (!list.editable && !maybe);
  el("cards-add").title = maybe ? "Ajouter à la maybeboard" : "Ajouter au cube";
  el("cards-csv").hidden = maybe;
  el("cards-draft").hidden = maybe;
  el("cards-export").disabled = !list;
  el("cards-status").textContent =
    message ||
    workshopError(cube) ||
    (list && !list.editable
      ? "Connexion à la guilde requise pour modifier les listes partagées."
      : "");
  message = "";
  select.hidden = !compact || !cards.some((c) => c.workshopPrint);
  select.setAttribute("aria-pressed", String(board.classList.contains("selecting")));
  select.onclick = () => {
    const selecting = board.classList.toggle("selecting");
    select.setAttribute("aria-pressed", String(selecting));
    if (!selecting) el("cards-clear").click();
  };
  updateSelection();
  const edit = list && editor(cube, list, redraw);
  const focusedSlot = document.activeElement?.closest(".copy-edit")?.dataset.slot;
  renderTribalBar(cube, maybe, redraw);
  widthWatcher?.disconnect();
  board.replaceChildren();
  if (focusedSlot !== undefined) elements.cardSearchInput.focus({ preventScroll: true });
  if (!compact) return false;
  if (!list && !workshopError(cube)) {
    board.textContent = "Chargement des cartes…";
    return true;
  }
  if (!cards.length) {
    board.textContent = "Aucune carte à afficher. ";
    if (!el("cards-reset").disabled)
      board.append(button("Effacer les filtres", () => el("cards-reset").click()));
    return true;
  }
  if (groupedByTribe()) {
    renderTribalBoard(board, cards, edit, createItem);
  } else {
    renderColumns(board, cards, redraw, edit, createItem);
  }
  if (focusedSlot !== undefined)
    board
      .querySelector('.copy-edit[data-slot="' + CSS.escape(focusedSlot) + '"]')
      ?.focus({ preventScroll: true });
  return true;
}

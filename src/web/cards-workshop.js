import { state, elements } from "./app-state.js";
import { getCardDisplayName } from "./card-language.js";
import { CUBE_CONFIGS } from "./cube-config.js";
import { workshop, workshopError, refreshWorkshop, install } from "./cube-workshop.js";
import { scanUrl, backupUrl } from "./workshop-print.js";

const el = (id) => document.getElementById(id);
let mana = false,
  version = "",
  message = "",
  busy = false;
const selected = new Map();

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
  const url = "/api/proxy-scans/workshop?cube=" + encodeURIComponent(cube);
  const subtitle =
    CUBE_CONFIGS[cube].name + " · " + list.cards.length + " exemplaires · v" + list.revision;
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
      mana = true;
      message = notice;
      if (change.action === "import") {
        state.selectedType = elements.typeSelect.value = "ALL";
        state.selectedCmc = "ALL";
        for (const chip of elements.cmcChipsGroup.querySelectorAll(".cmc-chip"))
          chip.classList.toggle("active", chip.dataset.cmc === "ALL");
        elements.cardSearchInput.value = state.searchQuery = "";
        state.onlyShared = state.onlyUpgrades = false;
        elements.upgradeFilterBtn.classList.remove("active");
        elements.sharedFilterBtn.classList.remove("active");
      }
      if (state.cardsViewMode !== "cube") elements.btnViewCubeCards.click();
      else redraw();
    } catch (error) {
      await refreshWorkshop(cube);
      dialog?.close();
      message = error.message;
      redraw();
    } finally {
      busy = false;
    }
  }
  function choose(copy) {
    const dialog = el("edition-dialog"),
      form = el("edition-form"),
      input = el("edition-name"),
      choices = el("edition-choices"),
      info = el("edition-message");
    el("edition-title").textContent = copy ? "Changer d’édition" : "Ajouter une carte";
    el("edition-cube").textContent = subtitle;
    form.hidden = !!copy;
    input.value = copy?.name || elements.cardSearchInput.value.trim();
    if (!el("edition-names").children.length) {
      const options = state.cards.map((c) => new Option(c.frenchName || c.name, c.name));
      el("edition-names").replaceChildren(...options);
    }
    let request = 0;
    function clear() {
      request++;
      choices.replaceChildren();
      info.textContent = "";
    }
    clear();
    dialog.onclose = clear;
    input.oninput = clear;
    async function search() {
      clear();
      const key = request;
      const term = input.value.trim().toLowerCase();
      info.textContent = "Recherche sur Scryfall…";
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
              ? "Choisissez le nouveau visuel."
              : "Cliquez sur une édition pour ajouter un exemplaire."
            : "Aucune impression disponible.");
        for (const variant of variants) {
          const b = button(label(variant), () =>
            save(
              {
                action: copy ? "edition" : "add",
                slot: copy?.slot,
                oracleId: found.oracleId,
                scryfallId: variant.scryfallId,
              },
              found.name +
                " · " +
                label(variant) +
                (copy ? " · édition mise à jour" : " · ajoutée au cube"),
              dialog,
              info,
            ),
          );
          b.prepend(picture({ ...variant, name: found.name }));
          b.disabled = copy?.scryfallId === variant.scryfallId;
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
    if (copy) void search();
    else input.focus();
  }
  el("cards-add").onclick = () => choose();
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
  return {
    choose,
    remove(card) {
      if (
        confirm(
          "Retirer cet exemplaire de " +
            card.name +
            " (" +
            label(card) +
            ") de la liste partagée ? Les échanges antérieurs ne pourront plus être annulés.",
        )
      )
        void save(
          { action: "remove", slot: card.slot },
          card.name + " · exemplaire retiré",
          null,
          el("cards-status"),
        );
    },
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
export function renderWorkshopCards(cards, redraw, openCard) {
  const cube = state.activeCubeKey,
    list = workshop(cube);
  const key = cube + "-" + list?.revision;
  if (key !== version) {
    selected.clear();
    version = key;
  }
  const board = el("mana-board");
  const visible = mana && state.cardsViewMode === "cube";
  const view = el("view-cards");
  view.classList.toggle("mana-active", visible);
  el("cards-filters").onclick = () =>
    el("cards-filters").setAttribute(
      "aria-expanded",
      String(view.classList.toggle("show-filters")),
    );
  board.hidden = !visible;
  el("matrix-container").hidden = visible;
  el("cards-mana").setAttribute("aria-pressed", String(visible));
  el("cards-ranking").setAttribute("aria-pressed", String(!visible));
  el("cards-mana").onclick = () => {
    mana = true;
    elements.btnViewCubeCards.click();
  };
  el("cards-ranking").onclick = () => {
    mana = false;
    redraw();
  };
  for (const close of document.querySelectorAll(".cards-close"))
    close.onclick = () => close.closest("dialog").close();
  el("cards-add").hidden = el("cards-import").hidden = !list?.editable;
  el("cards-export").disabled = !list;
  el("cards-status").textContent =
    message ||
    workshopError(cube) ||
    (list && !list.editable
      ? "Lecture seule · connexion à la guilde requise pour modifier le cube."
      : "");
  message = "";
  updateSelection();
  const edit = list && editor(cube, list, redraw);
  board.replaceChildren();
  if (!visible) return false;
  if (!list) {
    board.textContent = workshopError(cube) || "Chargement des exemplaires…";
    return true;
  }
  const groups = new Map();
  for (const card of cards) {
    const key = card.isLand ? "Terrains" : (card.cmc ?? "À préciser");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(card);
  }
  if (!groups.size) {
    board.textContent = "Aucune carte à afficher avec ces filtres.";
    return true;
  }
  const curve = document.createElement("nav");
  curve.className = "mana-curve";
  curve.setAttribute("aria-label", "Accéder à une valeur de mana");
  board.append(curve);
  const maximum = Math.max(...[...groups.values()].map((g) => g.length));
  for (const [cost, group] of [...groups].sort(([a], [b]) =>
    typeof a === "number" ? (typeof b === "number" ? a - b : -1) : typeof b === "number" ? 1 : 0,
  )) {
    const section = document.createElement("section"),
      title = document.createElement("h3"),
      grid = document.createElement("div");
    title.tabIndex = -1;
    title.textContent =
      (typeof cost === "number" ? "Valeur de mana " + cost : cost) + " · " + group.length;
    const jump = button(String(cost), () => {
      title.focus({ preventScroll: true });
      title.scrollIntoView({ block: "start" });
    });
    const total = document.createElement("strong");
    total.textContent = group.length;
    jump.prepend(total);
    if (cost === "Terrains") jump.className = "mana-lands";
    jump.style.setProperty("--height", Math.round((100 * group.length) / maximum) + "%");
    jump.setAttribute("aria-label", title.textContent);
    curve.append(jump);
    grid.className = "mana-grid";
    for (const card of group.sort((a, b) => a.name.localeCompare(b.name))) {
      const tile = document.createElement("article");
      tile.className = "mana-copy";
      const name = getCardDisplayName(card, state.cardLanguage);
      const view = button(name, () => openCard(card));
      view.setAttribute("aria-label", name + " · " + label(card));
      view.className = "mana-view";
      if (card.workshopPrint) view.prepend(picture(card));
      const caption = document.createElement("small");
      caption.textContent = label(card);
      tile.append(view, caption);
      const actions = document.createElement("div");
      if (card.workshopPrint) {
        const check = document.createElement("input");
        check.type = "checkbox";
        check.checked = selected.has(card.slot);
        check.setAttribute("aria-label", "Sélectionner " + name + " " + label(card));
        check.onchange = () => {
          if (check.checked) selected.set(card.slot, card);
          else selected.delete(card.slot);
          updateSelection();
        };
        actions.append(
          check,
          button("Imprimer", () => print([card])),
        );
      }
      if (list.editable) {
        const change = button("Édition", () => edit.choose(card)),
          remove = button("×", () => edit.remove(card));
        remove.setAttribute("aria-label", "Retirer " + name + " " + label(card));
        actions.append(change, remove);
      }
      tile.append(actions);
      grid.append(tile);
    }
    section.append(title, grid);
    board.append(section);
  }
  return true;
}

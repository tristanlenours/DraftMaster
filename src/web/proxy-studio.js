// Proxy & Scans Studio: dual-variant (Classic + Popular Original) high-res card browser,
// Hybrid French proxy renderer, Scryfall print picker, A4 3x3 print sheet & ZIP exporter.
import { elements, escapeHtml, state } from "./app-state.js";
import {
  createWorkshopUI,
  refreshWorkshop,
  inWorkshop,
  currentCards,
  workshop,
} from "./cube-workshop.js";
import { bindProof, compositeProof, shareTranslation } from "./proxy-proof.js";
import { CUBE_CONFIGS } from "./cube-config.js";
import { parseMtgaDeckText } from "./mtga-deck-text.js";
import {
  approvedImage,
  approveImage,
  enhancementKey,
  clearProxyRenderCache,
  canvasToPngBytes,
  renderProxyCardDataUrl,
  renderProxyCardPngBytes,
  resolveFrenchEngine,
  shouldUseFrenchCanvasRender,
  toProxiedImageUrl,
} from "./proxy-renderer.js";
import { createBleedImageUrl, clearBleedCache } from "./proxy-bleed.js";
import {
  checkMpcThumbnailCompatibility,
  isMpcVariant,
  mpcCandidateToVariant,
  mpcImagePath,
} from "./proxy-mpc.js";
import {
  getCustomPrintRecords,
  initCustomCardsUi,
  loadBlobImage,
  renderCustomRecord,
} from "./proxy-custom-editor.js";
import {
  cardGuidePath,
  computeCardGuide,
  computeCutMarks,
  computeSheetLayout,
  paginatePrintSlots,
} from "./proxy-print-layout.js";
import { createCardBackUrl } from "./proxy-card-back.js";
import { saveCardBack } from "./proxy-custom-store.js";
import { readBasket, writeBasket } from "./proxy-basket.js";
import { night, deckRows } from "./proxy-night.js";
import { takePrintList, takePrintCard } from "./proxy-transfer.js";
import { canTranslateExact, createEditionBook, exactEntry } from "./proxy-editions.js";
import { projectsUI } from "./proxy-projects.js";
import { createGallery } from "./proxy-gallery.js";
import { qualityPicker } from "./proxy-quality.js";
import { production, adjustSheets, syncCardBack } from "./proxy-production.js";
import { buildZipArchive } from "./proxy-zip.js";

import {
  libraryCards,
  maybeCards,
  myCards,
  rememberCard,
  togglePersonal,
} from "./proxy-library.js";

const normalize = (text) =>
  (text || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
const OVERRIDES_STORAGE_KEY = "draftmaster_proxy_overrides_v1";
const PAGE_SIZE = 24;
let reportNight;
let gallery;

const proxyState = {
  initialized: false,
  catalogLoaded: false,
  catalogLoading: false,
  catalogEntries: {},
  localOverrides: {},
  cube: null,
  sourceKey: "titou_tribal",
  customDeckOracleIds: null,
  searchQuery: "",
  colorFilter: "ALL",
  statusFilter: "ALL",
  defaultVariant: "classic", // "classic" | "original"
  renderMode: "hybrid", // "hybrid" | "force_fr" | "raw"
  frEngine: "retext", // "retext" (real scan, French text in place) | "frame" (DraftMaster frame)
  exportScale: 2, // 1 = 300 DPI, 2 = 600 DPI for PNG/ZIP/print exports
  perCardVariant: new Map(), // oracleId -> "classic" | "original"
  basket: new Map(), // oracleId -> { quantity }
  visibleCount: PAGE_SIZE,
  cropMarks: true,
  gapMm: 0,
  offsets: {},
  projectEntries: new Map(),
  includeBackFaces: true,
  cardModes: new Map(),
  paperWidthMm: 210,
  paperHeightMm: 297,
  pageFormat: "a4",
  bleedMm: 0, // 0 | 1 | 2 — generated print bleed around each card
  duplex: false, // backs on mirrored pages, aligned after a long-edge flip
  cardBack: "draftmaster", // "draftmaster" | "custom" | "none", behind single-faced cards
  cardGuides: "none", // "none" | "corners" | "outline"
  guideColor: "#00c853",
  losslessPdf: false,
  basketRestored: false,
  pickerCard: null,
  pickerSlot: "classic",
  pickerTab: "prints",
  pickerCandidates: [],
  pickerLoading: false,
  pickerFilter: "all",
  mpcResults: new Map(), // `${english name}|${lang}` -> { status, candidates, error }
  isExporting: false,
};

function loadLocalOverrides() {
  try {
    const raw = localStorage.getItem(OVERRIDES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveLocalOverrides() {
  try {
    localStorage.setItem(OVERRIDES_STORAGE_KEY, JSON.stringify(proxyState.localOverrides));
  } catch {
    // Graceful fallback when localStorage is unavailable or full
  }
}

function showToast(message, type = "info") {
  const container = document.getElementById("proxy-studio-feedback");
  if (!container) return;
  container.textContent = message;
  container.dataset.tone = type;
  container.hidden = false;
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    container.hidden = true;
  }, 4500);
}

function buildFallbackEntry(card) {
  const classicUrl = card.frenchImageUrl || card.imageUrl || card.image?.url || "";
  const isOfficialFr = Boolean(card.frenchImageUrl);
  const classic = {
    scryfallId: card.scryfallId || card.oracleId || card.slug,
    lang: isOfficialFr ? "fr" : "en",
    setCode: "MTG",
    setName: "Catalogue DraftMaster",
    collectorNumber: "",
    releasedAt: "",
    artist: "Wizards of the Coast",
    frame: "2015",
    frameEffects: [],
    borderColor: "black",
    promoTypes: [],
    fullArt: false,
    borderless: false,
    highresImage: true,
    imageStatus: "highres_scan",
    treatmentLabel: isOfficialFr ? "Classique FR" : "Classique EN",
    pngUrl: classicUrl,
    largeUrl: classicUrl,
    artCropUrl: card.image?.artCropUrl || "",
    isOfficialFrenchScan: isOfficialFr,
    needsFrenchProxyRender: !isOfficialFr,
    score: 0,
  };

  return {
    oracleId: card.oracleId,
    slug: card.slug,
    name: card.name,
    french: {
      name: card.frenchName || card.name,
      typeLine: card.typeLine || "",
      rulesText: card.frenchText || card.oracleText || "",
      source: card.frenchText ? "catalog_fr" : "translated_fallback",
      officialFrenchPrintExists: isOfficialFr,
    },
    classic,
    original: null,
    curatedAt: "",
    isFallback: true,
  };
}

const editionBook = createEditionBook();

/** Frame of a physical card's exact edition, once known. */
function editionOf(card) {
  return editionBook.find(card, proxyState.catalogEntries[card.oracleId]);
}

/** Learns the editions shown or about to print; true when some can now be drawn in French. */
function loadEditions(cards) {
  return editionBook.load(
    cards.filter((card) => card.workshopPrint && !editionOf(card)).map((c) => c.workshopPrint),
  );
}

const basketCards = () => [...proxyState.basket.values()].flatMap(({ card }) => card ?? []);

function getExactEntry(card) {
  const base =
    proxyState.catalogEntries[card.oracleId] || card.proxyEntry || buildFallbackEntry(card);
  const custom = proxyState.localOverrides[card.oracleId]?.french;
  return exactEntry(
    card,
    { ...base, french: custom ? { ...base.french, ...custom } : base.french },
    editionOf(card),
  );
}

function getMergedEntry(card) {
  if (card.printKey || card.workshopPrint) return getExactEntry(card);
  if (proxyState.projectEntries.has(card.oracleId))
    return proxyState.projectEntries.get(card.oracleId);
  const base =
    proxyState.catalogEntries[card.oracleId] || card.proxyEntry || buildFallbackEntry(card);
  const override = proxyState.localOverrides[card.oracleId];
  if (!override) return base;
  return {
    ...base,
    classic: override.classic || base.classic,
    original: override.original !== undefined ? override.original : base.original,
    french: override.french ? { ...base.french, ...override.french } : base.french,
  };
}

function getActiveVariantKind(card, entry) {
  const explicit = proxyState.perCardVariant.get(card.oracleId);
  const desired = explicit || proxyState.defaultVariant;
  if (desired === "original" && entry.original) {
    return "original";
  }
  return "classic";
}

function getActiveVariant(card, entry) {
  const kind = getActiveVariantKind(card, entry);
  return {
    kind,
    variant: kind === "original" && entry.original ? entry.original : entry.classic,
  };
}

function basketId(card) {
  return card.printKey || (card.workshopPrint ? "print-" + card.workshopPrint : card.oracleId);
}

function selectForPrint(card) {
  const key = basketId(card);
  if (proxyState.basket.has(key)) return;
  if (card.workshopPrint) {
    proxyState.basket.set(key, { card: { ...card, printKey: key }, quantity: 1 });
  } else {
    rememberCard(card);
    proxyState.basket.set(key, { quantity: 1 });
  }
}

const workshopUI = createWorkshopUI({
  redraw: renderProxyGrid,
  notify: showToast,
  addToBasket: selectForPrint,
  showCards(source) {
    const select = document.getElementById("proxy-source-select");
    select.value = source;
    select.dispatchEvent(new Event("change"));
  },
});

function getSourceCards() {
  const library=libraryCards();
  const cards = [...library.values()];
  if (proxyState.sourceKey.startsWith("maybe:")) {
    const maybes = maybeCards(proxyState.cube);
    if (!proxyState.searchQuery.trim()) return maybes;
    for (const card of maybes) if (card.workshopPrint) library.set(card.oracleId, card);
    return [...library.values()];
  }
  if (proxyState.searchQuery.trim()) return cards;
  if (proxyState.sourceKey === "BASKET")
    return [...proxyState.basket].map(([key,item])=>item.card||library.get(key)).filter(Boolean);
  if (proxyState.sourceKey === "ALL") {
    return cards;
  }
  if (proxyState.sourceKey === "DECK" && proxyState.customDeckOracleIds) {
    const idSet = proxyState.customDeckOracleIds;
    return cards.filter((c) => idSet.has(c.oracleId));
  }
  return currentCards(proxyState.cube, libraryCards());
}

function getFilteredCards() {
  const base = getSourceCards();
  const query = normalize(proxyState.searchQuery);

  return base.filter((card) => {
    const entry = getMergedEntry(card);
    if (query) {
      const matchEn = normalize(card.name).includes(query);
      const matchFr =
        normalize(card.frenchName).includes(query) || normalize(entry.french?.name).includes(query);
      if (!matchEn && !matchFr) return false;
    }

    if (proxyState.colorFilter !== "ALL") {
      const colors = card.colors || [];
      if (proxyState.colorFilter === "MULTI") {
        if (colors.length < 2) return false;
      } else if (proxyState.colorFilter === "COLORLESS") {
        if (!card.isLand && colors.length > 0) return false;
      } else {
        if (colors.length !== 1 || colors[0] !== proxyState.colorFilter) return false;
      }
    }

    if (proxyState.statusFilter !== "ALL") {
      const { variant } = getActiveVariant(card, entry);
      const usesRender = shouldUseFrenchCanvasRender(variant, entry.french, modeFor(card));
      if (proxyState.statusFilter === "selected" && !proxyState.basket.has(basketId(card))) {
        return false;
      }
      if (proxyState.statusFilter === "has_original" && !entry.original) {
        return false;
      }
      if (
        proxyState.statusFilter === "official_fr" &&
        (!variant.isOfficialFrenchScan || usesRender)
      ) {
        return false;
      }
      if (proxyState.statusFilter === "proxy_fr" && !usesRender) {
        return false;
      }
    }

    return true;
  });
}

async function ensureProxyCatalogLoaded() {
  if (proxyState.catalogLoaded || proxyState.catalogLoading) return;
  proxyState.catalogLoading = true;
  try {
    const res = await fetch("/api/proxy-scans/catalog");
    if (res.ok) {
      const payload = await res.json();
      if (payload?.ok && payload.catalog?.entries) {
        proxyState.catalogEntries = payload.catalog.entries;
      }
    }
  } catch {
    // Graceful fallback to master-cards.json entries
  } finally {
    proxyState.catalogLoaded = true;
    proxyState.catalogLoading = false;
  }
}

function updateStatsBar(filteredCards) {
  const statsEl = document.getElementById("proxy-studio-stats");
  if (!statsEl) return;

  const sourceCards = getSourceCards();
  let curatedCount = 0;
  let altArtCount = 0;
  let officialFrCount = 0;

  for (const card of sourceCards) {
    const entry = getMergedEntry(card);
    if (!entry.isFallback) curatedCount += 1;
    if (entry.original) altArtCount += 1;
    const { variant } = getActiveVariant(card, entry);
    if (variant?.isOfficialFrenchScan) officialFrCount += 1;
  }

  statsEl.innerHTML = `
    <span class="proxy-stat-pill"><strong>${filteredCards.length}</strong> / ${sourceCards.length} cartes</span>
    <span class="proxy-stat-pill"><strong>${altArtCount}</strong> illustrations originales</span>
    <span class="proxy-stat-pill"><strong>${officialFrCount}</strong> scans FR officiels</span>
    <span class="proxy-stat-pill"><strong>${curatedCount}</strong> fiches HD curatées</span>
  `;
}

function getOrderedBasketSelections() {
  const cardsByOracleId = libraryCards();
  const items = [];
  for (const [oracleId, item] of proxyState.basket.entries()) {
    const card = item.card || cardsByOracleId.get(oracleId);
    if (!card) continue;
    const entry = getMergedEntry(card);
    const { kind: variantKind, variant } = getActiveVariant(card, entry);
    items.push({
      card,
      entry,
      variantKind,
      variant,
      quantity: item.quantity,
      hasBackFace: Boolean(variant?.backFace),
    });
  }
  return items;
}

function computeTotalPrintSlots(selections) {
  let total = 0;
  for (const sel of selections) {
    total += sel.quantity;
    if (proxyState.includeBackFaces && sel.hasBackFace) {
      total += sel.quantity;
    }
  }
  return total;
}

/** Backs of the duplex sheets: any front without its own back face gets the shared one. */
function duplexOptions(cardBackUrl) {
  return {
    duplex: proxyState.duplex,
    defaultBack: cardBackUrl
      ? (front) => ({
          face: "back",
          id: `${String(front.id).replace(/-front$/u, "")}-cardback`,
          label: `Dos de ${front.label}`,
          url: cardBackUrl,
        })
      : undefined,
  };
}

function loadSavedBasket() {
  const saved = readBasket();
  if (saved?.basket.length) {
    for (const card of saved.cards) rememberCard(card);
    for (const [id, item] of saved.basket) proxyState.basket.set(id, item);
    for (const [id, kind] of saved.variants) proxyState.perCardVariant.set(id, kind);
    for (const [id, mode] of saved.modes) proxyState.cardModes.set(id, mode);
    for (const [id, entry] of saved.entries) proxyState.projectEntries.set(id, entry);
    proxyState.offsets = saved.offsets;
    proxyState.projectMode = saved.projectMode;
    setDefaultVariant(saved.defaultVariant);
  }
  proxyState.basketRestored = true;
  return saved;
}

let basketStorageWarned = false;
function saveBasket() {
  if (!proxyState.basketRestored) return;
  const catalogIds = new Set(state.cards.map((card) => card.oracleId));
  if (writeBasket(proxyState, libraryCards(), catalogIds) || basketStorageWarned) return;
  basketStorageWarned = true;
  showToast("Panier non conservé : le stockage de ce navigateur est plein ou bloqué.", "warning");
}

function setDefaultVariant(kind) {
  proxyState.defaultVariant = kind;
  for (const option of ["classic", "original"]) {
    const button = document.getElementById("proxy-global-" + option);
    button?.classList.toggle("active", kind === option);
    button?.setAttribute("aria-pressed", String(kind === option));
  }
}

function updateBasketTray() {
  saveBasket();
  const selections = getOrderedBasketSelections();
  const customCount = proxyState.projectMode
    ? 0
    : getCustomPrintRecords().reduce((sum, r) => sum + r.card.quantity, 0);
  const totalCards = selections.reduce((sum, s) => sum + s.quantity, 0) + customCount;
  const totalSlots = computeTotalPrintSlots(selections) + customCount;
  const layout = computeSheetLayout({ ...proxyState, autoFit: true });
  const totalPages = proxyState.duplex
    ? paginatePrintSlots(
        [
          ...selections.flatMap((sel) =>
            Array.from({ length: sel.quantity }, () =>
              sel.hasBackFace && proxyState.includeBackFaces ? [{ face: "front" }, { face: "back" }] : [{ face: "front" }],
            ).flat(),
          ),
          ...Array.from({ length: customCount }, () => ({ face: "front" })),
        ],
        { ...layout, ...duplexOptions(proxyState.cardBack !== "none") },
      ).length
    : Math.ceil(totalSlots / layout.perPage);

  const countEl = document.getElementById("proxy-tray-count");
  const pagesEl = document.getElementById("proxy-tray-pages");
  const printBtn = document.getElementById("proxy-btn-print-sheets");
  const zipBtn = document.getElementById("proxy-btn-download-zip");
  const clearBtn = document.getElementById("proxy-btn-clear-basket");

  if (countEl) {
    countEl.textContent =
      totalCards === 0
        ? "Aucune carte sélectionnée"
        : `${totalCards} carte${totalCards > 1 ? "s" : ""} sélectionnée${totalCards > 1 ? "s" : ""}`;
  }
  if (pagesEl) {
    pagesEl.textContent =
      totalPages === 0
        ? "Sélectionnez des cartes ou importez un deck"
        : `${totalSlots} face${totalSlots > 1 ? "s" : ""} • ${totalPages} page${totalPages > 1 ? "s" : ""} ${layout.page.label} (${layout.columns}×${layout.rows}, 63×88 mm)`;
  }
  if (printBtn) printBtn.disabled = totalCards === 0 || proxyState.isExporting;
  if (zipBtn) zipBtn.disabled = totalCards === 0 || proxyState.isExporting;
  if (clearBtn) clearBtn.disabled = totalCards === 0 || proxyState.isExporting;
}

function renderCardTilePreview(imgEl, card, entry, variant) {
  if (!imgEl || !variant) return;
  const renderToken = `${card.oracleId}:${variant.scryfallId}:${modeFor(card)}:${proxyState.frEngine}:${entry.french?.name}:${entry.french?.rulesText}`;
  imgEl.dataset.renderToken = renderToken;

  const enhanced = approvedImage(renderParams(card, entry, variant));
  if (enhanced) {
    imgEl.src = enhanced.dataUrl;
    return Promise.resolve(enhanced);
  }
  const needsCanvas =
    isMpcVariant(variant) || shouldUseFrenchCanvasRender(variant, entry.french, modeFor(card));
  if (!needsCanvas) {
    imgEl.src = toProxiedImageUrl(variant.largeUrl || variant.pngUrl);
    return Promise.resolve(null);
  }

  // Show raw artwork immediately as placeholder while HD French canvas renders
  imgEl.src = toProxiedImageUrl(variant.largeUrl || variant.pngUrl);
  return renderProxyCardDataUrl({
    card,
    variant,
    french: entry.french,
    renderMode: modeFor(card),
    engine: proxyState.frEngine,
    face: "front",
  })
    .then((rendered) => {
      if (imgEl.dataset.renderToken === renderToken && rendered?.dataUrl) {
        imgEl.src = rendered.dataUrl;
      }
      return rendered;
    })
    .catch(() => {
      // Keep raw fallback image if canvas render fails
      return null;
    });
}

function renderProxyGrid() {
  const grid = document.getElementById("proxy-cards-grid");
  const loadMoreWrap = document.getElementById("proxy-load-more-wrap");
  const loadMoreBtn = document.getElementById("proxy-btn-load-more");
  if (!grid) return;

  workshopUI.render(proxyState.cube, libraryCards());
  reportNight?.();
  const filtered = getFilteredCards();
  gallery?.render(filtered);
  updateStatsBar(filtered);
  updateBasketTray();

  if (filtered.length === 0) {
    grid.innerHTML = `
      <div class="proxy-empty-state">
        <span class="proxy-empty-icon">🖨️</span>
        <h3>Aucune carte ne correspond à vos filtres</h3>
        <p>Essayez un autre cube, réinitialisez la recherche ou importez une liste de deck.</p>
      </div>
    `;
    if (loadMoreWrap) loadMoreWrap.hidden = true;
    return;
  }

  const slice = filtered.slice(0, proxyState.visibleCount);
  void loadEditions([...slice, ...basketCards()]).then((learned) => {
    if (learned) renderProxyGrid();
  });
  const cube = proxyState.cube;
  const manual = new Set(
    myCards(cube)
      .filter((c) => !inWorkshop(c, cube))
      .map((c) => c.oracleId),
  );
  const suggested = new Set(maybeCards(cube).map((c) => c.oracleId));
  const fragment = document.createDocumentFragment();

  for (const card of slice) {
    const entry = getMergedEntry(card);
    const { kind, variant } = getActiveVariant(card, entry);
    const basketKey = basketId(card);
    const basketEntry = proxyState.basket.get(basketKey);
    const isSelected = Boolean(basketEntry);
    const usesFrRender = shouldUseFrenchCanvasRender(variant, entry.french, modeFor(card));
    const displayNameFr = entry.french?.name || card.frenchName || card.name;
    const hasOriginal = Boolean(entry.original);

    const tile = document.createElement("article");
    tile.className = `proxy-card-tile${isSelected ? " is-selected" : ""}`;
    tile.dataset.oracleId = card.oracleId;

    const statusBadgeHtml = card.isToken
      ? '<span class="proxy-badge badge-treatment">Jeton</span>'
      : variant.frozen
        ? '<span class="proxy-badge badge-proxy-fr">Projet · image figée</span>'
        : approvedImage(renderParams(card, entry, variant))
          ? '<span class="proxy-badge badge-proxy-fr">IA validée</span>'
          : usesFrRender && needsReview(card, entry)
            ? '<span class="proxy-badge badge-raw-en">Traduction à vérifier</span>'
            : isMpcVariant(variant)
              ? `<span class="proxy-badge badge-proxy-fr" title="Rendu communautaire MPC Autofill haute définition">MPC HD</span>`
              : usesFrRender
                ? `<span class="proxy-badge badge-proxy-fr" title="Texte français synthétisé en haute définition sur l'artwork">Proxy FR HD</span>`
                : variant.isOfficialFrenchScan
                  ? `<span class="proxy-badge badge-official-fr" title="Scan officiel Wizards en français haute définition">Scan FR Officiel</span>`
                  : `<span class="proxy-badge badge-raw-en" title="Scan brut en anglais">Scan VO</span>`;

    const treatmentBadge = variant?.treatmentLabel
      ? `<span class="proxy-badge badge-treatment">${escapeHtml(variant.treatmentLabel)} · ${escapeHtml(variant.setCode.toUpperCase())} #${escapeHtml(variant.collectorNumber)}</span>`
      : "";

    tile.innerHTML = `
      <div class="proxy-card-visual">
        <img
          class="proxy-card-img"
          alt="${escapeHtml(displayNameFr)}"
          loading="lazy"
        />
        <div class="proxy-card-badges">
          ${statusBadgeHtml}
          ${treatmentBadge}
        </div>
        ${
          variant?.backFace
            ? `<span class="proxy-dfc-pill" title="Carte recto-verso (DFC)">↺ DFC</span>`
            : ""
        }
      </div>
      <div class="proxy-card-body">
        <div class="proxy-card-titles">
          <h4 class="proxy-card-name" title="${escapeHtml(displayNameFr)}">${escapeHtml(displayNameFr)}</h4>
          ${
            displayNameFr !== card.name
              ? `<span class="proxy-card-vo">${escapeHtml(card.name)}</span>`
              : `<span class="proxy-card-vo">${escapeHtml(variant?.setName || "")}</span>`
          }
        </div>

        ${workshop(cube)?.analysis?.tiers[card.oracleId] ? `<small>Tier du cube · ${escapeHtml(workshop(cube).analysis.tiers[card.oracleId])}</small>` : ""}
        <div class="proxy-variant-switch" role="group" aria-label="Choisir l'illustration">
          <button
            type="button"
            class="proxy-variant-btn${kind === "classic" ? " active" : ""}"
            aria-pressed="${kind === "classic"}"
            data-action="variant"
            data-variant="classic"
          >
            Classique
          </button>
          <button
            type="button"
            class="proxy-variant-btn${kind === "original" ? " active" : ""}"
            aria-pressed="${kind === "original"}"
            data-action="variant"
            data-variant="original"
            ${hasOriginal ? "" : 'title="Cliquez sur Prints pour choisir une illustration alternative"'}
          >
            ${hasOriginal ? "Originale ✨" : "Originale +"}
          </button>
        </div>

        ${workshopUI.controls(cube, card, suggested.has(card.oracleId))}
        <button type="button" class="proxy-mini-btn" data-action="maybe"
          ${!manual.has(card.oracleId) && (suggested.has(card.oracleId) || inWorkshop(card, cube)) ? "disabled" : ""}>
          ${manual.has(card.oracleId) ? "− Retirer de ma maybeboard" : suggested.has(card.oracleId) ? (workshop(cube)?.maybes.some((c) => c.oracleId === card.oracleId) ? "Maybeboard commune" : "Maybeboard IA") : inWorkshop(card, cube) ? "Déjà dans le cube" : "+ Ma maybeboard"} · ${escapeHtml(CUBE_CONFIGS[cube].name)}
        </button>
        <div class="proxy-card-actions">
          ${
            isSelected
              ? `
                <div class="proxy-qty-stepper">
                  <button type="button" class="proxy-qty-btn" data-action="dec" aria-label="Retirer un exemplaire">−</button>
                  <span class="proxy-qty-val">${basketEntry.quantity}×</span>
                  <button type="button" class="proxy-qty-btn" data-action="inc" aria-label="Ajouter un exemplaire">+</button>
                </div>
              `
              : `
                <button type="button" class="proxy-btn-select" data-action="select">
                  + Imprimer
                </button>
              `
          }
          <button
            type="button"
            class="proxy-btn-icon"
            data-action="picker"
            title="Choisir un autre print Scryfall ou éditer le texte français"
          >
            🎨 Prints
          </button>
          <button
            type="button"
            class="proxy-btn-icon"
            data-action="download"
            title="Télécharger ce proxy en PNG haute définition (745×1040)"
          >
            ⬇️ PNG
          </button>
        </div>
      </div>
    `;

    if (card.printKey || card.workshopPrint) {
      for (const control of tile.querySelectorAll('.proxy-variant-switch,[data-action="picker"]')) control.remove();
    }
    if (card.printKey) {
      for (const control of tile.querySelectorAll('[data-action="maybe"],.workshop-swap,[data-action="share"]')) control.remove();
    }
    const imgEl = tile.querySelector(".proxy-card-img");
    renderCardTilePreview(imgEl, card, entry, variant);

    tile.addEventListener("click", (event) => {
      const btn = event.target.closest("button[data-action]");
      if (!btn) {
        if (!card.printKey && !card.workshopPrint && event.target.closest(".proxy-card-visual")) {
          void openProxyPickerForCard(card, kind);
        }
        return;
      }
      const action = btn.dataset.action;
      if (action === "swap") workshopUI.swap(cube, {...card,scryfallId:variant.scryfallId});
      else if (action === "share") workshopUI.share(cube, card);
      else if (action === "maybe") {
        try {
          togglePersonal(cube, card, entry);
          renderProxyGrid();
          showToast("Maybeboard mise à jour dans ce navigateur.");
        } catch {
          showToast("Enregistrement local impossible.", "error");
        }
      } else if (action === "variant") {
        const targetVariant = btn.dataset.variant;
        if (targetVariant === "original" && !entry.original) {
          void openProxyPickerForCard(card, "original");
          return;
        }
        proxyState.perCardVariant.set(card.oracleId, targetVariant);
        if (!variant.frozen) {
          (proxyState.localOverrides[card.oracleId] ??= {}).preferredSlot = targetVariant;
          saveLocalOverrides();
        }
        renderProxyGrid();
      } else if (action === "select") {
        selectForPrint(card);
        renderProxyGrid();
      } else if (action === "inc") {
        const prev = proxyState.basket.get(basketKey) || { quantity: 0 };
        proxyState.basket.set(basketKey, {
          ...prev,
          quantity: Math.min(500, prev.quantity + 1),
        });
        renderProxyGrid();
      } else if (action === "dec") {
        const prev = proxyState.basket.get(basketKey);
        if (!prev || prev.quantity <= 1) {
          proxyState.basket.delete(basketKey);
        } else {
          proxyState.basket.set(basketKey, { ...prev, quantity: prev.quantity - 1 });
        }
        renderProxyGrid();
      } else if (action === "picker") {
        void openProxyPickerForCard(card, kind);
      } else if (action === "download") {
        void downloadSingleCardPng(card, entry, kind, variant);
      }
    });

    fragment.appendChild(tile);
  }

  grid.innerHTML = "";
  grid.appendChild(fragment);

  if (loadMoreWrap && loadMoreBtn) {
    const remaining = filtered.length - slice.length;
    loadMoreWrap.hidden = remaining <= 0;
    loadMoreBtn.textContent = `Afficher plus de cartes (${remaining} restante${remaining > 1 ? "s" : ""})`;
  }
}

async function downloadSingleCardPng(card, entry, kind, variant) {
  try {
    showToast(`Génération HD de ${entry.french?.name || card.name}...`, "info");
    const bytes = await renderProxyCardPngBytes({
      card,
      variant,
      french: entry.french,
      renderMode: modeFor(card),
      engine: proxyState.frEngine,
      outputScale: proxyState.exportScale,
      face: "front",
    });
    const blob = new Blob([bytes], { type: "image/png" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${card.slug}-${kind}-fr.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    showToast(`PNG HD téléchargé : ${card.slug}-${kind}-fr.png`, "success");
  } catch (err) {
    showToast(`Erreur téléchargement PNG : ${err.message}`, "error");
  }
}

async function downloadSelectedZip() {
  await loadEditions(basketCards());
  const selections = getOrderedBasketSelections();
  const customRecords = proxyState.projectMode ? [] : getCustomPrintRecords();
  if ((selections.length === 0 && customRecords.length === 0) || proxyState.isExporting) return;

  proxyState.isExporting = true;
  updateBasketTray();
  const progressBar = document.getElementById("proxy-export-progress");
  const progressText = document.getElementById("proxy-export-progress-text");

  try {
    const entries = [];
    const totalSlots =
      computeTotalPrintSlots(selections) +
      customRecords.reduce((sum, record) => sum + record.card.quantity, 0);
    let done = 0;

    if (progressBar) progressBar.hidden = false;

    for (const sel of selections) {
      const frontBytes = await renderProxyCardPngBytes({
        card: sel.card,
        variant: sel.variant,
        french: sel.entry.french,
        renderMode: modeFor(sel.card),
        engine: proxyState.frEngine,
        outputScale: proxyState.exportScale,
        face: "front",
      });
      const backBytes =
        proxyState.includeBackFaces && sel.hasBackFace
          ? await renderProxyCardPngBytes({
              card: sel.card,
              variant: sel.variant,
              french: sel.entry.french,
              renderMode: modeFor(sel.card),
              engine: proxyState.frEngine,
              outputScale: proxyState.exportScale,
              face: "back",
            })
          : null;

      for (let copy = 1; copy <= sel.quantity; copy++) {
        done += 1;
        const idxPrefix = String(done).padStart(3, "0");
        const copySuffix = sel.quantity > 1 ? `-x${copy}` : "";
        entries.push({
          name: `${idxPrefix}-${sel.card.slug}-${sel.variantKind}${copySuffix}.png`,
          data: frontBytes,
        });
        if (backBytes) {
          done += 1;
          entries.push({
            name: `${String(done).padStart(3, "0")}-${sel.card.slug}-${sel.variantKind}${copySuffix}-verso.png`,
            data: backBytes,
          });
        }
        if (progressText) {
          progressText.textContent = `Rendu HD ${done} / ${totalSlots}...`;
        }
      }
    }

    for (const record of customRecords) {
      const canvas = await renderCustomRecord(record, proxyState.exportScale);
      const bytes = await canvasToPngBytes(canvas);
      for (let copy = 1; copy <= record.card.quantity; copy++) {
        done += 1;
        const copySuffix = record.card.quantity > 1 ? `-x${String(copy)}` : "";
        entries.push({
          name: `${String(done).padStart(3, "0")}-${record.card.id}-inedite${copySuffix}.png`,
          data: bytes,
        });
      }
      if (progressText) progressText.textContent = `Rendu HD ${done} / ${totalSlots}...`;
    }

    const zipBytes = buildZipArchive(entries);
    const blob = new Blob([zipBytes], { type: "application/zip" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `draftmaster-proxies-${proxyState.sourceKey.toLowerCase()}.zip`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    showToast(`Archive ZIP téléchargée (${entries.length} PNG haute définition) !`, "success");
  } catch (err) {
    showToast(`Erreur export ZIP : ${err.message}`, "error");
  } finally {
    proxyState.isExporting = false;
    if (progressBar) progressBar.hidden = true;
    updateBasketTray();
  }
}

/** Keeps the browser's printed page size in sync with the chosen paper format. */
function applyPrintPageSize(page) {
  let styleEl = document.getElementById("proxy-print-page-style");
  if (!styleEl) {
    styleEl = document.createElement("style");
    styleEl.id = "proxy-print-page-style";
    document.head.appendChild(styleEl);
  }
  styleEl.textContent = `@page { size: ${page.cssSize}${page.id === "photo" || page.id === "custom" ? "" : " portrait"}; margin: 0; }`;
}

function buildCutMarksSvg(layout) {
  const marks = computeCutMarks(layout);
  const lines = marks
    .map(
      (mark) =>
        `<line x1="${mark.x1}" y1="${mark.y1}" x2="${mark.x2}" y2="${mark.y2}" stroke="#000" stroke-width="0.2" />`,
    )
    .join("");
  return `<svg class="proxy-sheet-cut-marks" viewBox="0 0 ${layout.page.widthMm} ${layout.page.heightMm}" width="${layout.page.widthMm}mm" height="${layout.page.heightMm}mm" aria-hidden="true">${lines}</svg>`;
}

async function openPrintSheetsPreview() {
  await loadEditions(basketCards());
  const selections = getOrderedBasketSelections();
  const customRecords = proxyState.projectMode ? [] : getCustomPrintRecords();
  if ((selections.length === 0 && customRecords.length === 0) || proxyState.isExporting) return;

  const modal = document.getElementById("proxy-print-modal");
  const sheetsContainer = document.getElementById("proxy-print-sheets-container");
  const summaryEl = document.getElementById("proxy-print-summary");
  const titleEl = document.getElementById("proxy-print-modal-title");
  const progressBar = document.getElementById("proxy-export-progress");
  const progressText = document.getElementById("proxy-export-progress-text");
  if (!modal || !sheetsContainer) return;

  proxyState.isExporting = true;
  updateBasketTray();
  if (progressBar) progressBar.hidden = false;

  try {
    const layout = computeSheetLayout({
      autoFit: true,
      marginMm: proxyState.marginMm,
      pageFormat: proxyState.pageFormat,
      paperWidthMm: proxyState.paperWidthMm,
      paperHeightMm: proxyState.paperHeightMm,
      gapMm: proxyState.gapMm,
      bleedMm: proxyState.bleedMm,
    });
    if (!layout.fits) {
      throw new Error("Réduisez les marges ou le fond perdu pour ce format.");
    }
    if (layout.marginXMm < 3 || layout.marginYMm < 3) {
      showToast(
        `Marges de ${Math.min(layout.marginXMm, layout.marginYMm).toFixed(1)} mm : réduisez le fond perdu ou l'espacement pour une imprimante domestique.`,
        "warning",
      );
    }

    let cardBackUrl = null;
    if (proxyState.duplex) {
      const sourceUrl = await createCardBackUrl(proxyState.cardBack);
      if (sourceUrl) {
        cardBackUrl = await createBleedImageUrl(sourceUrl, layout.bleedMm, proxyState);
        URL.revokeObjectURL(sourceUrl);
      }
    }

    const slots = [];
    const totalSlots =
      computeTotalPrintSlots(selections) +
      customRecords.reduce((sum, record) => sum + record.card.quantity, 0);
    let done = 0;

    for (const sel of selections) {
      const frontRendered = await renderProxyCardDataUrl({
        card: sel.card,
        variant: sel.variant,
        french: sel.entry.french,
        renderMode: modeFor(sel.card),
        engine: proxyState.frEngine,
        outputScale: proxyState.exportScale,
        face: "front",
      });
      const backRendered =
        proxyState.includeBackFaces && sel.hasBackFace
          ? await renderProxyCardDataUrl({
              card: sel.card,
              variant: sel.variant,
              french: sel.entry.french,
              renderMode: modeFor(sel.card),
              engine: proxyState.frEngine,
              outputScale: proxyState.exportScale,
              face: "back",
            })
          : null;

      const frontUrl = await createBleedImageUrl(frontRendered.dataUrl, layout.bleedMm, proxyState);
      const backUrl = backRendered
        ? await createBleedImageUrl(backRendered.dataUrl, layout.bleedMm, proxyState)
        : null;

      for (let copy = 1; copy <= sel.quantity; copy++) {
        done += 1;
        slots.push({
          face: "front",
          id: (sel.card.printKey || sel.card.oracleId) + "-" + copy + "-front",
          label: sel.entry.french?.name || sel.card.name,
          url: frontUrl,
        });
        if (backUrl) {
          done += 1;
          slots.push({
            face: "back",
            id: (sel.card.printKey || sel.card.oracleId) + "-" + copy + "-back",
            label: `${sel.entry.french?.name || sel.card.name} (Verso)`,
            url: backUrl,
          });
        }
        if (progressText) {
          progressText.textContent = `Préparation des planches : ${done} / ${totalSlots}...`;
        }
      }
    }

    for (const record of customRecords) {
      const canvas = await renderCustomRecord(record, proxyState.exportScale);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
      const sourceUrl = blob ? URL.createObjectURL(blob) : canvas.toDataURL("image/png");
      const url = await createBleedImageUrl(sourceUrl, layout.bleedMm, proxyState);
      if (blob) URL.revokeObjectURL(sourceUrl);
      for (let copy = 1; copy <= record.card.quantity; copy++) {
        done += 1;
        slots.push({
          id: "custom-" + record.card.id + "-" + copy + "-front",
          face: "front",
          label: record.card.name,
          url,
        });
      }
      if (progressText) {
        progressText.textContent = `Préparation des planches : ${done} / ${totalSlots}...`;
      }
    }

    const pages = paginatePrintSlots(slots, {
      perPage: layout.perPage,
      columns: layout.columns,
      ...duplexOptions(cardBackUrl),
    });
    applyPrintPageSize(layout.page);

    const cutMarks = proxyState.cropMarks ? buildCutMarksSvg(layout) : "";
    const guide = {
      segments: computeCardGuide(layout, proxyState.cardGuides),
      color: proxyState.guideColor,
      widthMm: proxyState.guideWidthMm,
    };
    const guideSvg = guide.segments.length
      ? `<svg class="proxy-card-guide" viewBox="0 0 ${layout.cellWidthMm} ${layout.cellHeightMm}" aria-hidden="true"><path d="${cardGuidePath(guide.segments)}" fill="none" stroke="${guide.color}" stroke-width="${guide.widthMm}" /></svg>`
      : "";
    const pageLabel = layout.page.label;
    const sideLabel = (side) =>
      side === "front"
        ? " • Recto"
        : side === "back"
          ? " • Verso (retourner la feuille sur le bord long)"
          : "";

    sheetsContainer.innerHTML = "";
    pages.forEach((page, pageIdx) => {
      const sheet = document.createElement("div");
      sheet.className = `proxy-a4-sheet proxy-sheet-${layout.page.id}`;
      sheet.style.width = `${layout.page.widthMm}mm`;
      sheet.style.height = `${layout.page.heightMm}mm`;
      sheet.style.minHeight = `${layout.page.heightMm}mm`;
      const cells = page.cells
        .map((slot, index) => {
          const cell = layout.cells[index];
          if (!slot || !cell) return "";
          return `
            <div class="proxy-a4-cell" data-index="${index}" style="left:${cell.xMm}mm;top:${cell.yMm}mm;width:${layout.cellWidthMm}mm;height:${layout.cellHeightMm}mm">
              <img src="${slot.url}" alt="${escapeHtml(slot.label)}" />
              ${page.side === "back" ? "" : guideSvg}
            </div>`;
        })
        .join("");
      sheet.innerHTML = `
        ${cells}
        ${cutMarks}
        <div class="proxy-a4-page-meta" ${layout.marginYMm < 10 || layout.page.widthMm < 160 ? "hidden" : ""}>
          DraftMaster Proxies FR • Page ${pageIdx + 1} / ${pages.length}${sideLabel(page.side)} • ${pageLabel} • cartes 63×88 mm${layout.bleedMm ? ` + ${layout.bleedMm} mm de fond perdu` : ""} (imprimer à 100 %, sans mise à l'échelle)
        </div>
      `;
      sheetsContainer.appendChild(sheet);
    });

    adjustSheets(sheetsContainer, layout, pages, proxyState, showToast, guide);
    if (titleEl) titleEl.textContent = `Planches ${pageLabel} prêtes à imprimer`;
    if (summaryEl) {
      summaryEl.textContent = `${slots.length} carte${slots.length > 1 ? "s" : ""} sur ${pages.length} page${pages.length > 1 ? "s" : ""} ${pageLabel} (63×88 mm • Échelle 100 %${layout.bleedMm ? ` • fond perdu ${layout.bleedMm} mm` : ""}${proxyState.duplex ? " • recto-verso" : ""})`;
    }

    modal.hidden = false;
    document.body.classList.add("proxy-print-modal-open");
  } catch (err) {
    showToast(`Erreur préparation planches : ${err.message}`, "error");
  } finally {
    proxyState.isExporting = false;
    if (progressBar) progressBar.hidden = true;
    updateBasketTray();
  }
}

function closePrintSheetsPreview() {
  saveBasket(); // per-card offsets are edited in the preview
  clearBleedCache();
  document.getElementById("proxy-print-sheets-container").replaceChildren();
  const modal = document.getElementById("proxy-print-modal");
  if (modal) modal.hidden = true;
  document.body.classList.remove("proxy-print-modal-open");
}

function needsReview(card, entry) {
  return (
    entry.french?.source !== "custom" &&
    Boolean(card.oracleText) &&
    (!entry.french?.rulesText || entry.french.rulesText.trim() === card.oracleText.trim())
  );
}

function modeFor(card) {
  if (card.printKey || card.workshopPrint) {
    const translatable = canTranslateExact(card, getExactEntry(card), editionOf(card));
    if (!card.workshopPrint || !translatable) return "raw";
  }
  return proxyState.cardModes.get(card.oracleId) ?? proxyState.renderMode;
}

function renderParams(card, entry, variant) {
  return {
    card,
    variant,
    french: entry.french,
    engine: proxyState.frEngine,
    renderMode: modeFor(card),
    outputScale: 2,
  };
}

let previewRevision = 0;
function bindUpscale(params) {
  const revision = ++previewRevision;
  const key = enhancementKey(params);
  const button = document.getElementById("proxy-upscale");
  const status = document.getElementById("proxy-ai-status");
  const current = approvedImage(params);
  bindProof(
    { ...params, outputScale: proxyState.exportScale },
    () => revision === previewRevision,
    () => {
      renderPickerPreview();
      renderProxyGrid();
    },
    (text) => {
      switchPickerTab("french");
      for (const [field, value] of Object.entries({
        name: text.name,
        type: text.typeLine,
        rules: text.rulesText,
        flavor: text.flavorText,
      }))
        document.getElementById("proxy-fr-" + field + "-input").value = value;
      document.getElementById("proxy-translation-status").textContent =
        "Traduction de la guilde chargée. Relisez puis enregistrez pour l’appliquer.";
    },
  );
  status.textContent = current
    ? `${current.shared ? "Rendu de la guilde" : "IA validée"} · ${current.width} × ${current.height} px · session actuelle`
    : "";
  button.disabled = false;
  button.textContent = current ? "Revenir au rendu source" : "Améliorer avec Gemini 4K · payant";
  button.onclick = async () => {
    if (current) {
      approveImage(key, null);
      renderPickerPreview();
      renderProxyGrid();
      return;
    }
    if (
      !window.confirm(
        "Envoyer le recto à Google pour une génération 4K facturée sur votre compte API ? Vérifiez ensuite les textes et symboles.",
      )
    )
      return;
    button.disabled = true;
    status.textContent = "Préparation du recto…";
    try {
      const source = await renderProxyCardDataUrl(params);
      const img = new Image();
      img.src = source.dataUrl;
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      canvas.getContext("2d").drawImage(img, 0, 0);
      if (revision !== previewRevision) return;
      status.textContent = "Génération Gemini en cours…";
      const response = await fetch("/api/proxy-scans/upscale", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: canvas.toDataURL("image/png").split(",")[1] }),
      });
      const result = await response.json();
      if (!result.ok) throw new Error(result.error || "Gemini indisponible.");
      const proof = new Image();
      proof.src = result.image;
      await proof.decode();
      if (revision !== previewRevision) return;
      const width = proof.naturalWidth,
        height = proof.naturalHeight;
      if (
        width <= canvas.width ||
        height <= canvas.height ||
        Math.abs(width / height - canvas.width / canvas.height) > 0.04
      )
        throw new Error("Dimensions incompatibles. Rendu source conservé.");
      canvas.width = width;
      canvas.height = height;
      const protectedFrame = compositeProof(
        canvas.getContext("2d"),
        img,
        proof,
        params.variant,
        source.engine,
      );
      const dataUrl = canvas.toDataURL("image/png");
      status.textContent =
        (protectedFrame
          ? "Cadre et texte source conservés. "
          : "Cadre spécial · l’IA a pu modifier toute la carte. ") +
        `Vérifiez les textes et symboles (${width} × ${height}). Les exports utilisent la source jusqu’à validation.`;
      const zoom = document.createElement("a");
      zoom.href = dataUrl;
      zoom.download = "epreuve-ia.png";
      zoom.textContent = " Télécharger l’épreuve";
      status.append(zoom);
      const preview = document.getElementById("proxy-picker-preview-img");
      preview.dataset.renderToken = "proof";
      preview.src = dataUrl;
      button.disabled = false;
      button.textContent = "Valider pour les exports";
      button.onclick = () => {
        approveImage(key, {
          dataUrl,
          width,
          height,
          renderedAsFrenchProxy: source.renderedAsFrenchProxy,
        });
        renderPickerPreview();
        renderProxyGrid();
      };
      const reject = document.createElement("button");
      reject.className = "proxy-mini-btn";
      reject.textContent = "Ignorer";
      reject.onclick = renderPickerPreview;
      status.append(reject);
    } catch (error) {
      if (revision === previewRevision) {
        status.textContent = error.message;
        button.disabled = false;
      }
    }
  };
}

function renderPickerPreview() {
  const card = proxyState.pickerCard;
  if (!card) return;
  const entry = getMergedEntry(card);
  const variant =
    proxyState.pickerSlot === "original" && entry.original ? entry.original : entry.classic;

  const params = renderParams(card, entry, variant);
  document.getElementById("proxy-card-mode").value = proxyState.cardModes.get(card.oracleId) || "";
  bindUpscale(params);
  const previewImg = document.getElementById("proxy-picker-preview-img");
  const metaEl = document.getElementById("proxy-picker-preview-meta");
  const slotClassicBtn = document.getElementById("proxy-picker-slot-classic");
  const slotOrigBtn = document.getElementById("proxy-picker-slot-original");

  slotClassicBtn?.setAttribute("aria-pressed", String(proxyState.pickerSlot === "classic"));
  slotOrigBtn?.setAttribute("aria-pressed", String(proxyState.pickerSlot === "original"));
  slotClassicBtn?.classList.toggle("active", proxyState.pickerSlot === "classic");
  slotOrigBtn?.classList.toggle("active", proxyState.pickerSlot === "original");

  if (metaEl && variant) {
    const usesRender = shouldUseFrenchCanvasRender(variant, entry.french, modeFor(card));
    const engineLabel = needsReview(card, entry)
      ? "Texte VO possible · vérifiez l’onglet Texte FR"
      : resolveFrenchEngine(variant, card, proxyState.frEngine) === "retext"
        ? "Texte FR incrusté sur le scan"
        : "Cadre DraftMaster FR";
    metaEl.innerHTML = `
      <span><strong>${escapeHtml(variant.treatmentLabel)}</strong> • ${escapeHtml(variant.setName)} (${escapeHtml(variant.setCode.toUpperCase())})</span>
      <span>Illus. ${escapeHtml(variant.artist)} • ${usesRender ? engineLabel : variant.isOfficialFrenchScan ? "Scan officiel FR HD" : "Scan VO"}</span>
    `;
  }
  const downloadBtn = document.getElementById("proxy-picker-download-btn");
  if (downloadBtn) {
    downloadBtn.textContent = approvedImage(params)
      ? "Télécharger le PNG IA"
      : !shouldUseFrenchCanvasRender(variant, entry.french, modeFor(card))
        ? "Télécharger le scan source"
        : proxyState.exportScale === 4
          ? "Télécharger ce PNG 1200 DPI (2980×4160)"
          : proxyState.exportScale === 2
            ? "⬇️ Télécharger ce PNG 600 DPI (1490×2080)"
            : "⬇️ Télécharger ce PNG 300 DPI (745×1040)";
  }

  if (previewImg && variant) {
    void renderCardTilePreview(previewImg, card, entry, variant).then((rendered) => {
      if (!metaEl || !isMpcVariant(variant) || proxyState.pickerCard !== card) return;
      const outcome =
        rendered?.engine === "retext"
          ? "Texte FR incrusté sur le rendu MPC"
          : variant.isOfficialFrenchScan
            ? "Rendu MPC déjà en français"
            : modeFor(card) === "raw"
              ? "Rendu MPC brut (VO)"
              : "Gabarit MPC non standard : texte VO conservé";
      metaEl.innerHTML = `
        <span><strong>${escapeHtml(variant.treatmentLabel)}</strong> • ${escapeHtml(variant.setName)}</span>
        <span>${escapeHtml(outcome)} • fond perdu MPC retiré</span>
      `;
    });
  }
}

function renderPickerCandidates() {
  const listEl = document.getElementById("proxy-picker-prints-list");
  if (!listEl) return;

  if (proxyState.pickerLoading) {
    listEl.innerHTML = `<div class="proxy-picker-loading">Recherche des meilleures impressions Scryfall (EN & FR)...</div>`;
    return;
  }

  const card = proxyState.pickerCard;
  if (!card) return;
  const entry = getMergedEntry(card);

  if (proxyState.pickerFilter === "mpc" || proxyState.pickerFilter === "mpc_fr") {
    renderMpcCandidates(listEl, card, entry, proxyState.pickerFilter === "mpc_fr" ? "FR" : "");
    return;
  }

  const term = normalize(document.getElementById("proxy-set-search").value).replaceAll("#", "");
  const filtered = proxyState.pickerCandidates.filter((cand) => {
    if (
      !normalize(`${cand.setName} ${cand.setCode} ${cand.collectorNumber} ${cand.artist}`).includes(
        term,
      )
    )
      return false;
    if (proxyState.pickerFilter === "fr") return cand.lang === "fr";
    if (proxyState.pickerFilter === "borderless") return cand.borderless;
    if (proxyState.pickerFilter === "alt") {
      return (
        cand.borderless ||
        cand.fullArt ||
        cand.frameEffects?.length > 0 ||
        cand.setCode === "sld" ||
        cand.setCode === "spg" ||
        cand.setCode === "sta"
      );
    }
    return true;
  });

  if (filtered.length === 0) {
    listEl.innerHTML = `<div class="proxy-picker-loading">Aucune impression correspondante trouvée.</div>`;
    return;
  }

  listEl.innerHTML = "";
  const advised =
    filtered.find((c) => c.lang === "fr" && c.highresImage) ||
    filtered.find((c) => c.highresImage) ||
    filtered[0];
  const recommendation = document.createElement("p");
  recommendation.className = "proxy-print-artist";
  recommendation.textContent =
    "Sélection automatique · " +
    advised.setCode.toUpperCase() +
    " #" +
    advised.collectorNumber +
    " · " +
    advised.lang.toUpperCase() +
    (advised.highresImage ? " · HD déclarée" : " · définition inconnue") +
    ". Comparez les fichiers pour vérifier la netteté.";
  listEl.append(recommendation);
  const ordered = [advised, ...filtered.filter((c) => c !== advised)];
  const borderless = ordered.filter((c) => c.borderless);
  const others = ordered.filter((c) => !c.borderless);
  const grouped = borderless.length > 0 && others.length > 0;
  for (const cand of [...borderless, ...others]) {
    if (grouped && (cand === borderless[0] || cand === others[0])) {
      const heading = document.createElement("h3");
      heading.className = "proxy-print-group";
      heading.textContent = cand.borderless
        ? `Borderless · sans bordure (${borderless.length})`
        : `Autres éditions (${others.length})`;
      listEl.append(heading);
    }
    const isClassic = entry.classic?.scryfallId === cand.scryfallId;
    const isOriginal = entry.original?.scryfallId === cand.scryfallId;
    const item = document.createElement("div");
    item.className = `proxy-print-option${isClassic ? " is-classic" : ""}${isOriginal ? " is-original" : ""}`;
    item.innerHTML = `
      <img src="${toProxiedImageUrl(cand.largeUrl || cand.pngUrl)}" alt="${escapeHtml(cand.setName)}" loading="lazy" />
      <div class="proxy-print-option-meta">
        <strong>${escapeHtml(cand.treatmentLabel)}</strong>
        <span>${cand.lang === "fr" ? "FR officielle" : "VO"} · ${cand.highresImage ? "scan HD déclaré" : "définition à vérifier"}</span>
        <span>${escapeHtml(cand.setName)} (${escapeHtml(cand.setCode.toUpperCase())} #${escapeHtml(cand.collectorNumber)})</span>
        <span class="proxy-print-artist">Illus. ${escapeHtml(cand.artist)}</span>
      </div>
      <div class="proxy-print-option-actions">
        <button type="button" class="proxy-mini-btn${isClassic ? " active" : ""}" data-assign="classic">
          ${isClassic ? "✓ Classique" : "Classique"}
        </button>
        <button type="button" class="proxy-mini-btn${isOriginal ? " active" : ""}" data-assign="original">
          ${isOriginal ? "✓ Originale" : "Originale"}
        </button>
      </div>
    `;

    item.addEventListener("click", (event) => {
      const btn = event.target.closest("button[data-assign]");
      if (!btn) return;
      const slot = btn.dataset.assign;
      void applyPrintOverride(card, slot, cand);
    });
    listEl.appendChild(item);
  }
}

/** Lists MPC Autofill renders for the picker card, searching (once) on demand. */
function renderMpcCandidates(listEl, card, entry, language) {
  const key = `${card.name}|${language}`;
  const state = proxyState.mpcResults.get(key);
  if (!state) {
    proxyState.mpcResults.set(key, { status: "loading", candidates: [], error: "" });
    const params = new URLSearchParams({ q: card.name });
    if (language) params.set("lang", language);
    fetch(`/api/proxy-scans/mpc/search?${params.toString()}`)
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok || !body.ok) throw new Error(body.error || `HTTP ${String(res.status)}`);
        proxyState.mpcResults.set(key, { status: "ready", candidates: body.candidates, error: "" });
      })
      .catch((err) => {
        proxyState.mpcResults.set(key, { status: "error", candidates: [], error: err.message });
      })
      .finally(() => {
        if (proxyState.pickerCard === card) renderPickerCandidates();
      });
  }
  const current = proxyState.mpcResults.get(key);
  if (current.status === "loading") {
    listEl.innerHTML = `<div class="proxy-picker-loading">Recherche des rendus MPC Autofill (283 bibliothèques communautaires)...</div>`;
    return;
  }
  if (current.status === "error") {
    listEl.innerHTML = `<div class="proxy-picker-loading">MPC Autofill indisponible : ${escapeHtml(current.error)}</div>`;
    return;
  }
  if (current.candidates.length === 0) {
    listEl.innerHTML = `<div class="proxy-picker-loading">Aucun rendu MPC trouvé pour « ${escapeHtml(card.name)} ».</div>`;
    return;
  }

  listEl.innerHTML = "";
  for (const cand of current.candidates) {
    const variantId = `mpc:${cand.identifier}`;
    const isClassic = entry.classic?.scryfallId === variantId;
    const isOriginal = entry.original?.scryfallId === variantId;
    const isFrench = cand.language === "FR";
    const item = document.createElement("div");
    item.className = `proxy-print-option proxy-mpc-option${isClassic ? " is-classic" : ""}${isOriginal ? " is-original" : ""}`;
    item.innerHTML = `
      <img src="${mpcImagePath(cand.identifier, "thumb")}" alt="${escapeHtml(cand.name)}" loading="lazy" />
      <div class="proxy-print-option-meta">
        <strong>${escapeHtml(cand.name)}</strong>
        <span><span class="proxy-mpc-dpi">${String(cand.dpi)} DPI</span> • ${escapeHtml(cand.language)} • ${escapeHtml(cand.sourceName)}</span>
        <span class="proxy-mpc-fr-status" data-state="pending">${isFrench ? "Déjà en français" : "Analyse du gabarit…"}</span>
      </div>
      <div class="proxy-print-option-actions">
        <button type="button" class="proxy-mini-btn${isClassic ? " active" : ""}" data-assign="classic">
          ${isClassic ? "✓ Classique" : "Classique"}
        </button>
        <button type="button" class="proxy-mini-btn${isOriginal ? " active" : ""}" data-assign="original">
          ${isOriginal ? "✓ Originale" : "Originale"}
        </button>
      </div>
    `;
    if (!isFrench) {
      const status = item.querySelector(".proxy-mpc-fr-status");
      void checkMpcThumbnailCompatibility(cand.identifier).then((compatible) => {
        if (!status) return;
        status.dataset.state = compatible ? "ok" : "vo";
        status.textContent = compatible
          ? "✓ Traduction FR incrustable"
          : "Gabarit spécial : restera en VO";
      });
    }
    item.addEventListener("click", (event) => {
      const btn = event.target.closest("button[data-assign]");
      if (!btn) return;
      void applyPrintOverride(card, btn.dataset.assign, mpcCandidateToVariant(cand));
    });
    listEl.appendChild(item);
  }
}

async function persistOverrideToServer(oracleId, payload) {
  try {
    const res = await fetch("/api/proxy-scans/override", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ oracleId, ...payload }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.ok && data.entry) {
        proxyState.catalogEntries[oracleId] = data.entry;
        return true;
      }
    }
  } catch {
    // Local override in localStorage still applies seamlessly
  }
}

async function applyPrintOverride(card, slot, candidate) {
  const currentOverride = proxyState.localOverrides[card.oracleId] || {};
  const nextOverride = {
    ...currentOverride,
    [slot]: candidate,
    preferredSlot: slot,
  };
  proxyState.localOverrides[card.oracleId] = nextOverride;
  saveLocalOverrides();
  proxyState.pickerSlot = slot;
  proxyState.perCardVariant.set(card.oracleId, slot);
  clearProxyRenderCache();

  renderPickerPreview();
  renderPickerCandidates();
  renderProxyGrid();

  const merged = getMergedEntry(card);
  await persistOverrideToServer(card.oracleId, {
    name: card.name,
    slug: card.slug,
    classic:
      slot === "classic"
        ? candidate
        : proxyState.catalogEntries[card.oracleId]?.classic || merged.classic,
    original:
      slot === "original" ? candidate : proxyState.catalogEntries[card.oracleId]?.original || null,
    french: proxyState.catalogEntries[card.oracleId]?.french || buildFallbackEntry(card).french,
  });
  showToast(
    `${slot === "classic" ? "Scan classique" : "Illustration originale"} mis à jour pour ${merged.french?.name || card.name} !`,
    "success",
  );
}

function populateFrenchEditor(card) {
  document.getElementById("proxy-original-text").querySelector("p").textContent = [
    card.name,
    card.typeLine,
    card.oracleText,
  ].join("\n");
  document.getElementById("proxy-translation-status").textContent = "";
  document.getElementById("proxy-share-french").checked = false;
  const entry = getMergedEntry(card);
  const nameInput = document.getElementById("proxy-fr-name-input");
  const typeInput = document.getElementById("proxy-fr-type-input");
  const rulesInput = document.getElementById("proxy-fr-rules-input");
  const flavorInput = document.getElementById("proxy-fr-flavor-input");
  const sourceBadge = document.getElementById("proxy-fr-source-badge");

  if (nameInput) nameInput.value = entry.french?.name || card.frenchName || card.name;
  if (typeInput) typeInput.value = entry.french?.typeLine || card.typeLine || "";
  if (rulesInput)
    rulesInput.value = entry.french?.rulesText || card.frenchText || card.oracleText || "";
  if (flavorInput) flavorInput.value = entry.french?.flavorText || "";
  if (sourceBadge) {
    const labels = {
      official_scryfall_fr: "Source : Traduction officielle Wizards (Scryfall FR)",
      catalog_fr: "Source : Catalogue DraftMaster FR",
      translated_fallback: "Source : Traduction automatique (éditable)",
      custom: "Source : Texte français personnalisé",
    };
    sourceBadge.textContent = labels[entry.french?.source] || "Texte français";
  }
}

export async function openProxyPickerForCard(card, initialSlot = "classic") {
  await ensureProxyCatalogLoaded();
  if (proxyState.projectEntries.has(card.oracleId)) {
    if (
      !confirm(
        "Ce visuel est figé. Revenir aux éditions du catalogue pour cette carte ? La copie partagée sera conservée.",
      )
    )
      return;
    proxyState.projectEntries.delete(card.oracleId);
    renderProxyGrid();
  }
  proxyState.pickerCard = card;
  document.getElementById("proxy-set-search").value = "";
  document.getElementById("proxy-picker-filter-select").value = "all";
  const entry = getMergedEntry(card);
  proxyState.pickerSlot = initialSlot === "original" && entry.original ? "original" : "classic";
  proxyState.pickerTab = "prints";
  proxyState.pickerFilter = "all";
  proxyState.pickerCandidates = [];
  proxyState.pickerLoading = true;
  qualityPicker(
    card,
    () => {
      const term = normalize(document.getElementById("proxy-set-search").value).replaceAll("#", "");
      return (
        proxyState.pickerCandidates.length
          ? proxyState.pickerCandidates
          : [entry.classic, entry.original]
      ).filter(
        (v) => v && normalize(v.setName + " " + v.setCode + " " + v.collectorNumber).includes(term),
      );
    },
    (variant) => applyPrintOverride(card, proxyState.pickerSlot, variant),
    toProxiedImageUrl,
    mpcCandidateToVariant,
  );

  const modal = document.getElementById("proxy-picker-modal");
  const titleEl = document.getElementById("proxy-picker-title");
  if (titleEl) {
    titleEl.textContent = `${entry.french?.name || card.name} — Scans & Texte FR`;
  }
  if (modal) modal.hidden = false;

  switchPickerTab("prints");
  populateFrenchEditor(card);
  renderPickerPreview();
  renderPickerCandidates();

  try {
    const res = await fetch(
      `/api/proxy-scans/prints?oracleId=${encodeURIComponent(card.oracleId)}&name=${encodeURIComponent(card.name)}`,
    );
    if (res.ok) {
      const data = await res.json();
      if (proxyState.pickerCard !== card) return;
      if (data?.ok) {
        proxyState.pickerCandidates = data.candidates || [];
        // Hydrate fallback entry automatically with live Scryfall curation if not yet in proxy-scans.json
        if (!proxyState.catalogEntries[card.oracleId] && data.classic) {
          proxyState.catalogEntries[card.oracleId] = {
            oracleId: card.oracleId,
            slug: card.slug,
            name: card.name,
            french: data.french,
            classic: data.classic,
            original: data.original || null,
            curatedAt: new Date().toISOString(),
          };
          populateFrenchEditor(card);
          renderPickerPreview();
          renderProxyGrid();
        }
      }
    }
  } catch {
    showToast("Impossible de charger les prints Scryfall (mode hors-ligne).", "error");
  } finally {
    if (proxyState.pickerCard === card) {
      proxyState.pickerLoading = false;
      renderPickerCandidates();
    }
  }
}

function closeProxyPickerModal() {
  previewRevision++;
  const modal = document.getElementById("proxy-picker-modal");
  if (modal) modal.hidden = true;
  proxyState.pickerCard = null;
}

function switchPickerTab(tabName) {
  proxyState.pickerTab = tabName;
  document
    .getElementById("proxy-picker-tab-prints")
    ?.classList.toggle("active", tabName === "prints");
  document
    .getElementById("proxy-picker-tab-french")
    ?.classList.toggle("active", tabName === "french");
  const printsPane = document.getElementById("proxy-picker-pane-prints");
  const frenchPane = document.getElementById("proxy-picker-pane-french");
  if (printsPane) printsPane.hidden = tabName !== "prints";
  if (frenchPane) frenchPane.hidden = tabName !== "french";
}

async function handleDeckImportSubmit() {
  const textarea = document.getElementById("proxy-deck-import-textarea");
  const statusEl = document.getElementById("proxy-deck-import-status");
  if (!textarea) return;
  const raw = textarea.value.trim();
  if (!raw) {
    if (statusEl) statusEl.textContent = "Collez une liste de cartes (ex. 1 Lightning Bolt).";
    return;
  }

  let parsed;
  try {
    parsed = parseMtgaDeckText(raw);
  } catch (error) {
    statusEl.textContent = error.message;
    return;
  }
  const allDeckItems = deckRows(parsed);
  if (proxyState.importing) return;
  proxyState.importing = true;
  const submit = document.getElementById("proxy-btn-import-apply");
  submit.disabled = true;
  statusEl.textContent = "Vérification de la liste…";
  try {
    const byLowerName = new Map();
    for (const card of libraryCards().values()) {
      byLowerName.set(card.name.toLowerCase(), card);
      if (card.frenchName) byLowerName.set(card.frenchName.toLowerCase(), card);
      const front = card.name.split(" // ")[0]?.trim().toLowerCase();
      if (front && !byLowerName.has(front)) byLowerName.set(front, card);
    }

    const matchedIds = new Set();
    const missing = [];

    for (const entry of allDeckItems) {
      const clean = entry.name.trim().toLowerCase();
      let card = byLowerName.get(clean);
      if (!card && Object.hasOwn(parsed.basicLands, entry.name)) {
        try {
          const data = await (
            await fetch("/api/proxy-scans/lookup?name=" + encodeURIComponent(entry.name))
          ).json();
          if (data.ok && data.card.name === entry.name) {
            card = data.card;
            rememberCard(card);
            proxyState.cardModes.set(card.oracleId, "raw");
          }
        } catch {
          /* reported in missing names */
        }
      }
      if (card) {
        matchedIds.add(card.oracleId);
        const existing = proxyState.basket.get(card.oracleId);
        proxyState.basket.set(card.oracleId, {
          quantity: Math.min(500, (existing?.quantity || 0) + entry.count),
        });
      } else {
        missing.push(entry.name);
      }
    }

    if (matchedIds.size > 0) {
      proxyState.customDeckOracleIds = matchedIds;
      proxyState.sourceKey = "DECK";
      document.getElementById("proxy-search-input").value = proxyState.searchQuery = "";
      const sourceSelect = document.getElementById("proxy-source-select");
      if (sourceSelect) {
        let deckOpt = sourceSelect.querySelector('option[value="DECK"]');
        if (!deckOpt) {
          deckOpt = document.createElement("option");
          deckOpt.value = "DECK";
          sourceSelect.appendChild(deckOpt);
        }
        deckOpt.textContent = `Liste importée (${matchedIds.size} cartes)`;
        sourceSelect.value = "DECK";
      }
      const importPanel = document.getElementById("proxy-deck-import-panel");
      if (importPanel) importPanel.hidden = !missing.length;
      textarea.value = missing
        .map(
          (name) =>
            allDeckItems
              .filter((row) => row.name === name)
              .reduce((total, row) => total + row.count, 0) +
            " " +
            name,
        )
        .filter((row, i, rows) => rows.indexOf(row) === i)
        .join("\n");
      statusEl.textContent = missing.length ? "Non ajoutées · " + missing.join(", ") : "";
      renderProxyGrid();
      showToast(
        `${matchedIds.size} carte${matchedIds.size > 1 ? "s" : ""} ajoutée${matchedIds.size > 1 ? "s" : ""} au panier d'impression${missing.length > 0 ? ` (${missing.length} hors catalogue)` : ""} !`,
        "success",
      );
    } else if (statusEl) {
      statusEl.textContent = `Aucune carte reconnue dans le catalogue DraftMaster (${missing.slice(0, 3).join(", ")}).`;
    }
  } finally {
    proxyState.importing = false;
    submit.disabled = false;
  }
}

function populateSourceSelect() {
  const select = document.getElementById("proxy-source-select");
  if (!select) return;
  if (!Object.hasOwn(CUBE_CONFIGS, proxyState.cube)) {
    // A guild cube withdrawn while the studio had it open.
    proxyState.cube = proxyState.sourceKey = Object.keys(CUBE_CONFIGS)[0];
  }
  const current = proxyState.sourceKey;
  select.innerHTML = "";
  for (const [key, cfg] of Object.entries(CUBE_CONFIGS)) {
    select.add(new Option("Maybeboard · " + cfg.name, "maybe:" + key));
  }
  select.add(new Option("Panier d’impression", "BASKET"));
  for (const cubeKey of Object.keys(CUBE_CONFIGS)) {
    const cfg = CUBE_CONFIGS[cubeKey];
    if (!cfg) continue;
    const opt = document.createElement("option");
    opt.value = cubeKey;
    opt.textContent = cfg.name;
    select.appendChild(opt);
  }
  const allOpt = document.createElement("option");
  allOpt.value = "ALL";
  allOpt.textContent = "Tout le catalogue DraftMaster";
  select.appendChild(allOpt);

  select.value = current;
}

function showBasket() {
  document.getElementById("proxy-color-filter").value = proxyState.colorFilter = "ALL";
  document.getElementById("proxy-status-filter").value = proxyState.statusFilter = "ALL";
  const select = document.getElementById("proxy-source-select");
  select.value = "BASKET";
  select.dispatchEvent(new Event("change"));
}
function bindProxyStudioEvents() {
  document.getElementById("proxy-set-search").addEventListener("input", renderPickerCandidates);
  document.getElementById("proxy-picker-add").onclick = () => {
    const card = proxyState.pickerCard;
    rememberCard(card);
    proxyState.perCardVariant.set(card.oracleId, proxyState.pickerSlot);
    proxyState.basket.set(card.oracleId, {
      quantity: proxyState.basket.get(card.oracleId)?.quantity || 1,
    });
    closeProxyPickerModal();
    renderProxyGrid();
  };
  const lookup = document.getElementById("proxy-lookup");
  const status = document.getElementById("proxy-lookup-status");
  lookup.onclick = async () => {
    const name = searchInput.value.trim();
    if (name.length < 2) {
      status.textContent = "Saisissez au moins deux caractères.";
      return;
    }
    lookup.disabled = true;
    status.textContent = "Recherche sur Scryfall…";
    try {
      const data = await (
        await fetch("/api/proxy-scans/lookup?name=" + encodeURIComponent(name))
      ).json();
      if (searchInput.value.trim() !== name) return;
      if (!data.ok) {
        status.textContent = data.error;
        return;
      }
      const card = libraryCards().get(data.card.oracleId) || data.card;
      rememberCard(card);
      searchInput.value = proxyState.searchQuery = card.name;
      status.textContent = "";
      renderProxyGrid();
      await openProxyPickerForCard(card);
    } catch {
      status.textContent = "Scryfall indisponible.";
    } finally {
      lookup.disabled = false;
    }
  };
  const sourceSelect = document.getElementById("proxy-source-select");
  sourceSelect?.addEventListener("change", (e) => {
    proxyState.sourceKey = e.target.value;
    const key = e.target.value.replace(/^maybe:/u, "");
    if (CUBE_CONFIGS[key]) {
      proxyState.cube = key;
      state.activeCubeKey = state.detailCubeKey = elements.cubeSelect.value = key;
      void refreshWorkshop(key).then(() => {
        if (key === proxyState.cube) renderProxyGrid();
      });
    }
    searchInput.value = proxyState.searchQuery = "";
    proxyState.visibleCount = PAGE_SIZE;
    renderProxyGrid();
  });

  const searchInput = document.getElementById("proxy-search-input");
  searchInput?.addEventListener("input", (e) => {
    status.textContent = "";
    proxyState.searchQuery = e.target.value;
    proxyState.visibleCount = PAGE_SIZE;
    renderProxyGrid();
  });

  const colorSelect = document.getElementById("proxy-color-filter");
  colorSelect?.addEventListener("change", (e) => {
    proxyState.colorFilter = e.target.value;
    proxyState.visibleCount = PAGE_SIZE;
    renderProxyGrid();
  });

  const statusSelect = document.getElementById("proxy-status-filter");
  statusSelect?.addEventListener("change", (e) => {
    proxyState.statusFilter = e.target.value;
    proxyState.visibleCount = PAGE_SIZE;
    renderProxyGrid();
  });

  // Global variant toggle (Classique vs Originale populaire)
  for (const kind of ["classic", "original"])
    document.getElementById("proxy-global-" + kind)?.addEventListener("click", () => {
      proxyState.perCardVariant.clear();
      setDefaultVariant(kind);
      renderProxyGrid();
    });
  document.getElementById("proxy-card-mode").onchange = (e) => {
    const card = proxyState.pickerCard;
    if (!card) return;
    if (e.target.value) proxyState.cardModes.set(card.oracleId, e.target.value);
    else proxyState.cardModes.delete(card.oracleId);
    renderPickerPreview();
    renderProxyGrid();
  };
  // Render mode selector (Hybride FR / Proxy FR uniforme / Scan brut)
  document.getElementById("proxy-render-mode-select")?.addEventListener("change", (e) => {
    proxyState.renderMode = e.target.value;
    renderProxyGrid();
    if (proxyState.pickerCard) renderPickerPreview();
  });

  // French engine: retextured real scan vs DraftMaster frame
  document.getElementById("proxy-fr-engine-select")?.addEventListener("change", (e) => {
    proxyState.frEngine = e.target.value === "frame" ? "frame" : "retext";
    renderProxyGrid();
    if (proxyState.pickerCard) renderPickerPreview();
  });

  // Export resolution (PNG, ZIP and print sheets)
  document.getElementById("proxy-export-dpi-select")?.addEventListener("change", (e) => {
    proxyState.exportScale = Number(e.target.value);
    updateBasketTray();
  });

  // Load more pagination
  document.getElementById("proxy-btn-load-more")?.addEventListener("click", () => {
    proxyState.visibleCount += PAGE_SIZE;
    renderProxyGrid();
  });

  // Deck import panel toggle
  document.getElementById("proxy-btn-toggle-import")?.addEventListener("click", () => {
    const panel = document.getElementById("proxy-deck-import-panel");
    if (panel) panel.hidden = !panel.hidden;
  });
  document
    .getElementById("proxy-btn-import-apply")
    ?.addEventListener("click", handleDeckImportSubmit);
  document.getElementById("proxy-btn-import-cancel")?.addEventListener("click", () => {
    const panel = document.getElementById("proxy-deck-import-panel");
    if (panel) panel.hidden = true;
  });

  // Basket bulk controls
  document.getElementById("proxy-btn-select-filtered")?.addEventListener("click", () => {
    const filtered = getFilteredCards();
    for (const card of filtered) {
      if (!card.printKey) selectForPrint(card);
    }
    renderProxyGrid();
    showToast(`${filtered.length} carte(s) sélectionnée(s) pour impression.`, "info");
  });

  document.getElementById("proxy-btn-clear-basket")?.addEventListener("click", () => {
    proxyState.basket.clear();
    proxyState.projectEntries.clear();
    proxyState.projectMode = false;
    proxyState.offsets = {};
    document.getElementById("project-status").textContent = "Panier réinitialisé.";
    document.getElementById("proxy-custom-section").hidden =
      !document.getElementById("proxy-custom-list").children.length;
    renderProxyGrid();
  });

  for (const [id, field] of [
    ["width", "paperWidthMm"],
    ["height", "paperHeightMm"],
  ]) {
    const input = document.getElementById("proxy-paper-" + id);
    input.onchange = () => {
      if (!input.value || !input.checkValidity()) {
        input.value = String(proxyState[field]);
        showToast("Format invalide · largeur 80–600 mm et hauteur 100–900 mm.", "error");
        return;
      }
      proxyState[field] = input.valueAsNumber;
      updateBasketTray();
    };
  }
  production(proxyState, renderProxyGrid, showToast);
  gallery = createGallery({
    state: proxyState,
    entryFor: getMergedEntry,
    activeFor: getActiveVariant,
    normalize,
    redraw: renderProxyGrid,
    details: openProxyPickerForCard,
    choose(card, variant) {
      const id = card.oracleId,
        entry = getMergedEntry(card);
      const slot = variant.scryfallId === entry.classic.scryfallId ? "classic" : "original";
      const local = (proxyState.localOverrides[id] ??= {});
      if (slot === "original") local.original = variant;
      else local.classic = variant;
      local.preferredSlot = slot;
      saveLocalOverrides();
      proxyState.perCardVariant.set(id, slot);
      renderProxyGrid();
    },
    add(card) {
      rememberCard(card);
      const id = card.oracleId;
      if (proxyState.basket.has(id)) {
        showBasket();
        return;
      }
      proxyState.basket.set(id, {
        quantity: 1,
      });
      renderProxyGrid();
    },
  });
  reportNight = night(
    proxyState,
    getMergedEntry,
    showBasket,
    openPrintSheetsPreview,
    needsReview,
    () => gallery.printed(getOrderedBasketSelections()),
  );
  projectsUI(proxyState, getOrderedBasketSelections, modeFor, showBasket);
  // Print options
  document.getElementById("proxy-opt-crop-marks")?.addEventListener("change", (e) => {
    proxyState.cropMarks = Boolean(e.target.checked);
  });
  document.getElementById("proxy-opt-gap")?.addEventListener("change", (e) => {
    proxyState.gapMm = e.target.checked ? 2 : 0;
    document.getElementById("print-gapMm").value = proxyState.gapMm;
    updateBasketTray();
  });
  document.getElementById("proxy-opt-page-format")?.addEventListener("change", (e) => {
    proxyState.pageFormat = e.target.value;
    document.getElementById("proxy-paper-dimensions").hidden = e.target.value !== "custom";
    updateBasketTray();
    const printBtn = document.getElementById("proxy-btn-print-sheets");
    if (printBtn) {
      printBtn.textContent = `🖨️ Planches ${e.target.selectedOptions[0].textContent} (PDF)`;
    }
  });
  document.getElementById("proxy-opt-bleed")?.addEventListener("change", (e) => {
    const value = Number(e.target.value);
    proxyState.bleedMm = value === 1 || value === 2 ? value : 0;
    document.getElementById("print-bleedMm").value = proxyState.bleedMm;
    updateBasketTray();
  });
  document.getElementById("proxy-opt-duplex")?.addEventListener("change", (e) => {
    proxyState.duplex = Boolean(e.target.checked);
    syncCardBack(proxyState);
    updateBasketTray();
  });
  const backFile = document.getElementById("proxy-card-back-file");
  document.getElementById("proxy-card-back-choose").onclick = () => backFile.click();
  document.getElementById("proxy-opt-card-back").addEventListener("change", (e) => {
    proxyState.cardBack = e.target.value;
    syncCardBack(proxyState);
    updateBasketTray();
  });
  backFile.addEventListener("change", async () => {
    const file = backFile.files?.[0];
    backFile.value = "";
    if (!file) return;
    try {
      await loadBlobImage(file);
      await saveCardBack(file);
      showToast("Dos enregistré dans ce navigateur.", "success");
    } catch {
      showToast("Image du dos illisible : utilisez PNG, JPEG, WebP ou AVIF.", "error");
    }
  });
  document.getElementById("proxy-opt-card-guides").addEventListener("change", (e) => {
    proxyState.cardGuides = e.target.value;
  });
  document.getElementById("proxy-opt-guide-color").addEventListener("input", (e) => {
    proxyState.guideColor = e.target.value;
  });
  document.getElementById("proxy-opt-lossless-pdf").addEventListener("change", (e) => {
    proxyState.losslessPdf = e.target.checked;
  });
  document.getElementById("proxy-opt-back-faces")?.addEventListener("change", (e) => {
    proxyState.includeBackFaces = Boolean(e.target.checked);
    updateBasketTray();
  });

  // Primary Exports
  document.getElementById("proxy-btn-print-sheets")?.addEventListener("click", () => {
    void openPrintSheetsPreview();
  });
  document.getElementById("proxy-btn-download-zip")?.addEventListener("click", () => {
    void downloadSelectedZip();
  });

  // Print Modal actions
  document
    .getElementById("proxy-print-close-btn")
    ?.addEventListener("click", closePrintSheetsPreview);
  document.getElementById("proxy-print-modal")?.addEventListener("click", (e) => {
    if (e.target.id === "proxy-print-modal") closePrintSheetsPreview();
  });
  document.getElementById("proxy-btn-trigger-print")?.addEventListener("click", () => {
    window.print();
  });

  // Print Picker & FR Editor Modal events
  document
    .getElementById("proxy-picker-close-btn")
    ?.addEventListener("click", closeProxyPickerModal);
  document.getElementById("proxy-picker-modal")?.addEventListener("click", (e) => {
    if (e.target.id === "proxy-picker-modal") closeProxyPickerModal();
  });
  document.getElementById("proxy-picker-tab-prints")?.addEventListener("click", () => {
    switchPickerTab("prints");
  });
  document.getElementById("proxy-picker-tab-french")?.addEventListener("click", () => {
    switchPickerTab("french");
  });
  document.getElementById("proxy-picker-slot-classic")?.addEventListener("click", () => {
    proxyState.pickerSlot = "classic";
    renderPickerPreview();
  });
  document.getElementById("proxy-picker-slot-original")?.addEventListener("click", () => {
    const card = proxyState.pickerCard;
    if (!card) return;
    const entry = getMergedEntry(card);
    if (!entry.original) {
      showToast("Choisissez une impression ci-contre en cliquant sur « Originale ».", "info");
      return;
    }
    proxyState.pickerSlot = "original";
    renderPickerPreview();
  });
  document.getElementById("proxy-picker-download-btn")?.addEventListener("click", () => {
    const card = proxyState.pickerCard;
    if (!card) return;
    const entry = getMergedEntry(card);
    const variant =
      proxyState.pickerSlot === "original" && entry.original ? entry.original : entry.classic;
    void downloadSingleCardPng(card, entry, proxyState.pickerSlot, variant);
  });
  document.getElementById("proxy-picker-filter-select")?.addEventListener("change", (e) => {
    proxyState.pickerFilter = e.target.value;
    renderPickerCandidates();
  });

  const translate = document.getElementById("proxy-translate");
  translate.onclick = async () => {
    const card = proxyState.pickerCard;
    if (
      !card ||
      !window.confirm(
        "Envoyer le nom, le type et les règles Oracle à l’IA (DeepSeek, ou Gemini en secours) pour proposer une traduction française ? L’appel API peut être facturé.",
      )
    )
      return;
    const status = document.getElementById("proxy-translation-status");
    const fields = ["name", "type", "rules"].map((id) =>
      document.getElementById("proxy-fr-" + id + "-input"),
    );
    const before = fields.map((field) => field.value);
    const version = previewRevision;
    translate.disabled = true;
    status.textContent = "Traduction en cours…";
    try {
      const data = await (
        await fetch("/api/proxy-scans/translate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ oracleId: card.oracleId, scryfallId: card.scryfallId }),
        })
      ).json();
      if (proxyState.pickerCard !== card) return;
      if (!data.ok) throw new Error(data.error);
      if (version !== previewRevision || fields.some((field, i) => field.value !== before[i]))
        throw new Error("Édition modifiée entre-temps. Vos saisies sont conservées.");
      const { name, typeLine, rulesText } = data.french;
      [fields[0].value, fields[1].value, fields[2].value] = [name, typeLine, rulesText];
      document.getElementById("proxy-original-text").open = true;
      status.textContent =
        "Proposition de l’IA, non officielle. Relisez le texte, puis enregistrez pour l’appliquer.";
    } catch (error) {
      if (proxyState.pickerCard === card) status.textContent = error.message;
    } finally {
      translate.disabled = false;
    }
  };

  // French Text Editor live save
  document.getElementById("proxy-fr-save-btn")?.addEventListener("click", async () => {
    const card = proxyState.pickerCard;
    if (!card) return;
    const share = document.getElementById("proxy-share-french").checked;
    const nameVal = document.getElementById("proxy-fr-name-input")?.value.trim() || card.name;
    const typeVal = document.getElementById("proxy-fr-type-input")?.value.trim() || "";
    const rulesVal = document.getElementById("proxy-fr-rules-input")?.value || "";
    const flavorVal = document.getElementById("proxy-fr-flavor-input")?.value.trim() || "";

    const currentOverride = proxyState.localOverrides[card.oracleId] || {};
    const entry = getMergedEntry(card);
    proxyState.cardModes.set(card.oracleId, "hybrid");
    const nextFrench = {
      ...entry.french,
      name: nameVal,
      typeLine: typeVal,
      rulesText: rulesVal,
      flavorText: flavorVal,
      source: "custom",
    };

    proxyState.localOverrides[card.oracleId] = {
      ...currentOverride,
      french: nextFrench,
    };
    saveLocalOverrides();
    clearProxyRenderCache();
    renderPickerPreview();
    renderProxyGrid();
    populateFrenchEditor(card);

    if (!share) {
      document.getElementById("proxy-translation-status").textContent =
        "Texte enregistré dans ce navigateur.";
      return;
    }
    const selected =
      proxyState.pickerSlot === "original" && entry.original ? entry.original : entry.classic;
    const shared = await shareTranslation(
      renderParams(card, { ...entry, french: nextFrench }, selected),
      nextFrench,
    ).then(
      () => true,
      () => false,
    );
    if (proxyState.pickerCard !== card) return;
    if (shared) renderPickerPreview();
    document.getElementById("proxy-translation-status").textContent = shared
      ? "Texte partagé avec la guilde."
      : "Texte enregistré localement. Échec du partage.";
  });

  document.getElementById("proxy-fr-reset-btn")?.addEventListener("click", () => {
    const card = proxyState.pickerCard;
    if (!card) return;
    if (proxyState.localOverrides[card.oracleId]?.french) {
      delete proxyState.localOverrides[card.oracleId].french;
      saveLocalOverrides();
    }
    clearProxyRenderCache();
    populateFrenchEditor(card);
    renderPickerPreview();
    renderProxyGrid();
    showToast("Texte français réinitialisé aux données officielles.", "info");
  });
}

export async function initProxyStudioView(preferredCubeKey = null) {
  const list = takePrintList(),
    queued = takePrintCard();
  if (!proxyState.initialized) {
    proxyState.localOverrides = loadLocalOverrides();
    for (const [id, pref] of Object.entries(proxyState.localOverrides)) {
      if (["classic", "original"].includes(pref?.preferredSlot))
        proxyState.perCardVariant.set(id, pref.preferredSlot);
    }
    const saved = loadSavedBasket();
    const params = new URLSearchParams(location.search);
    const requested = params.get("cube");
    proxyState.cube = Object.hasOwn(CUBE_CONFIGS, requested)
      ? requested
      : (proxyState.projectMode && Object.hasOwn(CUBE_CONFIGS, saved.cube) && saved.cube) ||
        preferredCubeKey ||
        state.activeCubeKey ||
        "titou_tribal";
    proxyState.sourceKey = "maybe:" + proxyState.cube;
    document.getElementById("proxy-search-input").value = proxyState.searchQuery =
      params.get("card") || "";
    populateSourceSelect();
    bindProxyStudioEvents();
    window.addEventListener("draftmaster-cubes-change", populateSourceSelect);
    proxyState.initialized = true;
    void initCustomCardsUi({ onLibraryChange: updateBasketTray, notify: showToast }).then(() => {
      // A shared project prints its frozen images only.
      if (proxyState.projectMode) document.getElementById("proxy-custom-section").hidden = true;
    });
  } else if (preferredCubeKey && (list || queued || proxyState.sourceKey !== "DECK")) {
    if (proxyState.cube !== preferredCubeKey)
      document.getElementById("proxy-search-input").value = proxyState.searchQuery = "";
    proxyState.cube = preferredCubeKey;
    proxyState.sourceKey = "maybe:" + preferredCubeKey;
    const select = document.getElementById("proxy-source-select");
    if (select) select.value = proxyState.sourceKey;
  }

  await Promise.all([ensureProxyCatalogLoaded(), refreshWorkshop(proxyState.cube)]);
  renderProxyGrid();
  const url = new URL(location.href);
  const requestedEdition=url.searchParams.get("edition");
  let exact=queued;
  if(requestedEdition&&!queued){
    const activeList = workshop(proxyState.cube);
    const ref = [...(activeList?.cards || []), ...(activeList?.maybes || []), ...myCards(proxyState.cube)].find(
      c => c.scryfallId === requestedEdition && c.oracleId === url.searchParams.get("print"),
    );
    url.searchParams.delete("edition");
    url.searchParams.delete("print");
    history.replaceState(history.state,"",url);
    if(!ref){showToast("Cette édition ne figure plus dans la liste partagée.","error");return;}
    exact={...ref,workshopPrint:ref.scryfallId,slug:ref.oracleId};
  }
  if(exact?.copies || exact?.workshopPrint){
    if(list){
      document.getElementById("proxy-deck-import-textarea").value=list;
      await handleDeckImportSubmit();
    }
    const library = libraryCards();
    for (const copy of exact.copies || [exact]) {
      // Drafted copies only carry their edition: the library knows the card's text and colours.
      const given = Object.fromEntries(Object.entries(copy).filter(([, value]) => value != null));
      const card = { ...library.get(copy.oracleId), ...given };
      card.slug ??= card.oracleId;
      const printKey = "print-" + card.workshopPrint;
      const quantity=(proxyState.basket.get(printKey)?.quantity||0)+1;
      proxyState.basket.set(printKey,{card:{...card,printKey},quantity:Math.min(500,quantity)});
    }
    showBasket();
    return;
  }
  if (queued) rememberCard(queued);
  if (list) {
    document.getElementById("proxy-deck-import-panel").hidden = false;
    document.getElementById("proxy-deck-import-textarea").value = list;
    await handleDeckImportSubmit();
  }
  const printId = queued?.oracleId || url.searchParams.get("print");
  if (printId) {
    url.searchParams.delete("print");
    history.replaceState(history.state, "", url);
    const card = libraryCards().get(printId);
    if (card) {
      if (!proxyState.basket.has(printId))
        proxyState.basket.set(printId, {
          quantity: 1,
        });
      showBasket();
    }
  }
  const swapId = url.searchParams.get("swap");
  if (swapId) {
    url.searchParams.delete("swap");
    history.replaceState(history.state, "", url);
    const card = maybeCards(proxyState.cube).find(c => c.oracleId === swapId) || libraryCards().get(swapId);
    if (card && !inWorkshop(card, proxyState.cube)) workshopUI.swap(proxyState.cube, card);
  }
}

// Keep elements import referenced cleanly for future hooks
void elements;

import { initAdminView } from "./admin.js";
import { initHomeView, refreshOpeningPick } from "./home-view.js";
import { refreshDailyPick, showDailyPick } from "./pick-view.js";
import { stopVoices } from "./pro-voices-view.js";
import { refreshMatches, showMatches } from "./matches-view.js";
import { refreshQuiz, showQuiz } from "./quiz-view.js";
import { elements, hydrateCardFromFrenchCache, state, withPublishedPrint } from "./app-state.js";
import { hideCardPopover, renderMatrix, stepCard } from "./card-explorer.js";
import { writeCardLanguage } from "./card-language.js";
import {
  closeModal,
  openCardModal,
  updateModalCardText,
  updateModalComparisonCardNames,
} from "./card-modal.js";
import { CUBE_CONFIGS } from "./cube-config.js";
import { initGuildCubes, loadGuildCubes } from "./guild-cubes.js";
import { renderCubesPage, selectCube } from "./cubes-view.js";
import { loadAndRenderLeaderboard, openDeckReviewModal } from "./records-view.js";
import { openDeckShowcaseModal } from "./deck-showcase.js";
import { refreshWorkshop } from "./cube-workshop.js";
import { queuePrintCard } from "./proxy-transfer.js";
import { initProxyStudioView } from "./proxy-studio.js";

function syncLanguageControls() {
  const isFr = state.cardLanguage === "FR";
  [elements.globalLangFr, elements.langChipFr, elements.langBtnFr].forEach((button) => {
    button?.classList.toggle("active", isFr);
    button?.setAttribute("aria-pressed", String(isFr));
  });
  [elements.globalLangEn, elements.langChipEn, elements.langBtnEn].forEach((button) => {
    button?.classList.toggle("active", !isFr);
    button?.setAttribute("aria-pressed", String(!isFr));
  });
}

function setGlobalCardLanguage(language) {
  state.cardLanguage = writeCardLanguage(language);
  window.dispatchEvent(new Event("draftmaster:card-language-change"));
  syncLanguageControls();
  hideCardPopover();
  renderMatrix();
  refreshOpeningPick();
  refreshDailyPick();
  refreshQuiz();
  refreshMatches();
  if (state.selectedDeckReview && elements.deckReviewBackdrop?.classList.contains("is-open")) {
    openDeckReviewModal(state.selectedDeckReview);
  }
  if (state.selectedCard && elements.modalBackdrop?.classList.contains("is-open")) {
    updateModalCardText(state.selectedCard);
    updateModalComparisonCardNames(state.selectedCardComparison, state.selectedCard);
  }
}

// Initialize Application
async function initApp() {
  if (elements.cubeSelect) {
    elements.cubeSelect.value = state.activeCubeKey;
  }
  syncLanguageControls();
  setupEventListeners();
  initAuthControls();
  await loadGuildCubes();
  await loadData();
  initGuildCubes(navigateTo);
  initHomeView(navigateTo);
  // The router renders the requested view. Avoid building two hidden card lists at startup.
  initRouter();
  openSharedDeck();
}

async function initAuthControls() {
  const btnLogout = document.getElementById("nav-btn-logout");
  const btnLogoutMobile = document.getElementById("mobile-nav-logout");

  async function handleLogout() {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      window.location.reload();
    }
  }

  btnLogout?.addEventListener("click", handleLogout);
  btnLogoutMobile?.addEventListener("click", handleLogout);

  try {
    const res = await fetch("/api/auth/status");
    if (res.ok) {
      const data = await res.json();
      if (data.protectionEnabled && data.authenticated) {
        elements.navBtnAdmin.hidden = false;
        elements.mobileNavAdmin.hidden = false;
        if (btnLogout) btnLogout.style.display = "inline-flex";
        if (btnLogoutMobile) btnLogoutMobile.style.display = "flex";
      }
    }
  } catch {
    // Mode hors-ligne ou test
  }
}

function openSharedDeck() {
  const urlParams = new URLSearchParams(window.location.search);
  const deckParam = urlParams.get("deck");
  if (deckParam) {
    fetch(`/api/deck/${encodeURIComponent(deckParam)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.ok && data.deck) {
          openDeckShowcaseModal(data.deck);
        }
      })
      .catch((err) => console.warn("Erreur ouverture deck partagé :", err));
  }
}

const routes = {
  home: "/",
  cards: "/cards",
  cubes: "/cubes",
  bots: "/bots",
  records: "/records",
  admin: "/admin",
  pick: "/pick",
  quiz: "/quiz",
  matches: "/matchs",
  proxies: "/proxies",
};

function routeFromLocation() {
  const { pathname, hash } = window.location;
  const anchor = hash.toLowerCase().replace(/^#\/?/, "/");
  const legacy = /^\/(draft|multi|tournaments|deck-lab)(?:\/|[?]|$)/i;
  if (legacy.test(pathname) || legacy.test(anchor)) {
    window.history.replaceState({ view: "home" }, "", "/");
    return "home";
  }
  return (
    Object.keys(routes).find((key) => key !== "home" && [pathname, anchor].includes(routes[key])) ??
    "home"
  );
}

export function navigateTo(viewName, cubeKey = null) {
  if (cubeKey) {
    state.activeCubeKey = cubeKey;
    state.detailCubeKey = cubeKey;
    if (elements.cubeSelect) elements.cubeSelect.value = cubeKey;
  }

  stopVoices();
  state.currentView = viewName;

  // Header active tabs (Desktop)
  elements.navBtnCubes?.classList.toggle("active", viewName === "cubes");
  elements.navBtnCards?.classList.toggle("active", viewName === "cards");
  elements.navBtnBots?.classList.toggle("active", viewName === "bots");
  elements.navBtnAdmin?.classList.toggle("active", viewName === "admin");
  elements.mobileNavAdmin?.classList.toggle("active", viewName === "admin");
  elements.mobileNavHome?.classList.toggle("active", viewName === "home");
  elements.navBtnRecords?.classList.toggle("active", viewName === "records");
  elements.navBtnPick?.classList.toggle("active", viewName === "pick");
  elements.navBtnQuiz?.classList.toggle("active", viewName === "quiz");
  elements.navBtnMatches?.classList.toggle("active", viewName === "matches");
  elements.navBtnProxies?.classList.toggle("active", viewName === "proxies");

  // Header active tabs (Mobile Drawer)
  elements.mobileNavCubes?.classList.toggle("active", viewName === "cubes");
  elements.mobileNavCards?.classList.toggle("active", viewName === "cards");
  elements.mobileNavBots?.classList.toggle("active", viewName === "bots");
  elements.mobileNavRecords?.classList.toggle("active", viewName === "records");
  elements.mobileNavPick?.classList.toggle("active", viewName === "pick");
  elements.mobileNavQuiz?.classList.toggle("active", viewName === "quiz");
  elements.mobileNavMatches?.classList.toggle("active", viewName === "matches");
  elements.mobileNavProxies?.classList.toggle("active", viewName === "proxies");

  // Show/Hide Views
  if (elements.viewHome) {
    elements.viewHome.hidden = viewName !== "home";
    elements.viewHome.style.display = viewName === "home" ? "block" : "none";
  }
  if (elements.viewCubes) {
    elements.viewCubes.hidden = viewName !== "cubes";
    elements.viewCubes.style.display = viewName === "cubes" ? "block" : "none";
  }
  if (elements.viewCards) {
    elements.viewCards.hidden = viewName !== "cards";
    elements.viewCards.style.display = viewName === "cards" ? "block" : "none";
  }
  if (elements.viewBots) {
    elements.viewBots.hidden = viewName !== "bots";
    elements.viewBots.style.display = viewName === "bots" ? "block" : "none";
  }
  if (elements.viewRecords) {
    elements.viewRecords.hidden = viewName !== "records";
    elements.viewRecords.style.display = viewName === "records" ? "block" : "none";
  }
  if (elements.viewAdmin) {
    elements.viewAdmin.hidden = viewName !== "admin";
    elements.viewAdmin.style.display = viewName === "admin" ? "block" : "none";
  }
  if (elements.viewPick) {
    elements.viewPick.hidden = viewName !== "pick";
    elements.viewPick.style.display = viewName === "pick" ? "block" : "none";
  }
  if (elements.viewQuiz) {
    elements.viewQuiz.hidden = viewName !== "quiz";
    elements.viewQuiz.style.display = viewName === "quiz" ? "block" : "none";
  }
  if (elements.viewMatches) {
    elements.viewMatches.hidden = viewName !== "matches";
    elements.viewMatches.style.display = viewName === "matches" ? "block" : "none";
  }
  if (elements.viewProxies) {
    elements.viewProxies.hidden = viewName !== "proxies";
    elements.viewProxies.style.display = viewName === "proxies" ? "block" : "none";
  }

  const targetPath = routes[viewName] ?? "/";
  if (window.location.pathname !== targetPath) {
    window.history.pushState({ view: viewName, cube: cubeKey }, "", targetPath);
  }

  if (viewName === "cubes") {
    renderCubesPage();
  } else if (viewName === "cards") {
    renderMatrix();
    void refreshWorkshop(state.activeCubeKey).then(() => renderMatrix());
  } else if (viewName === "records") {
    loadAndRenderLeaderboard();
  } else if (viewName === "admin") {
    initAdminView();
  } else if (viewName === "pick") {
    void showDailyPick();
  } else if (viewName === "quiz") {
    showQuiz();
  } else if (viewName === "matches") {
    void showMatches();
  } else if (viewName === "proxies") {
    void initProxyStudioView(state.activeCubeKey);
  }

  window.scrollTo({ top: 0, behavior: "smooth" });
}

function initRouter() {
  window.addEventListener("draftmaster-print-card", (event) => {
    queuePrintCard(event.detail);
    navigateTo("proxies");
  });
  window.addEventListener("draftmaster-print", (event) =>
    navigateTo("proxies", Object.hasOwn(CUBE_CONFIGS, event.detail) ? event.detail : null),
  );
  navigateTo(routeFromLocation(), state.activeCubeKey);
  window.addEventListener("popstate", () => navigateTo(routeFromLocation()));
}

/** The menu leads to the list, even from an open game. */
function openMyMatches() {
  if (window.location.pathname === "/matchs" && window.location.search)
    window.history.pushState(null, "", "/matchs");
  navigateTo("matches");
}

// Mobile Navigation Drawer Helpers
function toggleMobileNav(forceOpen = null) {
  if (!elements.mobileNavDrawer) return;
  const isCurrentlyOpen = elements.mobileMenuBtn?.classList.contains("open");
  const shouldOpen = forceOpen !== null ? forceOpen : !isCurrentlyOpen;

  elements.mobileMenuBtn?.classList.toggle("open", shouldOpen);
  elements.mobileMenuBtn?.setAttribute("aria-expanded", String(shouldOpen));
  elements.mobileNavDrawer.hidden = !shouldOpen;
  if (elements.mobileNavBackdrop) {
    elements.mobileNavBackdrop.hidden = !shouldOpen;
  }
}

function closeMobileNav() {
  toggleMobileNav(false);
}

// Event Listeners Setup
function setupEventListeners() {
  // SPA Navigation handlers (Desktop)
  elements.brandHomeBtn?.addEventListener("click", () => navigateTo("home"));
  elements.brandHomeBtn?.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    navigateTo("home");
  });
  elements.navBtnCubes?.addEventListener("click", () => navigateTo("cubes"));
  elements.navBtnCards?.addEventListener("click", () => navigateTo("cards"));
  elements.navBtnBots?.addEventListener("click", () => navigateTo("bots"));
  elements.navBtnAdmin?.addEventListener("click", () => navigateTo("admin"));
  elements.mobileNavAdmin?.addEventListener("click", () => {
    navigateTo("admin");
    closeMobileNav();
  });
  elements.mobileNavHome?.addEventListener("click", () => {
    navigateTo("home");
    closeMobileNav();
  });
  elements.navBtnRecords?.addEventListener("click", () => navigateTo("records"));
  elements.navBtnPick?.addEventListener("click", () => navigateTo("pick"));
  elements.navBtnQuiz?.addEventListener("click", () => navigateTo("quiz"));
  elements.navBtnMatches?.addEventListener("click", openMyMatches);
  elements.navBtnProxies?.addEventListener("click", () => navigateTo("proxies"));

  // SPA Navigation handlers (Mobile Drawer)
  elements.mobileMenuBtn?.addEventListener("click", () => toggleMobileNav());
  elements.mobileNavBackdrop?.addEventListener("click", () => closeMobileNav());
  elements.mobileNavCubes?.addEventListener("click", () => {
    navigateTo("cubes");
    closeMobileNav();
  });
  elements.mobileNavCards?.addEventListener("click", () => {
    navigateTo("cards");
    closeMobileNav();
  });
  elements.mobileNavBots?.addEventListener("click", () => {
    navigateTo("bots");
    closeMobileNav();
  });
  elements.mobileNavRecords?.addEventListener("click", () => {
    navigateTo("records");
    closeMobileNav();
  });
  elements.mobileNavPick?.addEventListener("click", () => {
    navigateTo("pick");
    closeMobileNav();
  });
  elements.mobileNavMatches?.addEventListener("click", () => {
    openMyMatches();
    closeMobileNav();
  });
  elements.mobileNavQuiz?.addEventListener("click", () => {
    navigateTo("quiz");
    closeMobileNav();
  });
  elements.mobileNavProxies?.addEventListener("click", () => {
    navigateTo("proxies");
    closeMobileNav();
  });

  // Close mobile drawer on Escape key
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeMobileNav();
    }
  });

  elements.deckReviewCloseBtn?.addEventListener("click", () => {
    if (elements.deckReviewBackdrop) {
      elements.deckReviewBackdrop.classList.remove("is-open");
      elements.deckReviewBackdrop.hidden = true;
    }
  });
  elements.deckReviewBackdrop?.addEventListener("click", (e) => {
    if (e.target === elements.deckReviewBackdrop) {
      elements.deckReviewBackdrop.classList.remove("is-open");
      elements.deckReviewBackdrop.hidden = true;
    }
  });

  // Bots Filters (Style & Level)
  let activeBotStyle = "ALL";
  let activeBotLevel = "ALL";

  function applyBotFilters() {
    const cards = document.querySelectorAll(".bot-card");
    cards.forEach((card) => {
      const cardStyle = card.dataset.style;
      const cardLevel = card.dataset.level;

      const matchesStyle = activeBotStyle === "ALL" || cardStyle === activeBotStyle;
      const matchesLevel = activeBotLevel === "ALL" || cardLevel === activeBotLevel;

      if (matchesStyle && matchesLevel) {
        card.style.display = "flex";
      } else {
        card.style.display = "none";
      }
    });
  }

  document.querySelectorAll("#bots-style-filter .bot-filter-btn").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      document
        .querySelectorAll("#bots-style-filter .bot-filter-btn")
        .forEach((b) => b.classList.remove("active"));
      e.currentTarget.classList.add("active");
      activeBotStyle = e.currentTarget.dataset.style;
      applyBotFilters();
    });
  });

  document.querySelectorAll("#bots-level-filter .bot-filter-btn").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      document
        .querySelectorAll("#bots-level-filter .bot-filter-btn")
        .forEach((b) => b.classList.remove("active"));
      e.currentTarget.classList.add("active");
      activeBotLevel = e.currentTarget.dataset.level;
      applyBotFilters();
    });
  });

  // Signature card chip click -> go to cards view with search query
  document.querySelectorAll(".sig-card-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      const cardName = chip.dataset.search || chip.textContent.trim();
      navigateTo("cards");
      if (elements.cardSearchInput) {
        elements.cardSearchInput.value = cardName;
        state.searchQuery = cardName.toLowerCase();
        renderMatrix();
      }
    });
  });

  // Home cube teaser clicks
  document.querySelectorAll(".btn-explore-cube").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      const targetCube = e.currentTarget.dataset.cubeTarget;
      navigateTo("cubes", targetCube);
    });
  });

  // The detail panel replaces its button whenever the selected cube changes.
  elements.cubeDetailPanel?.addEventListener("click", (event) => {
    const button = event.target.closest("#btn-open-cube-matrix");
    if (button) navigateTo("cards", button.dataset.cubeTarget);
  });

  // Cube covers at the top of the page
  document.querySelectorAll(".cube-cover").forEach((cover) => {
    cover.addEventListener("click", () => selectCube(cover.dataset.coverCube));
  });

  // Comparison table tab clicks & mobile card deep-dive triggers
  document.querySelectorAll(".btn-select-cube-tab").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      const targetCube = e.currentTarget.dataset.tabCube;
      if (targetCube) {
        selectCube(targetCube);
      }
      if (e.currentTarget.classList.contains("btn-mobile-card-action")) {
        elements.cubeDetailPanel?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });
  });

  // Cubes Mobile Mode Toggle (Cards vs Table)
  elements.btnCubesModeCards?.addEventListener("click", () => {
    elements.btnCubesModeCards?.classList.add("active");
    elements.btnCubesModeTable?.classList.remove("active");
    elements.viewCubes?.classList.remove("table-mode");
  });
  elements.btnCubesModeTable?.addEventListener("click", () => {
    elements.btnCubesModeTable?.classList.add("active");
    elements.btnCubesModeCards?.classList.remove("active");
    elements.viewCubes?.classList.add("table-mode");
  });

  // Mobile Cube Selector Pills
  document.querySelectorAll(".cube-pill").forEach((pill) => {
    pill.addEventListener("click", (e) => {
      const targetCube = e.currentTarget.dataset.pillCube;
      if (targetCube) {
        selectCube(targetCube);
      }
    });
  });

  // Cube selector change in matrix controls
  elements.cubeSelect.addEventListener("change", (e) => {
    state.activeCubeKey = e.target.value;
    state.detailCubeKey = e.target.value;
    state.maybeboardSectionFilter = "ALL";
    state.selectedTribe = "ALL";
    renderMatrix();
    void refreshWorkshop(state.activeCubeKey).then(() => renderMatrix());
  });

  // Filter controls
  elements.typeSelect.addEventListener("change", (e) => {
    state.selectedType = e.target.value;
    renderMatrix();
  });

  function bindChoices(group, field, selected) {
    group.addEventListener("click", (event) => {
      const value = event.target.closest("button")?.dataset[field];
      if (!value) return;
      if (value === "ALL") selected.clear();
      else if (!selected.delete(value)) selected.add(value);
      renderMatrix();
    });
  }
  bindChoices(elements.cmcChipsGroup, "cmc", state.selectedCosts);
  bindChoices(document.getElementById("rarity-chips"), "rarity", state.selectedRarities);

  elements.cardSearchInput.addEventListener("input", (e) => {
    state.searchQuery = e.target.value.toLowerCase().trim();
    renderMatrix();
  });

  elements.sharedFilterBtn.addEventListener("click", () => {
    state.onlyShared = !state.onlyShared;
    elements.sharedFilterBtn.classList.toggle("active", state.onlyShared);
    renderMatrix();
  });

  elements.upgradeFilterBtn?.addEventListener("click", () => {
    if (state.cardsViewMode !== "cube") {
      state.cardsViewMode = "cube";
      elements.btnViewCubeCards?.classList.add("active");
      elements.btnViewMaybeboard?.classList.remove("active");
    }
    state.onlyUpgrades = !state.onlyUpgrades;
    elements.upgradeFilterBtn.classList.toggle("active", state.onlyUpgrades);
    renderMatrix();
  });

  elements.btnViewCubeCards?.addEventListener("click", () => {
    state.cardsViewMode = "cube";
    elements.btnViewCubeCards.classList.add("active");
    elements.btnViewMaybeboard?.classList.remove("active");
    renderMatrix();
  });

  elements.btnViewMaybeboard?.addEventListener("click", () => {
    state.cardsViewMode = "maybeboard";
    if (state.onlyUpgrades) {
      state.onlyUpgrades = false;
      elements.upgradeFilterBtn?.classList.remove("active");
    }
    elements.btnViewMaybeboard.classList.add("active");
    elements.btnViewCubeCards?.classList.remove("active");
    renderMatrix();
  });

  elements.modalSynergiesGrid.addEventListener("click", (event) => {
    const partner = event.target.closest(".synergy-card")?.dataset.partnerName;
    if (!partner) return;
    closeModal();
    elements.cardSearchInput.value = partner;
    state.searchQuery = partner.toLowerCase();
    renderMatrix();
  });

  elements.modalKryptonitesGrid?.addEventListener("click", (event) => {
    const partner = event.target.closest(".synergy-card")?.dataset.partnerName;
    if (!partner) return;
    closeModal();
    elements.cardSearchInput.value = partner;
    state.searchQuery = partner.toLowerCase();
    renderMatrix();
  });

  elements.modalCrossCubeCards.addEventListener("click", (event) => {
    const cubeKey = event.target.closest(".cross-cube-card")?.dataset.cubeTarget;
    const card = state.selectedCard;
    if (!cubeKey || !card) return;
    elements.cubeSelect.value = cubeKey;
    state.activeCubeKey = cubeKey;
    renderMatrix();
    const base = state.cards.find((item) => item.oracleId === card.oracleId) ?? card;
    openCardModal(withPublishedPrint(base, cubeKey));
    void refreshWorkshop(cubeKey).then(() => renderMatrix());
  });

  // Modal close handlers
  elements.modalCloseBtn.addEventListener("click", closeModal);
  document.getElementById("modal-prev-card").addEventListener("click", () => stepCard(-1));
  document.getElementById("modal-next-card").addEventListener("click", () => stepCard(1));
  elements.modalBackdrop.addEventListener("click", (e) => {
    if (e.target === elements.modalBackdrop) closeModal();
  });

  document.addEventListener("keydown", (e) => {
    if (!elements.modalBackdrop.classList.contains("is-open")) {
      // The enlarged card closes first, then the deck beneath it.
      if (e.key === "Escape") {
        for (const id of ["deck-showcase-modal", "deck-review-backdrop"]) {
          const deck = document.getElementById(id);
          if (deck) {
            deck.classList.remove("is-open");
            deck.hidden = true;
          }
        }
      }
      return;
    }
    if (e.key === "Escape") closeModal();
    if (e.key === "ArrowLeft") stepCard(-1);
    if (e.key === "ArrowRight") stepCard(1);
  });

  // Every language control updates the same persisted application-wide preference.
  elements.globalLangFr?.addEventListener("click", () => setGlobalCardLanguage("FR"));
  elements.globalLangEn?.addEventListener("click", () => setGlobalCardLanguage("EN"));

  if (elements.langChipFr) {
    elements.langChipFr.addEventListener("click", () => setGlobalCardLanguage("FR"));
  }

  if (elements.langChipEn) {
    elements.langChipEn.addEventListener("click", () => setGlobalCardLanguage("EN"));
  }

  // Modal Language Switchers
  if (elements.langBtnFr) {
    elements.langBtnFr.addEventListener("click", () => setGlobalCardLanguage("FR"));
  }

  if (elements.langBtnEn) {
    elements.langBtnEn.addEventListener("click", () => setGlobalCardLanguage("EN"));
  }
}

// Load Cube Metadata & Master Catalog Data
async function loadData() {
  try {
    const metaFetches = Object.values(CUBE_CONFIGS).map(async (cfg) => {
      try {
        const res = await fetch(cfg.metaPath);
        if (!res.ok) return;
        const meta = await res.json();
        state.cubesMeta[cfg.key] = meta;
        if (cfg.publishedPrints) {
          const version = meta.activeSnapshotId.split("@")[1];
          const response = await fetch(`/data/cubes/${cfg.key}/${version}.json`);
          const snapshot = await response.json();
          state.publishedPrints[cfg.key] = new Map(
            snapshot.cards.map((card) => [card.oracleId, card]),
          );
        }
      } catch (err) {
        console.warn(`Failed loading meta for ${cfg.key}:`, err);
      }
    });

    const cardsFetch = (async () => {
      try {
        const cardsRes = await fetch("/data/cards/master-cards.json");
        if (cardsRes.ok) {
          const data = await cardsRes.json();
          state.cards = Object.values(data.cards || {});
          state.cards.forEach(hydrateCardFromFrenchCache);
        }
      } catch (err) {
        console.warn("Failed loading master cards:", err);
      }
    })();

    const suggestionsFetches = Object.values(CUBE_CONFIGS).map(async (cfg) => {
      try {
        const res = await fetch(`/data/cubes/${cfg.key}/cube-suggestions.json`);
        if (res.ok) state.cubesSuggestions[cfg.key] = await res.json();
      } catch (err) {
        console.warn(`Failed loading suggestions for ${cfg.key}:`, err);
      }
    });

    await Promise.all([...metaFetches, ...suggestionsFetches, cardsFetch]);
  } catch (err) {
    console.warn("Network load failed; fallback to local data structure.", err);
  }
}

// Initialize on DOM ready
if (document.readyState === "loading") {
  window.addEventListener("DOMContentLoaded", initApp);
} else {
  initApp();
}

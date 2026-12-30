// DraftMaster — Solo Draft Client Controller & State Machine

import {printDraft} from "./proxy-transfer.js";
import { formatDuration, getScoreGrade } from "./leaderboard.js";
import {
  loadImageWithFallback,
  isMatchingScryfallPrint,
  sanitizeFrenchCache,
} from "./card-image.js";
import {
  getCardDisplayName,
  getCardImageFallbackUrl,
  getCardImageUrl,
  readCardLanguage,
} from "./card-language.js";
import { render17LandsDeckView } from "./deck-viewer-17lands.js";

// Local cache for French card translations & images
const localFrenchCache = new Map();
try {
  const stored = localStorage.getItem("draftmaster_french_cache");
  if (stored) {
    const parsed = JSON.parse(stored);
    for (const [k, v] of Object.entries(parsed)) {
      localFrenchCache.set(k, v);
    }
    if (sanitizeFrenchCache(localFrenchCache)) {
      const cleaned = Object.fromEntries(localFrenchCache.entries());
      localStorage.setItem("draftmaster_french_cache", JSON.stringify(cleaned));
    }
  }
} catch {
  // Graceful fallback if localStorage is unavailable
}

function saveFrenchCache(key, data) {
  const existing = localFrenchCache.get(key) || {};
  const merged = { ...existing, ...data };
  localFrenchCache.set(key, merged);
  try {
    const obj = Object.fromEntries(localFrenchCache.entries());
    localStorage.setItem("draftmaster_french_cache", JSON.stringify(obj));
  } catch {
    // Graceful fallback
  }
}

function getSoloCardImage(card, language, isLarge = false) {
  if (language === "FR" && !card?.frenchImageUrl && localFrenchCache.has(card?.name)) {
    const cached = localFrenchCache.get(card.name);
    if (cached.frenchName) card.frenchName = cached.frenchName;
    if (cached.frenchImageUrl) card.frenchImageUrl = cached.frenchImageUrl;
    if (cached.frenchLargeImageUrl) card.frenchLargeImageUrl = cached.frenchLargeImageUrl;
  }
  return getCardImageUrl(card, language, isLarge);
}

function getSoloCardFallbackImage(card, language) {
  return getCardImageFallbackUrl(card, language);
}

const DEFAULT_LOBBY_BOTS = [
  { id: "nico", name: "Big Nixos", role: "Spike Impitoyable", avatar: "⚡" },
  { id: "remi", name: "Le Rouxeleur", role: "Maître Rouxelettes", avatar: "🎲" },
  { id: "hugues", name: "HugE", role: "Turbo Rien / Combo", avatar: "🎭" },
  { id: "ivan", name: "Le Gourmand", role: "4-Couleurs Ramp", avatar: "🌲" },
  { id: "papayou", name: "Papayourt", role: "Légendaires Bombs", avatar: "👑" },
  { id: "cedric", name: "Jakko", role: "Meilleur Joueur", avatar: "🏆" },
  { id: "titou", name: "TitouBot", role: "Architecte Tribal", avatar: "📜" },
  { id: "theo", name: "Le Rockeur", role: "Virtuose Reanimator", avatar: "🎸" },
];

async function fetchFrenchCard(card, onUpdate) {
  if (card?.workshopPrint) return;
  if (!card || !card.name) return;
  if (card.frenchImageUrl) return;

  if (localFrenchCache.has(card.name)) {
    const cached = localFrenchCache.get(card.name);
    if (cached.hasNoFrenchPrint) return;
    if (cached.frenchName && !card.frenchName) card.frenchName = cached.frenchName;
    if (cached.frenchText && !card.frenchText) card.frenchText = cached.frenchText;
    if (cached.frenchImageUrl && !card.frenchImageUrl) card.frenchImageUrl = cached.frenchImageUrl;
    if (cached.frenchLargeImageUrl && !card.frenchLargeImageUrl)
      card.frenchLargeImageUrl = cached.frenchLargeImageUrl;
    if (onUpdate) onUpdate(card);
    if (card.frenchImageUrl) return;
  }

  const cleanName = card.name.split(" // ")[0].trim();
  const searchUrl = `https://api.scryfall.com/cards/search?q=%21%22${encodeURIComponent(cleanName)}%22+lang%3Afr`;
  try {
    const res = await fetch(searchUrl, {
      headers: {
        "User-Agent": "DraftMaster/1.0 (local-french-cache; github.com/tristanlenours/DraftMaster)",
        Accept: "application/json",
      },
    });
    if (res.ok) {
      const data = await res.json();
      const prints = data.data || [];
      const match = prints.find(
        (p) =>
          isMatchingScryfallPrint(p, card.name) && (p.image_uris || p.card_faces?.[0]?.image_uris),
      );

      if (match) {
        let fName = match.printed_name || card.name;
        let fText = match.printed_text || match.oracle_text || card.oracleText;
        const fImg = match.image_uris?.normal || match.card_faces?.[0]?.image_uris?.normal || null;
        const fLargeImg =
          match.image_uris?.large || match.card_faces?.[0]?.image_uris?.large || fImg;

        if (match.card_faces && match.card_faces.length > 0) {
          fName =
            match.printed_name ||
            match.card_faces.map((f) => f.printed_name || f.name).join(" // ");
          fText = match.card_faces
            .map((f) =>
              `${f.printed_name || f.name}\n${f.printed_text || f.oracle_text || ""}`.trim(),
            )
            .join("\n\n---\n\n");
        }
        card.frenchName = fName;
        card.frenchText = fText;
        if (fImg) card.frenchImageUrl = fImg;
        if (fLargeImg) card.frenchLargeImageUrl = fLargeImg;

        saveFrenchCache(card.name, {
          frenchName: fName,
          frenchText: fText,
          frenchImageUrl: fImg,
          frenchLargeImageUrl: fLargeImg,
        });
        if (onUpdate) onUpdate(card);
      } else {
        saveFrenchCache(card.name, {
          hasNoFrenchPrint: true,
        });
      }
    } else {
      saveFrenchCache(card.name, {
        hasNoFrenchPrint: true,
      });
    }
  } catch {
    // Offline mode: gracefully ignore
  }
}

export class SoloDraftController {
  constructor(domElements, callbacks = {}) {
    this.dom = domElements;
    this.callbacks = callbacks;
    this.activeHoveredCard = null;

    this.sessionId = null;
    this.seed = null;
    this.playerName = "";
    this.status = "lobby"; // lobby | drafting | deckbuilding | completed
    this.currentBooster = [];
    this.playerPool = [];
    this.selectedCardToPick = null;

    // Deckbuilder State
    this.maindeckSpellIds = new Set();
    this.basicLands = { Plains: 4, Island: 4, Swamp: 3, Mountain: 3, Forest: 3 };
    this.sideboardFilter = "all";
    this.inspectorActiveCard = null;
    this.inspectorCardList = [];

    // Timer
    this.timerInterval = null;
    this.startTimestamp = 0;
    this.draftDuration = 0;
    this.totalDuration = 0;

    // Magicien Identity & Last Result
    this.magicienSlug = "titou";
    this.lastResult = null;
    this.isCoachAdviceEnabled = false;
    this.adviceRequestId = 0;
    this.adviceAbortController = null;
    this.isConfirmingPick = false;

    // Lobby top-down table state
    this.currentLobbyBots = [...DEFAULT_LOBBY_BOTS.filter((b) => b.id !== "titou")];
    this.initLobbyTable();

    this.bindEvents();
  }

  get cardLanguage() {
    return this.callbacks.getCardLanguage?.() || readCardLanguage();
  }

  setCardLanguage() {
    this.hideCardHoverPreview();
    if (this.status === "deckbuilding") {
      this.renderDeckbuilder();
    } else if (
      this.status !== "lobby" &&
      this.status !== "completed" &&
      this.currentBooster.length > 0
    ) {
      this.refreshRenderedCardLanguage();
    }

    if (this.cardLanguage === "FR") {
      for (const card of [...this.currentBooster, ...this.playerPool]) {
        if (!card.frenchImageUrl) {
          fetchFrenchCard(card, () => this.refreshRenderedCardLanguage());
        }
      }
    }
  }

  refreshRenderedCardLanguage() {
    const language = this.cardLanguage;
    const cards = [...this.currentBooster, ...this.playerPool];
    for (const element of document.querySelectorAll("[data-instance-id]")) {
      const card = cards.find((candidate) => candidate.instanceId === element.dataset.instanceId);
      if (!card) continue;
      const name = getCardDisplayName(card, language);
      element.setAttribute("title", name);
      const image = element.querySelector("img");
      if (image) {
        image.alt = name;
        loadImageWithFallback(
          image,
          getSoloCardImage(card, language),
          getSoloCardFallbackImage(card, language),
        );
      }
    }
  }

  bindEvents() {
    // 0. Player Name input sanitization (16 chars max, no special characters) & live table preview update
    if (this.dom.playerNameInput) {
      this.dom.playerNameInput.addEventListener("input", (e) => {
        const cleaned = e.target.value.replace(/[^a-zA-Z0-9À-ÿ _-]/g, "").slice(0, 16);
        if (e.target.value !== cleaned) {
          e.target.value = cleaned;
        }
        const humanNameEl = document.getElementById("preview-human-name");
        if (humanNameEl) {
          humanNameEl.textContent = cleaned.trim() || "Vous";
        }
      });
    }

    // Shuffle buttons for topdown lobby table
    document
      .getElementById("btn-shuffle-lobby-table")
      ?.addEventListener("click", () => this.shuffleLobbyTable());
    document
      .getElementById("btn-shuffle-lobby-table-top")
      ?.addEventListener("click", () => this.shuffleLobbyTable());

    // 1. Start button in lobby
    this.dom.startBtn?.addEventListener("click", () => this.handleStartDraft());

    // 2. Confirm Pick button
    this.dom.confirmPickBtn?.addEventListener("click", () => this.handleConfirmPick());

    // 4. Validate Deck button
    this.dom.validateDeckBtn?.addEventListener("click", () => this.handleValidateDeck());

    // 5. Basic Lands +/- buttons
    ["Plains", "Island", "Swamp", "Mountain", "Forest"].forEach((land) => {
      const plusBtn = document.getElementById(`land-plus-${land.toLowerCase()}`);
      const minusBtn = document.getElementById(`land-minus-${land.toLowerCase()}`);

      plusBtn?.addEventListener("click", () => this.adjustLand(land, 1));
      minusBtn?.addEventListener("click", () => this.adjustLand(land, -1));
    });

    // 6. Auto lands button
    this.dom.autoLandsBtn?.addEventListener("click", () => this.autoCalculateLands());

    // 7. Restart button
    this.dom.restartBtn?.addEventListener("click", () => this.resetToLobby());

    // 8. Go to Records button
    this.dom.goToRecordsBtn?.addEventListener("click", () => {
      if (this.callbacks.onNavigateToRecords) {
        this.callbacks.onNavigateToRecords();
      }
    });

    // 9. Share Deck Showcase button
    const shareBtn = document.getElementById("btn-share-deck-showcase");
    const print=document.createElement("button");print.className="btn-action-hero";print.textContent="Imprimer mon deck";
    print.onclick=()=>printDraft(this.playerPool.filter(c=>this.maindeckSpellIds.has(c.instanceId)),this.basicLands);
    shareBtn?.before(print);
    shareBtn?.addEventListener("click", () => {
      if (this.lastResult) {
        this.openDeckShowcaseModal(this.lastResult);
      }
    });

    // 10. Publish to Leaderboard toggle change
    const publishToggle = document.getElementById("publish-to-leaderboard-toggle");
    publishToggle?.addEventListener("change", () => {
      this.renderDeckbuilder();
    });

    // 11. AI Coach Advice button
    this.dom.coachAdviceBtn?.addEventListener("click", () => this.handleRequestAdvice());
    this.dom.coachAdviceCloseBtn?.addEventListener("click", () => this.handleCloseCoachAdvice());

    // 12. AI Deck Recommendation button
    this.dom.deckAiRecommendBtn?.addEventListener("click", () =>
      this.handleRequestDeckRecommendation(),
    );

    // 13. Abandon / Quit Draft buttons
    this.dom.abandonBtn?.addEventListener("click", () => this.handleAbandonDraft());
    this.dom.deckAbandonBtn?.addEventListener("click", () => this.handleAbandonDraft());

    document.getElementById("card-hover-close-btn")?.addEventListener("click", (event) => {
      event.stopPropagation();
      this.hideCardHoverPreview();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") this.hideCardHoverPreview();
    });

    // 14. Sideboard Filter Buttons
    document.querySelectorAll(".sb-filter-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".sb-filter-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        this.sideboardFilter = btn.dataset.filter || "all";
        this.renderDeckbuilder();
      });
    });

    // 15. Card Inspector Controls
    document.getElementById("ci-close-btn")?.addEventListener("click", () => {
      this.closeCardInspector();
    });
    document.getElementById("card-inspector-modal")?.addEventListener("click", (e) => {
      if (e.target.id === "card-inspector-modal") {
        this.closeCardInspector();
      }
    });
    document.getElementById("ci-prev-btn")?.addEventListener("click", () => {
      this.prevInspectorCard();
    });
    document.getElementById("ci-next-btn")?.addEventListener("click", () => {
      this.nextInspectorCard();
    });
    document.getElementById("ci-toggle-deck-btn")?.addEventListener("click", () => {
      this.toggleInspectorCard();
    });

    // Keyboard navigation for card inspector
    window.addEventListener("keydown", (e) => {
      const modal = document.getElementById("card-inspector-modal");
      if (!modal || modal.hidden) return;
      if (e.key === "Escape") {
        e.preventDefault();
        this.closeCardInspector();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        this.prevInspectorCard();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        this.nextInspectorCard();
      } else if (e.key === " " || e.key === "Enter") {
        if (document.activeElement?.tagName === "BUTTON") return;
        e.preventDefault();
        this.toggleInspectorCard();
      }
    });

    this.checkActiveSession();
  }

  initLobbyTable() {
    this.shuffleLobbyTable();
  }

  shuffleLobbyTable() {
    const activeMagicien = (this.magicienSlug || "titou").toLowerCase();
    const pool = DEFAULT_LOBBY_BOTS.filter((b) => b.id !== activeMagicien);
    const array = [...(pool.length >= 7 ? pool : DEFAULT_LOBBY_BOTS).slice(0, 7)];
    for (let i = array.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const temp = array[i];
      array[i] = array[j];
      array[j] = temp;
    }
    this.currentLobbyBots = array;
    this.renderLobbyTable();
  }

  renderLobbyTable() {
    if (!this.currentLobbyBots || this.currentLobbyBots.length < 7) return;
    for (let seatIdx = 1; seatIdx <= 7; seatIdx++) {
      const bot = this.currentLobbyBots[seatIdx - 1];
      if (!bot) continue;
      const card = document.querySelector(`.draft-topdown-table [data-seat-idx="${seatIdx}"]`);
      if (!card) continue;
      const avatarEl = card.querySelector(".seat-avatar");
      const nameEl = card.querySelector(".seat-name");
      const roleEl = card.querySelector(".seat-role");
      if (avatarEl) avatarEl.textContent = bot.avatar;
      if (nameEl) nameEl.textContent = bot.name;
      if (roleEl) roleEl.textContent = bot.role;

      card.style.transition = "transform 0.15s ease";
      card.style.transform = "scale(0.96)";
      setTimeout(() => {
        card.style.transform = "";
      }, 150);
    }
  }

  async checkActiveSession() {
    try {
      const storedId = localStorage.getItem("draftmaster_active_session_id");
      if (!storedId) return;

      const res = await fetch(`/api/draft/session?sessionId=${encodeURIComponent(storedId)}`);
      if (!res.ok) {
        localStorage.removeItem("draftmaster_active_session_id");
        return;
      }

      const data = await res.json();
      if (!data.ok || !data.session) {
        localStorage.removeItem("draftmaster_active_session_id");
        return;
      }

      const s = data.session;
      this.useSessionVersion(s);
      this.sessionId = s.sessionId;
      this.seed = s.seed;
      this.status = s.status;
      this.playerName = s.playerName;
      this.magicienSlug = s.magicienSlug || "titou";
      this.currentBooster = s.currentBooster || [];
      this.playerPool = s.playerPool || [];

      if (s.status === "deckbuilding" || s.roundIndex >= 45) {
        this.draftDuration = s.elapsedSeconds;
        this.setupDeckbuilder(s.playerPool, s.deckRecommendation);
        this.showStage("deck");
      } else if (s.status === "drafting") {
        const resumeTime = Date.now() - (s.elapsedSeconds || 0) * 1000;
        this.startTimer(resumeTime);
        this.renderArena(s);
        this.showStage("arena");
      }
    } catch {
      // Graceful fallback if background check fails
    }
  }

  startTimer(resumeTimestamp) {
    this.startTimestamp = resumeTimestamp || Date.now();
    this.stopTimer();
    this.timerInterval = setInterval(() => {
      const elapsed = Math.round((Date.now() - this.startTimestamp) / 1000);
      const text = `${formatDuration(elapsed)}`;
      if (this.dom.arenaTimer) this.dom.arenaTimer.textContent = text;
      if (this.dom.deckTimer) this.dom.deckTimer.textContent = text;
    }, 1000);
  }

  stopTimer() {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
  }

  resetToLobby() {
    this.stopTimer();
    this.status = "lobby";
    this.sessionId = null;
    this.selectedCardToPick = null;
    this.maindeckSpellIds.clear();
    this.isCoachAdviceEnabled = false;
    this.hideCoachAdvice();
    try {
      localStorage.removeItem("draftmaster_active_session_id");
    } catch {}

    if (this.dom.deckAiBanner) {
      this.dom.deckAiBanner.hidden = true;
    }

    if (this.dom.arenaHomologatedBadge) {
      this.dom.arenaHomologatedBadge.textContent = "Homologué";
      this.dom.arenaHomologatedBadge.className = "hud-pill pill-homologated";
    }

    const publishToggle = document.getElementById("publish-to-leaderboard-toggle");
    if (publishToggle) publishToggle.checked = true;

    this.shuffleLobbyTable();
    this.showStage("lobby");
  }

  async handleAbandonDraft() {
    const confirmed = window.confirm(
      "Voulez-vous vraiment quitter ce draft ? Votre progression sera annulée et réinitialisée.",
    );
    if (!confirmed) return;
    await this.abandonDraft();
  }

  async abandonDraft() {
    const sessionId = this.sessionId;
    this.resetToLobby();

    if (sessionId) {
      try {
        await fetch("/api/draft/abandon", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId }),
        });
      } catch (err) {
        console.warn("Erreur abandon draft:", err?.message || err);
      }
    }
  }

  showStage(stageName) {
    this.hideCardHoverPreview();
    if (this.dom.lobbyStage) this.dom.lobbyStage.hidden = stageName !== "lobby";
    if (this.dom.arenaStage) this.dom.arenaStage.hidden = stageName !== "arena";
    if (this.dom.deckStage) this.dom.deckStage.hidden = stageName !== "deck";
    if (this.dom.resultStage) this.dom.resultStage.hidden = stageName !== "result";

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  useSessionVersion(session) {
    this.workshopRevision = session.workshopRevision;
    const toggle=document.getElementById("publish-to-leaderboard-toggle");
    if(toggle){
      toggle.disabled=Boolean(this.workshopRevision);
      if(toggle.disabled)toggle.checked=false;
    }
  }

  async handleStartDraft() {
    let rawName = this.dom.playerNameInput?.value?.trim() || "";
    // Sanitize: max 16 chars, alphanumeric, french accented letters, spaces, hyphens, underscores
    rawName = rawName
      .replace(/[^a-zA-Z0-9À-ÿ _-]/g, "")
      .slice(0, 16)
      .trim();
    if (!rawName) {
      rawName = "Joueur";
    }

    this.playerName = rawName;
    const slugInput = document.getElementById("draft-magicien-slug");
    const magicienSlug = slugInput?.value || undefined;

    // Seed is generated randomly in the background and completely masked from the player
    const seed = Math.floor(Math.random() * 2147483647) + 1;

    this.dom.startBtn.disabled = true;
    this.dom.startBtn.textContent = "Préparation du Cube...";

    try {
      const res = await fetch("/api/draft/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          playerName: this.playerName,
          magicienSlug,
          cubeKey: this.callbacks.getCubeKey?.() || "titou_tribal",
          ...this.callbacks.getPractice?.(),
          seed,
          botIds: this.currentLobbyBots ? this.currentLobbyBots.map((b) => b.id) : undefined,
          randomizeSeats: true,
        }),
      });

      const data = await res.json();
      if (!data.ok) throw new Error(data.error || "Impossible de démarrer le draft.");

      const s = data.session;
      this.useSessionVersion(s);
      this.sessionId = s.sessionId;
      this.seed = s.seed;
      this.status = s.status;
      this.currentBooster = s.currentBooster;
      this.playerPool = s.playerPool;
      try {
        localStorage.setItem("draftmaster_active_session_id", this.sessionId);
      } catch {}

      this.startTimer();
      this.renderArena(s);
      this.showStage("arena");
    } catch (err) {
      alert(`Erreur : ${err.message}`);
    } finally {
      this.dom.startBtn.disabled = false;
      this.dom.startBtn.textContent = "Lancer le draft solo";
    }
  }

  renderArena(session) {
    if (this.adviceAbortController) {
      this.adviceAbortController.abort();
      this.adviceAbortController = null;
    }
    this.packNumber = session.packNumber;
    this.pickNumber = session.pickNumber;
    this.currentBooster = session.currentBooster || [];
    this.playerPool = session.playerPool || [];

    // 1. Header HUD
    if (this.dom.hudPackNumber)
      this.dom.hudPackNumber.textContent = `Pack ${String(session.packNumber)} / 3`;
    if (this.dom.hudPickNumber)
      this.dom.hudPickNumber.textContent = `Pick ${String(session.pickNumber)} / 15`;
    if (this.dom.hudDirection) {
      const feederName =
        session.nextBoosterFromBotName ||
        (session.direction === "right" ? "Voisin de Droite" : "Voisin de Gauche") ||
        "TitouBot";
      this.dom.hudDirection.textContent = `Nourri au bon lait de : ${feederName}`;
    }
    if (this.dom.hudPlayerBadge) this.dom.hudPlayerBadge.textContent = session.playerName;

    const progressPct = Math.round((session.roundIndex / 45) * 100);
    if (this.dom.hudProgressBar) this.dom.hudProgressBar.style.width = `${String(progressPct)}%`;

    if (this.dom.coachAdviceBtn) {
      if (session.packNumber >= 2 && session.pickNumber === 1) {
        this.dom.coachAdviceBtn.innerHTML = `<span>Bilan Pack ${session.packNumber} & Conseil IA ✨</span>`;
        this.dom.coachAdviceBtn.classList.add("btn-coach-review-highlight");
      } else {
        this.dom.coachAdviceBtn.innerHTML = "<span>Conseil IA</span>";
        this.dom.coachAdviceBtn.classList.remove("btn-coach-review-highlight");
      }
    }

    // French assets are fetched only when the global preference asks for them.
    for (const card of this.cardLanguage === "FR" ? session.currentBooster : []) {
      if (localFrenchCache.has(card.name)) {
        const cached = localFrenchCache.get(card.name);
        if (cached.frenchName) card.frenchName = cached.frenchName;
        if (cached.frenchImageUrl) card.frenchImageUrl = cached.frenchImageUrl;
        if (cached.frenchLargeImageUrl) card.frenchLargeImageUrl = cached.frenchLargeImageUrl;
      }
      if (!card.frenchImageUrl) {
        fetchFrenchCard(card, (updatedCard) => {
          const itemEl = this.dom.boosterGrid?.querySelector(
            `.booster-card-item[data-instance-id="${updatedCard.instanceId}"]`,
          );
          if (itemEl) {
            const img = itemEl.querySelector(".booster-card-img");
            if (this.cardLanguage === "FR" && img && updatedCard.frenchImageUrl) {
              img.src = updatedCard.frenchImageUrl;
            }
          }
          if (
            this.cardLanguage === "FR" &&
            this.activeHoveredCard?.instanceId === updatedCard.instanceId
          ) {
            const popoverImg = document.getElementById("popover-img");
            if (popoverImg && updatedCard.frenchLargeImageUrl) {
              popoverImg.src = updatedCard.frenchLargeImageUrl;
            }
          }
        });
      }
    }

    // 2. Booster Cards Grid (No power level, no bomb ribbons — pure unassisted draft)
    this.selectedCardToPick = null;
    if (!this.isCoachAdviceEnabled) {
      this.hideCoachAdvice();
    }
    if (this.dom.arenaHomologatedBadge) {
      if (session.isHomologated === false) {
        this.dom.arenaHomologatedBadge.textContent = this.workshopRevision ? "Entraînement · liste v"+this.workshopRevision : "Entraînement (Conseil IA)";
        this.dom.arenaHomologatedBadge.className = "hud-pill pill-training";
      } else {
        this.dom.arenaHomologatedBadge.textContent = "Homologué";
        this.dom.arenaHomologatedBadge.className = "hud-pill pill-homologated";
      }
    }

    if (this.dom.confirmPickBtn) {
      this.dom.confirmPickBtn.disabled = true;
      this.dom.confirmPickBtn.innerHTML = "<span>Sélectionnez une carte</span>";
    }

    if (!this.dom.boosterGrid) return;
    this.dom.boosterGrid.innerHTML = session.currentBooster
      .map((card) => {
        const displayName = getCardDisplayName(card, this.cardLanguage);

        return `
          <div class="booster-card-item" data-instance-id="${card.instanceId}" role="button" tabindex="0">
            <div class="card-art-wrap">
              <img alt="${escapeHtml(displayName)}" loading="lazy" class="booster-card-img" />
              <button
                type="button"
                class="card-zoom-btn"
                aria-label="Agrandir ${escapeHtml(displayName)}"
                title="Agrandir la carte"
              >🔍</button>
            </div>
          </div>
        `;
      })
      .join("");

    // Attach click and hover listeners to cards
    this.dom.boosterGrid.querySelectorAll(".booster-card-item").forEach((el) => {
      const id = el.dataset.instanceId;
      const card = session.currentBooster.find((c) => c.instanceId === id);

      const image = el.querySelector(".booster-card-img");
      if (card && image) {
        loadImageWithFallback(
          image,
          getSoloCardImage(card, this.cardLanguage),
          getSoloCardFallbackImage(card, this.cardLanguage),
        );
      }

      el.addEventListener("click", () => {
        this.hideCardHoverPreview();
        this.selectCardForPick(id);
      });
      el.addEventListener("dblclick", () => {
        if (this.isConfirmingPick) return;
        this.selectCardForPick(id);
        this.handleConfirmPick();
      });

      if (card) {
        const zoomButton = el.querySelector(".card-zoom-btn");
        zoomButton?.addEventListener("click", (event) => {
          event.stopPropagation();
          this.showCardHoverPreview(card, event);
        });
        zoomButton?.addEventListener("dblclick", (event) => event.stopPropagation());
      }
    });

    // 3. Pool Drawer
    this.renderPoolDrawer(session.playerPool);

    // 4. Auto-trigger Coach Advice if user has activated it and not closed it
    if (this.isCoachAdviceEnabled) {
      if (this.dom.coachAdviceBox) {
        this.dom.coachAdviceBox.hidden = false;
        if (this.dom.coachAdviceContent) {
          this.dom.coachAdviceContent.innerHTML = `
            <div class="coach-advice-loading" style="padding: 1.25rem; color: #94a3b8; text-align: center; font-style: italic;">
              Analyse du nouveau booster par le coach IA en cours...
            </div>
          `;
        }
      }
      this.handleRequestAdvice();
    }
  }

  async handleRequestAdvice() {
    if (!this.sessionId || this.status !== "drafting") return;

    this.isCoachAdviceEnabled = true;

    const btn = this.dom.coachAdviceBtn;
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = "<span>Analyse en cours...</span>";
    }

    if (this.adviceAbortController) {
      this.adviceAbortController.abort();
    }
    this.adviceAbortController = new AbortController();
    const signal = this.adviceAbortController.signal;
    const currentReqId = ++this.adviceRequestId;
    const currentPack = this.packNumber;
    const currentPick = this.pickNumber;

    try {
      const res = await fetch("/api/draft/advice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: this.sessionId }),
        signal,
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || "Impossible d'obtenir le conseil de l'IA.");

      if (currentReqId !== this.adviceRequestId) return;
      if (!this.isCoachAdviceEnabled || this.status !== "drafting") return;
      if (this.packNumber !== currentPack || this.pickNumber !== currentPick) return;

      if (this.dom.arenaHomologatedBadge) {
        this.dom.arenaHomologatedBadge.textContent = "Entraînement (Conseil IA)";
        this.dom.arenaHomologatedBadge.className = "hud-pill pill-training";
      }

      this.displayCoachAdvice(data.advice);
    } catch (err) {
      if (err?.name === "AbortError") {
        return;
      }
      if (this.isCoachAdviceEnabled) {
        console.warn("Erreur conseil IA:", err?.message || err);
      }
    } finally {
      if (currentReqId === this.adviceRequestId && btn) {
        btn.disabled = false;
        if (this.packNumber >= 2 && this.pickNumber === 1) {
          btn.innerHTML = `<span>Bilan Pack ${this.packNumber} & Conseil IA ✨</span>`;
        } else {
          btn.innerHTML = "<span>Conseil IA</span>";
        }
      }
    }
  }

  displayCoachAdvice(advice) {
    if (!this.dom.coachAdviceBox || !this.dom.coachAdviceContent) return;
    if (!advice || !this.currentBooster || this.currentBooster.length === 0) return;

    const topId = advice.topPickId;
    const topName = (advice.topPickName || "").trim().toLowerCase();
    const boosterHasTopPick = this.currentBooster.some(
      (c) => c.instanceId === topId || (c.name && c.name.trim().toLowerCase() === topName),
    );

    if (!boosterHasTopPick) {
      console.warn(
        "Conseil IA ignoré : la carte recommandée n'est pas dans le booster actuel.",
        advice.topPickName,
      );
      return;
    }

    const safeAlternatives = (advice.alternatives || []).filter((a) => {
      if (!a) return false;
      if (a.id && a.id === topId) return false;
      if (a.name && a.name.trim().toLowerCase() === topName) return false;
      return true;
    });

    const altIds = new Set(safeAlternatives.map((a) => a.id));

    this.dom.boosterGrid?.querySelectorAll(".booster-card-item").forEach((el) => {
      const id = el.dataset.instanceId;
      el.classList.remove("ai-top-pick", "ai-alt-pick");
      if (id === topId) {
        el.classList.add("ai-top-pick");
      } else if (altIds.has(id)) {
        el.classList.add("ai-alt-pick");
      }
    });

    const altsHtml = safeAlternatives
      .map(
        (alt) => `
        <div class="coach-alt-item">
          <span class="coach-alt-name">${escapeHtml(alt.name)}</span>
          <span class="coach-alt-reason">— ${escapeHtml(alt.reason)}</span>
        </div>
      `,
      )
      .join("");

    let packReviewHtml = "";
    if (advice.packReview) {
      const pr = advice.packReview;
      const prioritiesList = (pr.priorities || [])
        .map((p) => `<li class="coach-review-p-item">${escapeHtml(p)}</li>`)
        .join("");

      packReviewHtml = `
        <div class="coach-pack-review">
          <div class="coach-review-header">
            <span class="coach-review-badge">Bilan Début de Tour (Pack ${pr.packNumber})</span>
            <span class="coach-review-archetype">${escapeHtml(pr.archetypeLabel)}</span>
          </div>
          <div class="coach-review-summary">${escapeHtml(pr.poolSummary)}</div>

          <div class="coach-review-grid">
            <div class="coach-review-card">
              <div class="coach-review-card-title">Courbe de Mana</div>
              <div class="coach-review-card-text">${escapeHtml(pr.curveAnalysis)}</div>
              <div class="coach-curve-pills">
                <span class="curve-pill">1: <strong>${pr.curveStats.oneDrops}</strong></span>
                <span class="curve-pill">2: <strong>${pr.curveStats.twoDrops}</strong></span>
                <span class="curve-pill">3: <strong>${pr.curveStats.threeDrops}</strong></span>
                <span class="curve-pill">4+: <strong>${pr.curveStats.fourPlusDrops}</strong></span>
                <span class="curve-pill">CMC: <strong>${pr.curveStats.avgCmc}</strong></span>
              </div>
            </div>

            <div class="coach-review-card">
              <div class="coach-review-card-title">Fixeurs & Terrains</div>
              <div class="coach-review-card-text">${escapeHtml(pr.fixingAnalysis)}</div>
              <div class="coach-fixing-pill ${pr.fixingStats?.isProportionGood ? "fixing-good" : "fixing-warning"}">
                ${pr.fixingStats?.isProportionGood ? "✅ Manabase saine" : "⚠️ Manabase à surveiller"} (${pr.fixingStats?.fixersCount || 0} fixeur(s) — Cible : ${escapeHtml(pr.fixingStats?.targetRecommendation || "")})
              </div>
            </div>
          </div>

          <div class="coach-review-priorities">
            <div class="coach-review-subtitle">Ce qu'il faut prioriser dans ce pack :</div>
            <ul class="coach-review-priorities-list">
              ${prioritiesList}
            </ul>
          </div>

          <div class="coach-review-signals">
            <span class="coach-review-signals-icon">💡</span>
            <em>${escapeHtml(pr.signalTip)}</em>
          </div>
        </div>
      `;
    }

    const mindsetCue = advice.mindset?.primaryCue;
    const mindsetHtml = mindsetCue
      ? `<div class="coach-mindset-cue" style="margin-top: 0.65rem; padding: 0.6rem 0.75rem; border-radius: 8px; background: rgba(245, 158, 11, 0.1); border: 1px solid rgba(245, 158, 11, 0.28); font-size: 0.85rem; line-height: 1.4;">
           <strong style="color: #fbbf24;">Réflexe Cube · ${escapeHtml(mindsetCue.title)} :</strong>
           <span>${escapeHtml(mindsetCue.message)}</span>
         </div>`
      : "";

    this.dom.coachAdviceContent.innerHTML = `
      ${packReviewHtml}
      <div class="coach-advice-top-pick">
        <div class="coach-top-pick-title" style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 0.5rem;">
          <span>Recommandation Prioritaire : <strong>${escapeHtml(advice.topPickName)}</strong></span>
          <span style="font-size: 0.72rem; padding: 0.15rem 0.55rem; border-radius: 9999px; background: rgba(59, 130, 246, 0.15); border: 1px solid rgba(59, 130, 246, 0.3); color: #93c5fd; font-weight: 700;">${escapeHtml(advice.provider === "engine" ? "Moteur Déterministe" : advice.provider || "Coach IA")}</span>
        </div>
        <div class="coach-top-pick-reason">${escapeHtml(advice.reason)}</div>
        ${mindsetHtml}
      </div>
      ${
        safeAlternatives.length > 0
          ? `<div class="coach-advice-alts">
               <div style="font-weight: 700; color: #94a3b8; margin-bottom: 2px;">Alternatives viables :</div>
               ${altsHtml}
             </div>`
          : ""
      }
    `;

    this.dom.coachAdviceBox.hidden = false;
  }

  handleCloseCoachAdvice() {
    this.isCoachAdviceEnabled = false;
    this.hideCoachAdvice();
  }

  hideCoachAdvice() {
    if (this.dom.coachAdviceBox) {
      this.dom.coachAdviceBox.hidden = true;
    }
    this.dom.boosterGrid?.querySelectorAll(".booster-card-item").forEach((el) => {
      el.classList.remove("ai-top-pick", "ai-alt-pick");
    });
  }

  selectCardForPick(instanceId) {
    if (this.isConfirmingPick) return;
    this.selectedCardToPick = instanceId;
    this.dom.boosterGrid.querySelectorAll(".booster-card-item").forEach((el) => {
      el.classList.toggle("selected-pick", el.dataset.instanceId === instanceId);
    });

    const chosen = this.currentBooster.find((c) => c.instanceId === instanceId);
    if (this.dom.confirmPickBtn && chosen) {
      const chosenName = getCardDisplayName(chosen, this.cardLanguage);
      this.dom.confirmPickBtn.disabled = false;
      this.dom.confirmPickBtn.innerHTML = `<span>Choisir <strong>${escapeHtml(chosenName)}</strong> ✨</span>`;
    }
  }

  async handleConfirmPick() {
    if (this.isConfirmingPick || !this.selectedCardToPick) return;
    this.isConfirmingPick = true;

    if (this.adviceAbortController) {
      this.adviceAbortController.abort();
      this.adviceAbortController = null;
    }

    this.hideCardHoverPreview();
    if (!this.isCoachAdviceEnabled) {
      this.hideCoachAdvice();
    }
    const cardId = this.selectedCardToPick;
    this.dom.confirmPickBtn.disabled = true;
    this.dom.confirmPickBtn.textContent = "Traitement des 7 bots...";

    try {
      const res = await fetch("/api/draft/pick", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: this.sessionId,
          cardInstanceId: cardId,
        }),
      });

      const data = await res.json();
      if (!data.ok) throw new Error(data.error || "Erreur lors de la validation du pick.");

      const s = data.session;
      this.currentBooster = s.currentBooster;
      this.playerPool = s.playerPool;
      this.status = s.status;

      if (s.status === "deckbuilding" || s.roundIndex >= 45) {
        this.draftDuration = s.elapsedSeconds;
        this.isCoachAdviceEnabled = false;
        this.hideCoachAdvice();
        this.setupDeckbuilder(s.playerPool, s.deckRecommendation);
        this.showStage("deck");
      } else {
        this.renderArena(s);
      }
    } catch (err) {
      console.error("Erreur lors du pick:", err);
      alert(`Erreur : ${err.message}`);
      if (this.dom.confirmPickBtn) {
        this.dom.confirmPickBtn.disabled = false;
        this.dom.confirmPickBtn.innerHTML = "<span>Sélectionnez une carte</span>";
      }
      await this.resyncSession();
    } finally {
      this.isConfirmingPick = false;
    }
  }

  async resyncSession() {
    if (!this.sessionId) return;
    try {
      const res = await fetch(`/api/draft/session?sessionId=${encodeURIComponent(this.sessionId)}`);
      const data = await res.json();
      if (data.ok && data.session) {
        const s = data.session;
        this.currentBooster = s.currentBooster;
        this.playerPool = s.playerPool;
        this.status = s.status;
        if (s.status === "deckbuilding" || s.roundIndex >= 45) {
          this.draftDuration = s.elapsedSeconds;
          this.isCoachAdviceEnabled = false;
          this.hideCoachAdvice();
          this.setupDeckbuilder(s.playerPool, s.deckRecommendation);
          this.showStage("deck");
        } else {
          this.renderArena(s);
        }
      }
    } catch (e) {
      console.warn("Échec resynchronisation session:", e);
    }
  }

  renderPoolDrawer(pool) {
    if (!this.dom.poolContainer) return;
    if (this.dom.poolCountBadge)
      this.dom.poolCountBadge.textContent = `${String(pool.length)} / 45`;

    this.dom.poolContainer.innerHTML = pool
      .map((card) => {
        if (!card.frenchImageUrl && localFrenchCache.has(card.name)) {
          const cached = localFrenchCache.get(card.name);
          if (cached.frenchName) card.frenchName = cached.frenchName;
          if (cached.frenchImageUrl) card.frenchImageUrl = cached.frenchImageUrl;
          if (cached.frenchLargeImageUrl) card.frenchLargeImageUrl = cached.frenchLargeImageUrl;
        }
        const displayName = getCardDisplayName(card, this.cardLanguage);
        return `
          <div class="pool-mini-card" data-instance-id="${card.instanceId}" role="button" tabindex="0" title="${escapeHtml(displayName)}">
            <img alt="${escapeHtml(displayName)}" loading="lazy" />
          </div>
        `;
      })
      .join("");

    this.dom.poolContainer.querySelectorAll(".pool-mini-card").forEach((el) => {
      const id = el.dataset.instanceId;
      const card = pool.find((c) => c.instanceId === id);
      if (card) {
        const image = el.querySelector("img");
        if (image) {
          loadImageWithFallback(
            image,
            getSoloCardImage(card, this.cardLanguage),
            getSoloCardFallbackImage(card, this.cardLanguage),
          );
        }
        el.addEventListener("mouseenter", (e) => this.showCardHoverPreview(card, e));
        el.addEventListener("mousemove", (e) => this.positionCardHoverPreview(e));
        el.addEventListener("mouseleave", () => this.hideCardHoverPreview());
      }
    });
  }

  showCardHoverPreview(card, e) {
    const popover = document.getElementById("card-hover-popover");
    const popoverImg = document.getElementById("popover-img");
    if (!popover || !popoverImg || !card) return;
    this.activeHoveredCard = card;

    const targetSrc = getSoloCardImage(card, this.cardLanguage, true);
    const fallbackSrc = getSoloCardFallbackImage(card, this.cardLanguage);

    popoverImg.alt = getCardDisplayName(card, this.cardLanguage);
    popoverImg.onerror = () => {
      if (fallbackSrc && popoverImg.src !== fallbackSrc) {
        popoverImg.src = fallbackSrc;
      }
    };
    popoverImg.src = targetSrc;

    popover.hidden = false;
    popover.style.display = "block";
    popover.setAttribute("aria-hidden", "false");
    this.positionCardHoverPreview(e);

    if (this.cardLanguage === "FR" && !card.frenchImageUrl) {
      fetchFrenchCard(card, (updated) => {
        if (
          this.cardLanguage === "FR" &&
          this.activeHoveredCard?.instanceId === updated.instanceId
        ) {
          const newSrc = updated.frenchLargeImageUrl || updated.frenchImageUrl;
          if (newSrc) {
            popoverImg.src = newSrc;
          }
        }
      });
    }
  }

  positionCardHoverPreview(e) {
    const el = document.getElementById("card-hover-popover");
    if (!el || el.hidden) return;

    let clientX = e?.clientX;
    let clientY = e?.clientY;

    if (clientX === undefined && e?.target) {
      const r = e.target.getBoundingClientRect();
      clientX = r.right;
      clientY = r.top;
    }

    const offset = 20;
    const width = el.offsetWidth || 320;
    const height = el.offsetHeight || 445;

    let left = (clientX || 0) + offset;
    let top = (clientY || 0) - height / 3;

    // Clamping to screen boundaries
    if (left + width > window.innerWidth - 16) {
      left = (clientX || 0) - width - offset;
    }
    if (left < 16) left = 16;

    if (top + height > window.innerHeight - 16) {
      top = window.innerHeight - height - 16;
    }
    if (top < 16) top = 16;

    el.style.left = `${String(Math.round(left))}px`;
    el.style.top = `${String(Math.round(top))}px`;
  }

  hideCardHoverPreview() {
    this.activeHoveredCard = null;
    const el = document.getElementById("card-hover-popover");
    if (!el) return;
    el.hidden = true;
    el.style.display = "none";
    el.setAttribute("aria-hidden", "true");
  }

  setupDeckbuilder(pool, recommendation) {
    if (
      recommendation &&
      Array.isArray(recommendation.maindeckCardInstanceIds) &&
      recommendation.maindeckCardInstanceIds.length > 0
    ) {
      this.applyDeckRecommendation(recommendation);
      return;
    }

    // Safe local baseline: no external service and no impact on homologation.
    const sortedPool = [...pool].sort((a, b) => b.staticScore - a.staticScore);
    this.maindeckSpellIds = new Set(sortedPool.slice(0, 23).map((c) => c.instanceId));
    this.autoCalculateLands();
    this.renderDeckbuilder();
  }

  applyDeckRecommendation(recommendation) {
    this.maindeckSpellIds = new Set(recommendation.maindeckCardInstanceIds);
    if (recommendation.basicLands) {
      this.basicLands = { ...recommendation.basicLands };
    } else {
      this.autoCalculateLands();
    }

    if (this.dom.deckAiBanner && this.dom.deckAiBannerText) {
      const arch = recommendation.archetype?.label || "Synergique";
      const tier = recommendation.overallTier ? ` • TIER ${recommendation.overallTier}` : "";
      const isAssisted =
        recommendation.source === "external" || recommendation.source === "fallback";
      const provenance = isAssisted
        ? `${recommendation.provider || "Coach"}${recommendation.model ? ` / ${recommendation.model}` : ""}`
        : "moteur local auditable";
      this.dom.deckAiBannerText.textContent = isAssisted
        ? `✨ Assistance ${provenance} appliquée : ${arch}${tier}. Ce draft n'est plus homologué.`
        : `Pré-construction locale appliquée : ${arch}${tier}. Le draft reste homologué.`;
      this.dom.deckAiBanner.hidden = false;
    }

    this.updateLandsDisplay();
    this.renderDeckbuilder();
  }

  async handleRequestDeckRecommendation(silent = false) {
    if (!this.sessionId) return;
    if (
      !silent &&
      !window.confirm(
        "Le Coach peut consulter DeepSeek, ou Gemini en secours. Continuer retirera irréversiblement l'homologation de ce draft avant l'analyse.",
      )
    ) {
      return;
    }
    const btn = this.dom.deckAiRecommendBtn;
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = "<span>Analyse en cours...</span>";
    }

    try {
      const res = await fetch("/api/draft/recommend-deck", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: this.sessionId }),
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || "Impossible d'obtenir la pré-construction IA.");

      this.applyDeckRecommendation(data.recommendation);
    } catch (err) {
      if (!silent) {
        alert(`Erreur IA : ${err.message}`);
      }
      throw err;
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = "<span>Pré-construire avec l'IA</span>";
      }
    }
  }

  autoCalculateLands() {
    const counts = { W: 0, U: 0, B: 0, R: 0, G: 0 };
    for (const id of this.maindeckSpellIds) {
      const card = this.playerPool.find((c) => c.instanceId === id);
      if (!card || card.isLand) continue;
      for (const col of card.colors || []) {
        if (counts[col] !== undefined) counts[col]++;
      }
    }

    const totalPips = counts.W + counts.U + counts.B + counts.R + counts.G;
    const TARGET = Math.max(0, 40 - this.maindeckSpellIds.size);
    if (TARGET === 0) {
      this.basicLands = { Plains: 0, Island: 0, Swamp: 0, Mountain: 0, Forest: 0 };
    } else if (totalPips === 0) {
      const share = Math.floor(TARGET / 5);
      const remainder = TARGET % 5;
      this.basicLands = {
        Plains: share + (remainder > 0 ? 1 : 0),
        Island: share + (remainder > 1 ? 1 : 0),
        Swamp: share + (remainder > 2 ? 1 : 0),
        Mountain: share + (remainder > 3 ? 1 : 0),
        Forest: share,
      };
    } else {
      const lands = { Plains: 0, Island: 0, Swamp: 0, Mountain: 0, Forest: 0 };
      const map = { W: "Plains", U: "Island", B: "Swamp", R: "Mountain", G: "Forest" };
      let allocated = 0;

      for (const [col, landName] of Object.entries(map)) {
        if (counts[col] > 0) {
          const share = Math.max(1, Math.round((counts[col] / totalPips) * TARGET));
          lands[landName] = share;
          allocated += share;
        }
      }

      // Adjust to the number of basic lands required for exactly 40 cards.
      while (allocated < TARGET) {
        lands.Plains++;
        allocated++;
      }
      while (allocated > TARGET) {
        const canDecrease = Object.keys(lands).find((k) => lands[k] > 1);
        if (canDecrease) {
          lands[canDecrease]--;
          allocated--;
        } else {
          break;
        }
      }
      this.basicLands = lands;
    }

    this.updateLandsDisplay();
  }

  adjustLand(land, delta) {
    const current = this.basicLands[land] || 0;
    const next = Math.max(0, current + delta);
    this.basicLands[land] = next;
    this.updateLandsDisplay();
  }

  updateLandsDisplay() {
    let basicCount = 0;
    ["Plains", "Island", "Swamp", "Mountain", "Forest"].forEach((land) => {
      const count = this.basicLands[land] || 0;
      basicCount += count;
      const countEl = document.getElementById(`land-count-${land.toLowerCase()}`);
      if (countEl) countEl.textContent = String(count);
    });

    if (this.dom.totalLandsBadge) {
      const draftedLandCount = this.playerPool.filter(
        (card) => this.maindeckSpellIds.has(card.instanceId) && card.isLand,
      ).length;
      const totalLandCount = basicCount + draftedLandCount;
      this.dom.totalLandsBadge.textContent = `${String(totalLandCount)} terrains (${String(basicCount)} basiques)`;
      this.dom.totalLandsBadge.classList.toggle(
        "valid-count",
        totalLandCount >= 16 && totalLandCount <= 18,
      );
    }
  }

  getDeckDominantColors() {
    const counts = { W: 0, U: 0, B: 0, R: 0, G: 0 };
    for (const id of this.maindeckSpellIds) {
      const card = this.playerPool.find((c) => c.instanceId === id);
      if (!card || card.isLand) continue;
      for (const col of card.colors || []) {
        if (counts[col] !== undefined) counts[col]++;
      }
    }
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    if (total === 0) {
      for (const card of this.playerPool) {
        if (!card || card.isLand) continue;
        for (const col of card.colors || []) {
          if (counts[col] !== undefined) counts[col]++;
        }
      }
    }
    const sorted = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
    const active = sorted.filter((c) => counts[c] >= 2);
    return new Set(active.length > 0 ? active : sorted.slice(0, 2));
  }

  getLandSynergyInfo(card, activeColors) {
    if (!card || !card.isLand) return { isOnColor: false, label: "" };
    const produces = card.producesColors || [];
    if (produces.length === 0) return { isOnColor: false, label: "" };
    const matching = produces.filter((c) => activeColors.has(c));
    const off = produces.filter((c) => !activeColors.has(c));
    const isDual = matching.length >= 2;
    const isPureSingle = matching.length >= 1 && off.length === 0;
    if (!isDual && !isPureSingle) return { isOnColor: false, label: "" };

    const guilds = {
      "U,W": "Azorius",
      "B,U": "Dimir",
      "B,R": "Rakdos",
      "G,R": "Gruul",
      "G,W": "Selesnya",
      "B,W": "Orzhov",
      "R,U": "Izzet",
      "B,G": "Golgari",
      "R,W": "Boros",
      "G,U": "Simic",
    };
    const sortedKey = [...matching].sort().join(",");
    const guild = guilds[sortedKey];
    const label = guild ? `Terrain ${guild}` : "Terrain Synergique";
    return { isOnColor: true, label };
  }

  openCardInspector(card, contextList = null) {
    if (!card) return;
    this.hideCardHoverPreview();
    this.inspectorActiveCard = card;
    this.inspectorCardList = contextList && contextList.length > 0 ? contextList : this.playerPool;
    this.updateInspectorContent();

    const modal = document.getElementById("card-inspector-modal");
    if (modal) {
      modal.hidden = false;
      modal.setAttribute("aria-hidden", "false");
    }
  }

  closeCardInspector() {
    const modal = document.getElementById("card-inspector-modal");
    if (modal) {
      modal.hidden = true;
      modal.setAttribute("aria-hidden", "true");
    }
    this.inspectorActiveCard = null;
  }

  nextInspectorCard() {
    if (!this.inspectorActiveCard || !this.inspectorCardList?.length) return;
    const idx = this.inspectorCardList.findIndex(
      (c) => c.instanceId === this.inspectorActiveCard.instanceId,
    );
    const nextIdx = (idx + 1) % this.inspectorCardList.length;
    this.inspectorActiveCard = this.inspectorCardList[nextIdx];
    this.updateInspectorContent();
  }

  prevInspectorCard() {
    if (!this.inspectorActiveCard || !this.inspectorCardList?.length) return;
    const idx = this.inspectorCardList.findIndex(
      (c) => c.instanceId === this.inspectorActiveCard.instanceId,
    );
    const prevIdx = (idx - 1 + this.inspectorCardList.length) % this.inspectorCardList.length;
    this.inspectorActiveCard = this.inspectorCardList[prevIdx];
    this.updateInspectorContent();
  }

  toggleInspectorCard() {
    if (!this.inspectorActiveCard) return;
    const id = this.inspectorActiveCard.instanceId;
    if (this.maindeckSpellIds.has(id)) {
      this.maindeckSpellIds.delete(id);
    } else {
      this.maindeckSpellIds.add(id);
    }
    this.renderDeckbuilder();
    this.updateInspectorContent();
  }

  updateInspectorContent() {
    const card = this.inspectorActiveCard;
    if (!card) return;

    const img = document.getElementById("ci-card-image");
    if (img) {
      loadImageWithFallback(
        img,
        getSoloCardImage(card, this.cardLanguage, true),
        getSoloCardFallbackImage(card, this.cardLanguage),
      );
      img.alt = getCardDisplayName(card, this.cardLanguage);
    }

    const nameEl = document.getElementById("ci-card-name");
    if (nameEl) nameEl.textContent = getCardDisplayName(card, this.cardLanguage);

    const cmcEl = document.getElementById("ci-card-cmc-badge");
    if (cmcEl) cmcEl.textContent = card.isLand ? "Terrain" : `CMC ${String(card.cmc ?? 0)}`;

    const typeEl = document.getElementById("ci-card-type");
    if (typeEl) typeEl.textContent = card.typeLine || (card.types || []).join(" ");

    const oracleEl = document.getElementById("ci-card-oracle");
    if (oracleEl) oracleEl.textContent = card.oracleText || "Aucun texte de règle.";

    const locBadge = document.getElementById("ci-card-location-badge");
    const toggleBtn = document.getElementById("ci-toggle-deck-btn");
    const toggleIcon = document.getElementById("ci-toggle-icon");
    const toggleText = document.getElementById("ci-toggle-text");

    const inDeck = this.maindeckSpellIds.has(card.instanceId);
    if (locBadge) {
      locBadge.textContent = inDeck ? "Dans le Main Deck" : "Dans la Réserve";
      locBadge.className = `ci-card-location-badge ${inDeck ? "in-deck" : "in-sideboard"}`;
    }

    if (toggleBtn) {
      toggleBtn.className = `btn-ci-toggle-deck ${inDeck ? "is-remove" : "is-add"}`;
    }
    if (toggleIcon) toggleIcon.textContent = inDeck ? "➖" : "➕";
    if (toggleText)
      toggleText.textContent = inDeck ? "Basculer dans la Réserve" : "Ajouter au Main Deck";

    // Tags
    const tagsEl = document.getElementById("ci-meta-tags");
    if (tagsEl) {
      const activeColors = this.getDeckDominantColors();
      const synergy = this.getLandSynergyInfo(card, activeColors);
      const tags = [];
      if (synergy.isOnColor) {
        tags.push(`<span class="ci-tag-pill ci-tag-synergy">✨ ${escapeHtml(synergy.label)}</span>`);
      }
      if (card.power !== undefined && card.toughness !== undefined) {
        tags.push(`<span class="ci-tag-pill ci-tag-pt">${card.power}/${card.toughness}</span>`);
      }
      if (card.staticScore) {
        tags.push(`<span class="ci-tag-pill ci-tag-score">Score : ${String(card.staticScore)}</span>`);
      }
      tagsEl.innerHTML = tags.join("");
    }

    // Index
    const indexEl = document.getElementById("ci-card-index-pill");
    if (indexEl && this.inspectorCardList?.length) {
      const idx = this.inspectorCardList.findIndex((c) => c.instanceId === card.instanceId);
      indexEl.textContent = `Carte ${String(idx + 1)} / ${String(this.inspectorCardList.length)}`;
    }
  }

  renderDeckbuilder() {
    const maindeckCards = this.playerPool.filter((c) => this.maindeckSpellIds.has(c.instanceId));
    const sideboardCards = this.playerPool.filter((c) => !this.maindeckSpellIds.has(c.instanceId));

    // Sort by CMC then name
    maindeckCards.sort((a, b) => a.cmc - b.cmc || a.name.localeCompare(b.name));
    sideboardCards.sort((a, b) => a.cmc - b.cmc || a.name.localeCompare(b.name));

    const activeColors = this.getDeckDominantColors();

    // Counter badge
    const draftedCount = maindeckCards.length;
    const basicCount = Object.values(this.basicLands).reduce((sum, count) => sum + count, 0);
    const totalCount = draftedCount + basicCount;
    if (this.dom.deckSpellsCounter) {
      this.dom.deckSpellsCounter.textContent = `${String(totalCount)} / 40 cartes`;
      this.dom.deckSpellsCounter.classList.toggle("valid-count", totalCount === 40);
    }

    if (this.dom.validateDeckBtn) {
      this.dom.validateDeckBtn.disabled = totalCount !== 40;
      const isPublish = Boolean(document.getElementById("publish-to-leaderboard-toggle")?.checked);
      if (totalCount === 40) {
        this.dom.validateDeckBtn.innerHTML = isPublish
          ? "<span>Valider et Inscrire au Mur des Records (40/40)</span>"
          : "<span>Évaluer mon Deck (Mode Entraînement) (40/40)</span>";
      } else if (totalCount < 40) {
        this.dom.validateDeckBtn.innerHTML = `<span>Ajoutez ${String(40 - totalCount)} carte(s) pour valider</span>`;
      } else {
        this.dom.validateDeckBtn.innerHTML = `<span>Retirez ${String(totalCount - 40)} carte(s) pour valider</span>`;
      }
    }

    // 1. Group Maindeck into 7 Mana Curve Columns: [0/Lands, 1, 2, 3, 4, 5, 6+]
    const curveGroups = { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
    let creaturesCount = 0;
    let spellsCount = 0;
    let landsCount = 0;

    for (const card of maindeckCards) {
      if (card.isLand) {
        landsCount++;
        curveGroups[0].push(card);
      } else {
        const types = card.types || [];
        if (types.includes("Creature")) {
          creaturesCount++;
        } else {
          spellsCount++;
        }
        const cmc = Math.max(0, Math.floor(card.cmc || 0));
        const slot = Math.min(6, cmc);
        curveGroups[slot].push(card);
      }
    }

    // Maindeck Stats Banner
    const statsEl = document.getElementById("deck-maindeck-curve-stats");
    if (statsEl) {
      statsEl.textContent = `${String(creaturesCount)} Créatures · ${String(spellsCount)} Sorts · ${String(landsCount)} Terrains`;
    }

    // Render Maindeck Mana Curve Board
    if (this.dom.maindeckContainer) {
      const maxCol = Math.max(1, ...Object.values(curveGroups).map((g) => g.length));
      const colLabels = [
        { key: 0, title: "Terrains / 0", isLand: true },
        { key: 1, title: "1", isLand: false },
        { key: 2, title: "2", isLand: false },
        { key: 3, title: "3", isLand: false },
        { key: 4, title: "4", isLand: false },
        { key: 5, title: "5", isLand: false },
        { key: 6, title: "6+", isLand: false },
      ];

      this.dom.maindeckContainer.innerHTML = colLabels
        .map(({ key, title, isLand }) => {
          const colCards = curveGroups[key] || [];
          const count = colCards.length;
          const pct = Math.round((count / maxCol) * 100);
          const landPillClass = isLand ? " mana-land" : "";
          const cardsHtml =
            colCards.length > 0
              ? `<div class="curve-col-cards">
                  ${colCards
                    .map((c) =>
                      this.createDeckCardItem(
                        c,
                        "remove",
                        "Retirer du Deck",
                        this.getLandSynergyInfo(c, activeColors),
                      ),
                    )
                    .join("")}
                </div>`
              : `<div class="curve-col-empty">— Vide —</div>`;

          return `
            <div class="mana-curve-col" data-curve-slot="${String(key)}">
              <div class="curve-col-header">
                <div class="curve-col-title-row">
                  <span class="curve-mana-pill${landPillClass}">${title}</span>
                  <span class="curve-count-badge">(${String(count)})</span>
                </div>
                <div class="curve-bar-container">
                  <div class="curve-bar-fill" style="width: ${String(pct)}%;"></div>
                </div>
              </div>
              ${cardsHtml}
            </div>
          `;
        })
        .join("");

      // Bind events for maindeck cards
      this.dom.maindeckContainer.querySelectorAll(".deck-card-item").forEach((el) => {
        const id = el.dataset.instanceId;
        const card = this.playerPool.find((c) => c.instanceId === id);
        if (!card) return;

        const image = el.querySelector(".deck-card-img");
        if (image) {
          loadImageWithFallback(
            image,
            getSoloCardImage(card, this.cardLanguage),
            getSoloCardFallbackImage(card, this.cardLanguage),
          );
        }

        el.addEventListener("mouseenter", (e) => this.showCardHoverPreview(card, e));
        el.addEventListener("mousemove", (e) => this.positionCardHoverPreview(e));
        el.addEventListener("mouseleave", () => this.hideCardHoverPreview());

        // Inspect button click
        el.querySelector(".btn-inspect-overlay")?.addEventListener("click", (e) => {
          e.stopPropagation();
          this.openCardInspector(card, maindeckCards);
        });

        // Click card or action button to remove
        el.addEventListener("click", () => {
          this.hideCardHoverPreview();
          this.maindeckSpellIds.delete(id);
          this.renderDeckbuilder();
        });
      });
    }

    // 2. Sideboard Filtering and Counts
    const sbAllCount = sideboardCards.length;
    const sbCreatures = sideboardCards.filter(
      (c) => !c.isLand && (c.types || []).includes("Creature"),
    );
    const sbSpells = sideboardCards.filter(
      (c) => !c.isLand && !(c.types || []).includes("Creature"),
    );
    const sbLands = sideboardCards.filter((c) => c.isLand);

    const updateFilterBadge = (id, count) => {
      const el = document.getElementById(id);
      if (el) el.textContent = String(count);
    };
    updateFilterBadge("sb-count-all", sbAllCount);
    updateFilterBadge("sb-count-creatures", sbCreatures.length);
    updateFilterBadge("sb-count-spells", sbSpells.length);
    updateFilterBadge("sb-count-lands", sbLands.length);

    const sbPill = document.getElementById("sideboard-count-pill");
    if (sbPill) sbPill.textContent = `${String(sbAllCount)} cartes disponibles`;

    let filteredSideboard = sideboardCards;
    if (this.sideboardFilter === "creatures") {
      filteredSideboard = sbCreatures;
    } else if (this.sideboardFilter === "spells") {
      filteredSideboard = sbSpells;
    } else if (this.sideboardFilter === "lands") {
      filteredSideboard = sbLands;
    }

    // Render Sideboard Container
    if (this.dom.sideboardContainer) {
      if (filteredSideboard.length === 0) {
        this.dom.sideboardContainer.innerHTML = `<div class="curve-col-empty" style="grid-column: 1 / -1; padding: 2rem;">Aucune carte dans cette catégorie.</div>`;
      } else {
        this.dom.sideboardContainer.innerHTML = filteredSideboard
          .map((c) =>
            this.createDeckCardItem(
              c,
              "add",
              "Ajouter au Deck",
              this.getLandSynergyInfo(c, activeColors),
            ),
          )
          .join("");

        this.dom.sideboardContainer.querySelectorAll(".deck-card-item").forEach((el) => {
          const id = el.dataset.instanceId;
          const card = this.playerPool.find((c) => c.instanceId === id);
          if (!card) return;

          const image = el.querySelector(".deck-card-img");
          if (image) {
            loadImageWithFallback(
              image,
              getSoloCardImage(card, this.cardLanguage),
              getSoloCardFallbackImage(card, this.cardLanguage),
            );
          }

          el.addEventListener("mouseenter", (e) => this.showCardHoverPreview(card, e));
          el.addEventListener("mousemove", (e) => this.positionCardHoverPreview(e));
          el.addEventListener("mouseleave", () => this.hideCardHoverPreview());

          // Inspect button
          el.querySelector(".btn-inspect-overlay")?.addEventListener("click", (e) => {
            e.stopPropagation();
            this.openCardInspector(card, filteredSideboard);
          });

          // Click to add
          el.addEventListener("click", () => {
            this.hideCardHoverPreview();
            this.maindeckSpellIds.add(id);
            this.renderDeckbuilder();
          });
        });
      }
    }

    this.updateLandsDisplay();
  }

  createDeckCardItem(card, actionType, tooltip, landSynergy = { isOnColor: false, label: "" }) {
    const actionIcon = actionType === "remove" ? "➖" : "➕";
    const badgeClass = actionType === "remove" ? "btn-remove-card" : "btn-add-card";
    const displayName = getCardDisplayName(card, this.cardLanguage);
    const onColorClass = landSynergy.isOnColor ? " is-on-color-land" : "";
    const synergyTag = landSynergy.isOnColor
      ? `<span class="card-synergy-tag">✨ ${escapeHtml(landSynergy.label)}</span>`
      : "";
    const cmcText = card.isLand ? "🏔️" : String(card.cmc ?? 0);

    return `
      <div class="deck-card-item${onColorClass}" data-instance-id="${card.instanceId}" title="${escapeHtml(displayName)}">
        ${synergyTag}
        <img alt="${escapeHtml(displayName)}" loading="lazy" class="deck-card-img" />
        <button class="deck-action-overlay ${badgeClass}" aria-label="${tooltip}">
          ${actionIcon}
        </button>
        <button class="btn-inspect-overlay" title="Inspecter la carte (Zoom)">
          🔍
        </button>
        <div class="deck-card-footer">
          <span class="deck-card-name">${escapeHtml(displayName)}</span>
          <span class="deck-card-cmc">${cmcText}</span>
        </div>
      </div>
    `;
  }

  async handleValidateDeck() {
    const basicCount = Object.values(this.basicLands).reduce((sum, count) => sum + count, 0);
    if (this.maindeckSpellIds.size + basicCount !== 40) {
      alert("Votre deck doit comporter exactement 40 cartes avant validation.");
      return;
    }

    const publishToggle = document.getElementById("publish-to-leaderboard-toggle");
    const isPublish = Boolean(publishToggle?.checked);

    this.stopTimer();
    this.dom.validateDeckBtn.disabled = true;
    this.dom.validateDeckBtn.textContent = isPublish
      ? "Évaluation du Deck & Inscription au Mur des Records..."
      : "Évaluation du Deck (Entraînement)...";

    try {
      const res = await fetch("/api/draft/deck", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: this.sessionId,
          maindeckCardInstanceIds: Array.from(this.maindeckSpellIds),
          basicLands: this.basicLands,
          landCountRationale: this.dom.landRationale?.value.trim() || undefined,
          publishToLeaderboard: isPublish,
        }),
      });

      const data = await res.json();
      if (!data.ok) throw new Error(data.error || "Échec de l'évaluation du deck.");

      try {
        localStorage.removeItem("draftmaster_active_session_id");
      } catch {}

      this.status = "completed";
      this.renderResult(data.result);
      this.showStage("result");
    } catch (err) {
      alert(`Erreur : ${err.message}`);
      this.dom.validateDeckBtn.disabled = false;
    }
  }

  renderResult(result) {
    const d = result.evaluation;
    const rec = result.leaderboardEntry;

    // High Score Banner
    if (this.dom.resultHighScoreBanner) {
      this.dom.resultHighScoreBanner.hidden = !result.isNewHighScore;
    }

    // Overall Tier (Tiers only)
    const { grade, css } = getScoreGrade(d.overallScore);
    const overallTier = d.overallTier || grade;
    if (this.dom.resultScoreGrade) {
      this.dom.resultScoreGrade.textContent = `TIER ${overallTier}`;
      this.dom.resultScoreGrade.className = `result-grade-badge ${css}`;
    }
    if (this.dom.resultScoreVal) {
      this.dom.resultScoreVal.textContent = `TIER ${overallTier}`;
    }

    // Archetype
    if (this.dom.resultArchetypeLabel) {
      this.dom.resultArchetypeLabel.textContent = d.archetype?.label || "Libre";
    }
    if (this.dom.resultArchetypeDesc) {
      this.dom.resultArchetypeDesc.textContent = d.archetype?.description || "";
    }

    // Radar 5 Axes - Tiers only
    const radarTiers = d.radarTiers || {
      power: getScoreGrade(d.radar.power).grade,
      synergy: getScoreGrade(d.radar.synergy).grade,
      curve: getScoreGrade(d.radar.curve).grade,
      mana: getScoreGrade(d.radar.mana).grade,
      interaction: getScoreGrade(d.radar.interaction).grade,
    };

    const axes = [
      { id: "power", label: "Puissance", val: d.radar.power, tier: radarTiers.power },
      { id: "synergy", label: "Synergie", val: d.radar.synergy, tier: radarTiers.synergy },
      { id: "curve", label: "Courbe", val: d.radar.curve, tier: radarTiers.curve },
      { id: "mana", label: "Mana", val: d.radar.mana, tier: radarTiers.mana },
      {
        id: "interaction",
        label: "Interaction",
        val: d.radar.interaction,
        tier: radarTiers.interaction,
      },
    ];

    axes.forEach((axis) => {
      const bar = document.getElementById(`result-radar-bar-${axis.id}`);
      const val = document.getElementById(`result-radar-val-${axis.id}`);
      if (bar) bar.style.width = `${String(axis.val)}%`;
      if (val) {
        val.textContent = `TIER ${axis.tier}`;
        val.className = `axis-tier-badge grade-${axis.tier.toLowerCase()}`;
      }
    });

    // Time & Rank
    const draftSec = rec?.draftDurationSeconds ?? this.draftDuration;
    const totalSec = rec?.totalDurationSeconds ?? this.totalDuration;
    if (this.dom.resultChronoText) {
      this.dom.resultChronoText.textContent = `Temps de draft : ${formatDuration(draftSec)} • Temps total : ${formatDuration(totalSec)}`;
    }

    const rankBadge = document.getElementById("result-rank-badge");
    const trainingBadge = document.getElementById("result-training-badge");
    const publishTrainingBtn = document.getElementById("btn-publish-training-draft");

    if (result.isPublished && rec) {
      if (rankBadge) {
        rankBadge.hidden = false;
        rankBadge.textContent = rec.rank
          ? `Rang #${String(rec.rank)} au Mur des Records`
          : "Inscrit au Mur des Records";
      }
      if (trainingBadge) trainingBadge.hidden = true;
      if (publishTrainingBtn) publishTrainingBtn.style.display = "none";
    } else {
      if (rankBadge) rankBadge.hidden = true;
      if (trainingBadge) trainingBadge.hidden = false;
      if (publishTrainingBtn && this.workshopRevision) publishTrainingBtn.style.display = "none";
      if (publishTrainingBtn && !this.workshopRevision) {
        publishTrainingBtn.style.display = "inline-flex";
        publishTrainingBtn.disabled = false;
        publishTrainingBtn.innerHTML = "<span>Inscrire ce score au Mur des Records !</span>";
        publishTrainingBtn.onclick = async () => {
          publishTrainingBtn.disabled = true;
          publishTrainingBtn.textContent = "Inscription en cours...";
          try {
            const pubRes = await fetch("/api/draft/publish", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ sessionId: this.sessionId }),
            });
            const pubData = await pubRes.json();
            if (!pubData.ok) throw new Error(pubData.error || "Erreur lors de l'inscription.");

            publishTrainingBtn.style.display = "none";
            if (trainingBadge) trainingBadge.hidden = true;
            if (rankBadge) {
              rankBadge.hidden = false;
              rankBadge.textContent = pubData.result.entry.rank
                ? `Rang #${String(pubData.result.entry.rank)} au Mur des Records`
                : "Inscrit au Mur des Records";
            }
            if (this.dom.resultHighScoreBanner && pubData.result.isNewHighScore) {
              this.dom.resultHighScoreBanner.hidden = false;
            }
            alert("Félicitations ! Votre score est officiellement inscrit au Mur des Records.");
          } catch (pubErr) {
            alert(`Erreur : ${pubErr.message}`);
            publishTrainingBtn.disabled = false;
            publishTrainingBtn.innerHTML = "<span>Inscrire ce score au Mur des Records !</span>";
          }
        };
      }
    }

    // Strengths & Weaknesses
    if (this.dom.resultStrengthsList) {
      this.dom.resultStrengthsList.innerHTML = (d.strengths || [])
        .map((s) => `<li>✅ ${escapeHtml(s)}</li>`)
        .join("");
    }
    if (this.dom.resultWeaknessesList) {
      this.dom.resultWeaknessesList.innerHTML = (d.weaknesses || [])
        .map((w) => `<li>⚠️ ${escapeHtml(w)}</li>`)
        .join("");
    }

    // 8-Seat Final Decks Comparison & Table Leaderboard
    if (this.dom.resultSeatsGrid && Array.isArray(result.seats)) {
      const SEAT_AVATARS = ["🧙", "🤖", "🤖", "🤖", "🤖", "👑", "🏆", "📜"];
      const SEAT_LABELS = [
        "Vous (Siège 0)",
        "Bot 1 (Gauche)",
        "Bot 2 (Face)",
        "Bot 3 (Face)",
        "Bot 4 (Face)",
        "Bot 5 (Face)",
        "Bot 6 (Face)",
        "Bot 7 (Droite)",
      ];

      // Calculate table ranking based on overallScore (and radar synergy/power tiebreakers)
      const rankedSeats = [...result.seats].map((seat) => {
        const score = seat.deck?.overallScore ?? 50;
        const syn = seat.deck?.radar?.synergy ?? 50;
        const pwr = seat.deck?.radar?.power ?? 50;
        return { seat, score, syn, pwr };
      });

      rankedSeats.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        if (b.syn !== a.syn) return b.syn - a.syn;
        if (b.pwr !== a.pwr) return b.pwr - a.pwr;
        return a.seat.seatId - b.seat.seatId;
      });

      const seatRanks = new Map();
      rankedSeats.forEach((item, index) => {
        seatRanks.set(item.seat.seatId, index + 1);
      });

      // Update hero table rank badge
      const humanRank = seatRanks.get(0) || 1;
      const tableRankBadge = document.getElementById("result-table-rank-badge");
      if (tableRankBadge) {
        const rankSuffix = humanRank === 1 ? "1er" : `${humanRank}e`;
        const medal = humanRank === 1 ? "🥇" : humanRank === 2 ? "🥈" : humanRank === 3 ? "🥉" : "🏆";
        tableRankBadge.textContent = `${medal} ${rankSuffix} / 8 de la Table`;
        tableRankBadge.className = `stat-tag tag-table-rank ${humanRank <= 3 ? `rank-${humanRank}` : ""}`;
      }

      // Render podium summary chips above 8 decks
      const podiumEl = document.getElementById("table-podium-summary");
      if (podiumEl && rankedSeats.length >= 3) {
        const p1 = rankedSeats[0];
        const p2 = rankedSeats[1];
        const p3 = rankedSeats[2];
        const getDisplayName = (s) => s.botName || (s.seatId === 0 ? this.playerName : `Bot ${s.seatId}`);
        const getTier = (s) => s.deck?.overallTier || "B";

        podiumEl.innerHTML = `
          <div class="podium-summary-chip podium-gold">
            <span>🥇 1er :</span>
            <strong>${escapeHtml(getDisplayName(p1.seat))}</strong>
            <span class="seat-card-tier-pill grade-${getTier(p1.seat).toLowerCase()}" style="font-size: 0.72rem; padding: 2px 6px;">TIER ${getTier(p1.seat)}</span>
          </div>
          <div class="podium-summary-chip podium-silver">
            <span>🥈 2e :</span>
            <strong>${escapeHtml(getDisplayName(p2.seat))}</strong>
            <span class="seat-card-tier-pill grade-${getTier(p2.seat).toLowerCase()}" style="font-size: 0.72rem; padding: 2px 6px;">TIER ${getTier(p2.seat)}</span>
          </div>
          <div class="podium-summary-chip podium-bronze">
            <span>🥉 3e :</span>
            <strong>${escapeHtml(getDisplayName(p3.seat))}</strong>
            <span class="seat-card-tier-pill grade-${getTier(p3.seat).toLowerCase()}" style="font-size: 0.72rem; padding: 2px 6px;">TIER ${getTier(p3.seat)}</span>
          </div>
        `;
      }

      let currentSort = "rank"; // 'rank' or 'seat'

      const renderGrid = () => {
        const displaySeats = currentSort === "rank"
          ? rankedSeats.map((item) => item.seat)
          : result.seats;

        this.dom.resultSeatsGrid.innerHTML = displaySeats
          .map((seat) => {
            const deck = seat.deck;
            const seatTier =
              deck?.overallTier ||
              (deck?.overallScore ? getScoreGrade(deck.overallScore).grade : "B");
            const tierCss = `grade-${seatTier.toLowerCase()}`;
            const isHuman = seat.seatId === 0;
            const avatar = SEAT_AVATARS[seat.seatId] || (isHuman ? "🧙" : "🤖");
            const label = SEAT_LABELS[seat.seatId] || `Siège ${seat.seatId}`;
            const name = seat.botName || (isHuman ? this.playerName : `Bot ${seat.seatId}`);
            const arch = deck?.archetype?.label || "Libre";
            const sRank = seatRanks.get(seat.seatId) || 8;
            const rankSuffix = sRank === 1 ? "1er" : `${sRank}e`;
            const rankIcon = sRank === 1 ? "🥇" : sRank === 2 ? "🥈" : sRank === 3 ? "🥉" : `#${sRank}`;
            const rankBadgeClass = sRank <= 3 ? `rank-${sRank}` : "rank-other";

            const sRadar = deck?.radarTiers || {
              power: getScoreGrade(deck?.radar?.power ?? 70).grade,
              synergy: getScoreGrade(deck?.radar?.synergy ?? 70).grade,
              curve: getScoreGrade(deck?.radar?.curve ?? 70).grade,
              mana: getScoreGrade(deck?.radar?.mana ?? 70).grade,
              interaction: getScoreGrade(deck?.radar?.interaction ?? 70).grade,
            };

            return `
              <div class="seat-comparison-card ${isHuman ? "is-human" : ""}">
                <div class="seat-card-header">
                  <div class="seat-card-identity">
                    <span class="seat-card-avatar">${avatar}</span>
                    <div class="seat-card-name-wrap">
                      <div style="display: flex; align-items: center; gap: 4px;">
                        <span class="seat-card-rank-badge ${rankBadgeClass}">${rankIcon} ${rankSuffix}</span>
                        <span class="seat-card-name">${escapeHtml(name)}</span>
                      </div>
                      <span class="seat-card-label">${escapeHtml(label)}</span>
                    </div>
                  </div>
                  <span class="seat-card-tier-pill ${tierCss}">TIER ${seatTier}</span>
                </div>
                <div class="seat-card-archetype">${escapeHtml(arch)}</div>
                <div class="seat-card-axes-mini">
                  <div class="mini-axis-col" title="Puissance">
                    <span class="mini-axis-label">PWR</span>
                    <span class="mini-axis-tier grade-${sRadar.power.toLowerCase()}">${sRadar.power}</span>
                  </div>
                  <div class="mini-axis-col" title="Synergie">
                    <span class="mini-axis-label">SYN</span>
                    <span class="mini-axis-tier grade-${sRadar.synergy.toLowerCase()}">${sRadar.synergy}</span>
                  </div>
                  <div class="mini-axis-col" title="Courbe">
                    <span class="mini-axis-label">CRV</span>
                    <span class="mini-axis-tier grade-${sRadar.curve.toLowerCase()}">${sRadar.curve}</span>
                  </div>
                  <div class="mini-axis-col" title="Mana">
                    <span class="mini-axis-label">MAN</span>
                    <span class="mini-axis-tier grade-${sRadar.mana.toLowerCase()}">${sRadar.mana}</span>
                  </div>
                  <div class="mini-axis-col" title="Interaction">
                    <span class="mini-axis-label">INT</span>
                    <span class="mini-axis-tier grade-${sRadar.interaction.toLowerCase()}">${sRadar.interaction}</span>
                  </div>
                </div>
                <button type="button" class="btn-inspect-deck" data-seat-id="${seat.seatId}">
                  <span>Inspecter le Deck (40 Cartes)</span>
                </button>
              </div>
            `;
          })
          .join("");

        this.dom.resultSeatsGrid.querySelectorAll(".btn-inspect-deck").forEach((btn) => {
          btn.addEventListener("click", () => {
            const seatId = Number(btn.dataset.seatId);
            const targetSeat = result.seats.find((s) => s.seatId === seatId);
            if (targetSeat && targetSeat.deck) {
              const displayName =
                targetSeat.botName || (seatId === 0 ? this.playerName : `Bot ${seatId}`);
              openDeckShowcaseModal({
                playerName: displayName,
                evaluation: targetSeat.deck,
                seat: targetSeat,
                rank: seatRanks.get(seatId),
              });
            }
          });
        });
      };

      renderGrid();

      // Sort Toggle Buttons
      const btnSortRank = document.getElementById("btn-seats-sort-rank");
      const btnSortSeat = document.getElementById("btn-seats-sort-seat");

      btnSortRank?.addEventListener("click", () => {
        if (currentSort === "rank") return;
        currentSort = "rank";
        btnSortRank.classList.add("active");
        btnSortSeat?.classList.remove("active");
        renderGrid();
      });

      btnSortSeat?.addEventListener("click", () => {
        if (currentSort === "seat") return;
        currentSort = "seat";
        btnSortSeat.classList.add("active");
        btnSortRank?.classList.remove("active");
        renderGrid();
      });
    }

    // Report Links
    if (this.dom.openWalkthroughBtn) {
      this.dom.openWalkthroughBtn.href = result.reports.walkthroughUrl;
    }
    if (this.dom.openBoostersBtn) {
      this.dom.openBoostersBtn.href = result.reports.boostersUrl;
    }

    // Store for sharing
    this.lastResult = result;
  }

  openDeckShowcaseModal(result) {
    openDeckShowcaseModal(result);
  }
}

export function openDeckShowcaseModal(resultOrDeck) {
  const modal = document.getElementById("deck-showcase-modal");
  const body = document.getElementById("deck-modal-body");
  const titleEl = document.getElementById("deck-modal-player-title");
  const subEl = document.getElementById("deck-modal-subtitle");
  const closeBtn = document.getElementById("deck-modal-close-btn");

  if (!modal || !body) return;

  const evaluation = resultOrDeck.evaluation || resultOrDeck;
  const seat = resultOrDeck.seat;
  const cardLanguage = readCardLanguage();
  const overallScore = evaluation.overallScore ?? resultOrDeck.overallScore ?? 75;
  const archetype = evaluation.archetype || resultOrDeck.archetype || { label: "Deck Libre" };
  const playerName = resultOrDeck.playerName || seat?.botName || "Magicien";
  const isHuman = seat ? seat.seatId === 0 : true;
  const { grade, css } = getScoreGrade(overallScore);
  const tier = evaluation.overallTier || grade;
  const rank = resultOrDeck.rank;

  if (titleEl) {
    const rankPrefix = rank ? `${rank === 1 ? "🥇 1er" : rank === 2 ? "🥈 2e" : rank === 3 ? "🥉 3e" : `${rank}e`} • ` : "";
    titleEl.textContent = `${rankPrefix}${playerName} • Deck Showcase`;
  }
  if (subEl) subEl.textContent = `${archetype.label || "Libre"} • TIER ${tier}`;

  const deckId = resultOrDeck.leaderboardEntry?.id || resultOrDeck.sessionId || resultOrDeck.id;
  const shareUrl = `${window.location.origin}/?deck=${deckId}`;
  const shareText = `🔥 Regarde le deck ${archetype.label || "Magic"} de ${playerName} sur DraftMaster ! TIER ${tier} 🏆\n${shareUrl}`;
  const whatsappUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(shareText)}`;

  const maindeckCards =
    evaluation.allMaindeck || resultOrDeck.maindeckCards || resultOrDeck.maindeck_cards || [];

  const avatar = isHuman ? "👤" : (seat?.avatar || "🤖");
  const badgeLabel = isHuman
    ? "Joueur Humain (Siège 0)"
    : `Bot IA • Niveau ${escapeHtml(seat?.level || "Élite")}`;
  const quote = seat?.quote || (isHuman ? "Deck construit et validé." : "Prêt au combat.");

  const radar = evaluation.radar || {
    power: 70,
    synergy: 70,
    curve: 70,
    mana: 70,
    interaction: 70,
  };

  const radarTiers = evaluation.radarTiers || {
    power: getScoreGrade(radar.power).grade,
    synergy: getScoreGrade(radar.synergy).grade,
    curve: getScoreGrade(radar.curve).grade,
    mana: getScoreGrade(radar.mana).grade,
    interaction: getScoreGrade(radar.interaction).grade,
  };

  const strengths = evaluation.strengths || [];
  const weaknesses = evaluation.weaknesses || [];

  body.innerHTML = `
    <!-- Seat Detail Header Banner -->
    <div class="seat-detail-header">
      <div class="sdh-left">
        <div class="sdh-avatar">${avatar}</div>
        <div class="sdh-meta">
          <div class="sdh-title-row">
            <h3 class="sdh-name">${escapeHtml(playerName)}</h3>
            <span class="sdh-badge ${isHuman ? "badge-human" : "badge-bot"}">
              ${escapeHtml(badgeLabel)}
            </span>
          </div>
          <p class="sdh-quote">« ${escapeHtml(quote)} »</p>
          <div class="sdh-archetype-row">
            <span class="sdh-arch-label">Archétype :</span>
            <strong class="sdh-arch-val">${escapeHtml(archetype.label || "Libre")}</strong>
            ${archetype.category ? `<span class="sdh-arch-cat">(${escapeHtml(archetype.category)})</span>` : ""}
          </div>
        </div>
      </div>
      <div class="sdh-right">
        <div class="sdh-score-box score-${css}">
          <span class="sdh-score-val">TIER ${tier}</span>
          <span class="sdh-score-max">${overallScore}/100</span>
        </div>
        <span class="sdh-score-label">Score Global</span>
      </div>
    </div>

    <!-- 5-Axis Radar Breakdown -->
    <div class="seat-radar-grid">
      <div class="radar-bar-item">
        <div class="rbi-header">
          <span class="rbi-label">Puissance Brute</span>
          <span class="rbi-val">${radar.power}/100 <small class="axis-tier-badge grade-${(radarTiers.power || "B").toLowerCase()}">${radarTiers.power || "B"}</small></span>
        </div>
        <div class="rbi-track"><div class="rbi-fill fill-power" style="width: ${radar.power}%;"></div></div>
      </div>
      <div class="radar-bar-item">
        <div class="rbi-header">
          <span class="rbi-label">Synergie & Thème</span>
          <span class="rbi-val">${radar.synergy}/100 <small class="axis-tier-badge grade-${(radarTiers.synergy || "B").toLowerCase()}">${radarTiers.synergy || "B"}</small></span>
        </div>
        <div class="rbi-track"><div class="rbi-fill fill-synergy" style="width: ${radar.synergy}%;"></div></div>
      </div>
      <div class="radar-bar-item">
        <div class="rbi-header">
          <span class="rbi-label">Courbe de Mana</span>
          <span class="rbi-val">${radar.curve}/100 <small class="axis-tier-badge grade-${(radarTiers.curve || "B").toLowerCase()}">${radarTiers.curve || "B"}</small></span>
        </div>
        <div class="rbi-track"><div class="rbi-fill fill-curve" style="width: ${radar.curve}%;"></div></div>
      </div>
      <div class="radar-bar-item">
        <div class="rbi-header">
          <span class="rbi-label">Base de Mana</span>
          <span class="rbi-val">${radar.mana}/100 <small class="axis-tier-badge grade-${(radarTiers.mana || "B").toLowerCase()}">${radarTiers.mana || "B"}</small></span>
        </div>
        <div class="rbi-track"><div class="rbi-fill fill-mana" style="width: ${radar.mana}%;"></div></div>
      </div>
      <div class="radar-bar-item">
        <div class="rbi-header">
          <span class="rbi-label">Interaction & Retraits</span>
          <span class="rbi-val">${radar.interaction}/100 <small class="axis-tier-badge grade-${(radarTiers.interaction || "B").toLowerCase()}">${radarTiers.interaction || "B"}</small></span>
        </div>
        <div class="rbi-track"><div class="rbi-fill fill-interaction" style="width: ${radar.interaction}%;"></div></div>
      </div>
    </div>

    <!-- Strengths and Weaknesses -->
    ${(strengths.length > 0 || weaknesses.length > 0) ? `
      <div class="seat-eval-notes" style="margin-top: 1rem; margin-bottom: 1rem;">
        ${strengths.length > 0 ? `
          <div class="eval-notes-col strengths">
            <h4>✅ Points Forts</h4>
            <ul>${strengths.map((s) => `<li>${escapeHtml(s)}</li>`).join("")}</ul>
          </div>
        ` : ""}
        ${weaknesses.length > 0 ? `
          <div class="eval-notes-col weaknesses">
            <h4>⚠️ Points de Vigilance</h4>
            <ul>${weaknesses.map((w) => `<li>${escapeHtml(w)}</li>`).join("")}</ul>
          </div>
        ` : ""}
      </div>
    ` : ""}

    <div class="deck-share-actions" style="margin-bottom: 1rem;">
      <a href="${whatsappUrl}" target="_blank" rel="noopener" class="btn-share-social btn-share-whatsapp">
        <span>Partager sur WhatsApp</span>
      </a>
      <button type="button" class="btn-share-social btn-share-copy" id="btn-copy-deck-link">
        <span>Copier le Lien Unique</span>
      </button>
    </div>

    <div>
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
        <h4 style="font-size: 0.95rem; color: #f8fafc; margin: 0;">Cartes du Deck (Courbe de Mana & Terrains)</h4>
        <span style="font-size: 0.78rem; color: #94a3b8;">Survolez une carte pour l'agrandir</span>
      </div>
      <div id="deck-showcase-17lands-target"></div>
    </div>
  `;

  // Render 17Lands style deck view
  const target17Lands = body.querySelector("#deck-showcase-17lands-target");
  if (target17Lands) {
    render17LandsDeckView(target17Lands, maindeckCards, {
      language: cardLanguage,
      basicLands: evaluation.basicLands || resultOrDeck.basicLands,
    });
  }

  const copyBtn = document.getElementById("btn-copy-deck-link");
  if(maindeckCards.length){
    const print=document.createElement("button");print.className="btn-share-social btn-share-copy";print.textContent="Imprimer ce deck";
    print.onclick=()=>{printDraft(maindeckCards,evaluation.basicLands||resultOrDeck.basicLands);modal.hidden=true;};
    copyBtn?.before(print);
  }
  copyBtn?.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      copyBtn.innerHTML = "<span>✅ Lien Copié !</span>";
      setTimeout(() => {
        if (copyBtn) copyBtn.innerHTML = "<span>Copier le Lien Unique</span>";
      }, 3000);
    } catch {
      prompt("Copiez ce lien pour partager :", shareUrl);
    }
  });

  closeBtn.onclick = () => {
    modal.hidden = true;
  };
  modal.onclick = (e) => {
    if (e.target === modal) modal.hidden = true;
  };

  modal.hidden = false;
}

function escapeHtml(str) {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

import { escapeHtml } from "./app-state.js";
import { readCardLanguage } from "./card-language.js";
import { render17LandsDeckView } from "./deck-viewer-17lands.js";
import { getScoreGrade } from "./leaderboard.js";
import { printDraft } from "./proxy-transfer.js";

export function deckRadar({ radar, radarTiers }) {
  if (!radar) return "";
  const axes = [
    ["power", "Puissance brute"],
    ["synergy", "Synergie et thème"],
    ["curve", "Courbe de mana"],
    ["mana", "Base de mana"],
    ["interaction", "Interaction et retraits"],
  ];
  return (
    '<div class="seat-radar-grid">' +
    axes
      .map(([key, label]) => {
        const value = radar[key];
        if (!Number.isFinite(value)) return "";
        const grade = escapeHtml(radarTiers?.[key] || getScoreGrade(value).grade);
        const css = "grade-" + grade.toLowerCase();
        return `<div class="radar-bar-item">
    <div class="rbi-header">
      <span class="rbi-label">${label}</span>
      <span class="rbi-val">${value}/100 <small class="axis-tier-badge ${css}">${grade}</small></span>
    </div>
    <div class="rbi-track"><div class="rbi-fill fill-${key}" style="width: ${value}%;"></div></div>
  </div>`;
      })
      .join("") +
    "</div>"
  );
}

export function openDeckShowcaseModal(deck) {
  const modal = document.getElementById("deck-showcase-modal");
  const body = document.getElementById("deck-modal-body");
  const titleEl = document.getElementById("deck-modal-player-title");
  const subEl = document.getElementById("deck-modal-subtitle");
  const closeBtn = document.getElementById("deck-modal-close-btn");

  if (!modal || !body) return;

  const cardLanguage = readCardLanguage();
  const { playerName, overallScore, rank, basicLands } = deck;
  const archetype = deck.archetype ?? {};
  const maindeckCards = deck.maindeckCards ?? [];
  const { grade: tier } = getScoreGrade(overallScore);
  const deckId = encodeURIComponent(deck.id);

  if (titleEl) {
    const rankPrefix = rank
      ? `${rank === 1 ? "🥇 1er" : rank === 2 ? "🥈 2e" : rank === 3 ? "🥉 3e" : `${rank}e`} • `
      : "";
    titleEl.textContent = `${rankPrefix}${playerName} • Deck partagé`;
  }
  if (subEl) subEl.textContent = `${archetype.label || "Libre"} • TIER ${tier}`;

  const shareUrl = `${window.location.origin}/?deck=${deckId}`;
  const shareText = `🔥 Regarde le deck ${archetype.label || "Magic"} de ${playerName} sur DraftMaster ! TIER ${tier} 🏆\n${shareUrl}`;
  const whatsappUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(shareText)}`;

  body.innerHTML = `
    <!-- Seat Detail Header Banner -->
    <div class="seat-detail-header">
      <div class="sdh-left">
        <div class="sdh-meta">
          <div class="sdh-title-row">
            <h3 class="sdh-name">${escapeHtml(playerName)}</h3>
          </div>
          <div class="sdh-archetype-row">
            <span class="sdh-arch-label">Archétype :</span>
            <strong class="sdh-arch-val">${escapeHtml(archetype.label || "Libre")}</strong>
            ${archetype.category ? `<span class="sdh-arch-cat">(${escapeHtml(archetype.category)})</span>` : ""}
          </div>
        </div>
      </div>
      <div class="sdh-right">
        <div class="sdh-score-box">
          <span class="sdh-score-val">TIER ${tier}</span>
          <span class="sdh-score-max">${Number(overallScore)}/100</span>
        </div>
        <span class="sdh-score-label">Score Global</span>
      </div>
    </div>

    ${deckRadar(deck)}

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
      basicLands,
    });
  }

  const copyBtn = document.getElementById("btn-copy-deck-link");
  if (maindeckCards.length) {
    const print = document.createElement("button");
    print.className = "btn-share-social btn-share-copy";
    print.textContent = "Imprimer ce deck";
    print.onclick = () => {
      printDraft(maindeckCards, basicLands, deck.cubeKey);
      modal.hidden = true;
    };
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

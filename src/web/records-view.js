// Wall of Records view and the deck review modal opened from it.
import { elements, state } from "./app-state.js";
import { render17LandsDeckView } from "./deck-viewer-17lands.js";
import { deckRadar } from "./deck-showcase.js";
import { fetchLeaderboard, renderLeaderboardTable } from "./leaderboard.js";

export async function loadAndRenderLeaderboard() {
  if (elements.leaderboardTbody) {
    elements.leaderboardTbody.innerHTML = `<tr><td colspan="7" class="arcade-empty-cell">Chargement du Mur des Records...</td></tr>`;
  }
  const entries = await fetchLeaderboard();
  renderLeaderboardTable(entries, elements.leaderboardTbody, (entry) => {
    openDeckReviewModal(entry);
  });
}

export function openDeckReviewModal(entry) {
  if (!elements.deckReviewBackdrop) return;
  state.selectedDeckReview = entry;
  if (elements.deckReviewRank) elements.deckReviewRank.textContent = `#${entry.rank || 1}`;
  if (elements.deckReviewTitle)
    elements.deckReviewTitle.textContent = `Deck de ${entry.playerName}`;
  if (elements.deckReviewMeta) {
    const mins = Math.floor((entry.totalDurationSeconds || 0) / 60);
    const secs = (entry.totalDurationSeconds || 0) % 60;
    elements.deckReviewMeta.textContent = `Score : ${entry.overallScore}/100 • ${entry.archetype?.label || "Archétype Libre"} • Durée : ${String(mins)}m ${String(secs)}s`;
  }

  const copyBtn = document.getElementById("deck-review-copy-link-btn");
  if (copyBtn) {
    if (entry.id) {
      copyBtn.hidden = false;
      copyBtn.onclick = async () => {
        const shareUrl = `${window.location.origin}/?deck=${encodeURIComponent(entry.id)}`;
        try {
          await navigator.clipboard.writeText(shareUrl);
          copyBtn.innerHTML = "<span>✅ Lien Copié !</span>";
          setTimeout(() => {
            if (copyBtn) copyBtn.innerHTML = "<span>Copier le Lien</span>";
          }, 2500);
        } catch {
          prompt("Copiez ce lien pour partager le deck :", shareUrl);
        }
      };
    } else {
      copyBtn.hidden = true;
    }
  }

  const radarContainer = document.getElementById("deck-review-radar-container");

  if (radarContainer) radarContainer.innerHTML = deckRadar(entry);

  if (elements.deckReviewCardsGrid) {
    const cards = entry.maindeckCards || [];
    if (cards.length === 0) {
      elements.deckReviewCardsGrid.innerHTML = `<p class="arcade-empty-cell" style="padding: 2.5rem 1rem;">Composition des cartes non détaillée pour ce record historique.</p>`;
    } else {
      render17LandsDeckView(elements.deckReviewCardsGrid, cards, {
        language: state.cardLanguage,
        basicLands: entry.basicLands,
      });
    }
  }

  elements.deckReviewBackdrop.hidden = false;
  elements.deckReviewBackdrop.classList.add("is-open");
}

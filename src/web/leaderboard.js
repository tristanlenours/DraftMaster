// DraftMaster — Leaderboard (Mur des Records Rétro Arcade)

export async function fetchLeaderboard() {
  try {
    const res = await fetch("/api/leaderboard");
    if (!res.ok) throw new Error(`HTTP ${String(res.status)}`);
    const data = await res.json();
    return data.ok ? data.entries : [];
  } catch (err) {
    console.error("Erreur lors de la récupération du leaderboard:", err);
    return [];
  }
}

function formatDuration(totalSeconds) {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}m ${String(secs).padStart(2, "0")}s`;
}

export function getScoreGrade(score) {
  if (score >= 90) return { grade: "S", css: "grade-s" };
  if (score >= 80) return { grade: "A", css: "grade-a" };
  if (score >= 70) return { grade: "B", css: "grade-b" };
  if (score >= 60) return { grade: "C", css: "grade-c" };
  return { grade: "D", css: "grade-d" };
}

export function renderLeaderboardTable(entries, tbodyElement, onReviewDeck) {
  if (!tbodyElement) return;

  if (entries.length === 0) {
    tbodyElement.innerHTML = `
      <tr>
        <td colspan="7" class="arcade-empty-cell">
          Aucun record dans les archives.
        </td>
      </tr>
    `;
    return;
  }

  tbodyElement.innerHTML = entries
    .map((entry, idx) => {
      const rank = entry.rank || idx + 1;
      let rankBadge = `<span class="arcade-rank-num">#${String(rank)}</span>`;
      let rowHighlightClass = "";

      if (rank === 1) {
        rankBadge = `<span class="arcade-rank-badge rank-gold">#1</span>`;
        rowHighlightClass = "record-row-gold";
      } else if (rank === 2) {
        rankBadge = `<span class="arcade-rank-badge rank-silver">#2</span>`;
        rowHighlightClass = "record-row-silver";
      } else if (rank === 3) {
        rankBadge = `<span class="arcade-rank-badge rank-bronze">#3</span>`;
        rowHighlightClass = "record-row-bronze";
      }

      const { grade, css } = getScoreGrade(entry.overallScore);
      const timeFormatted = formatDuration(entry.totalDurationSeconds);
      const dateFormatted = new Date(entry.occurredAt).toLocaleDateString("fr-FR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      });

      return `
        <tr class="arcade-record-row ${rowHighlightClass}">
          <td class="cell-rank">${rankBadge}</td>
          <td class="cell-player">
            <div class="player-info-wrap">
              <span class="player-name">${escapeHtml(entry.playerName)}</span>
              ${entry.isHomologated ? '<span class="badge-homologated" title="Draft Homologué (Sans Coaching)">Homologué</span>' : '<span class="badge-assisted">Accompagné</span>'}
            </div>
          </td>
          <td class="cell-score">
            <div class="arcade-score-wrap">
              <span class="arcade-score-val">${String(entry.overallScore)}</span>
              <span class="score-grade-pill ${css}">${grade}</span>
            </div>
          </td>
          <td class="cell-archetype">
            <span class="archetype-label">${escapeHtml(entry.archetype?.label || "Libre")}</span>
          </td>
          <td class="cell-time">
            <span class="arcade-time">${timeFormatted}</span>
          </td>
          <td class="cell-date">
            <span class="arcade-date">${dateFormatted}</span>
          </td>
          <td class="cell-actions">
            <div class="record-actions-group">
              <button type="button" class="btn-action-arcade btn-review-deck" data-entry-id="${entry.id}" title="Revoir la composition du deck">
                Deck
              </button>
            </div>
          </td>
        </tr>
      `;
    })
    .join("");

  // Attach event listener for review deck buttons
  tbodyElement.querySelectorAll(".btn-review-deck").forEach((btn) => {
    btn.addEventListener("click", () => {
      const entryId = btn.dataset.entryId;
      const found = entries.find((e) => e.id === entryId);
      if (found && onReviewDeck) {
        onReviewDeck(found);
      }
    });
  });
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

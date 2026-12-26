import { printDraft, printList } from "./proxy-transfer.js";
import { loadImageWithFallback } from "./card-image.js";
import { CUBE_CONFIGS } from "./cube-config.js";
import {
  getCardDisplayName,
  getCardImageFallbackUrl,
  getCardImageUrl,
  readCardLanguage,
} from "./card-language.js";

const RESUME_TOKEN_KEY = "draftmaster_multiplayer_resume_token";
const PARTICIPANT_ID_KEY = "draftmaster_multiplayer_participant_id";
const SALONS_KEY = "draftmaster_multiplayer_salons";
const POLL_INTERVAL_MS = 1_000;
const CLOCK_INTERVAL_MS = 250;
const URGENT_SECONDS = 10;
/** Eight players may confirm at once: each conflict means somebody else went first. */
const MAX_COMMAND_ATTEMPTS = 8;

const cubeLabels = {
  titou_tribal: "Titou — Tribal & Chromatic",
  nico_candyshop: "Nico — Vintage Candyshop",
  hugues_pauper: "Hugues — Pauper",
  papayou_cube: "Papayou Cube",
  cedric_cube: "Cédric — High Power",
  titou_arena_peasant_plus: "Titou — Arena Peasant+",
};

const friendBotNames = [
  "Big Nixos",
  "Cédric Bot",
  "Hugues Bot",
  "Rémi Bot",
  "Papayou Bot",
  "Ivan Bot",
  "Titou Bot",
  "Le Rockeur",
];

let initialized = false;
let currentLobby = null;
let currentPlayerState = null;
let selectedCardInstanceId = null;
let pollTimer = null;
// View lifecycle: polling runs only while the view is shown, one request at a time,
// and answers that arrive after the view was left (or re-entered) are dropped.
let viewActive = false;
let viewGeneration = 0;
let lobbyPollInFlight = false;
let editingDeckIds = new Set();
let editingBasicLands = { Plains: 0, Island: 0, Swamp: 0, Mountain: 0, Forest: 0 };
let editingWorkspaceRevision = null;
/** Private Salon on screen; null for the shared one. */
let activeSalonId = null;
let salonMissing = false;
let clockTimer = null;
let clockDeadline = null;
let commandInFlight = false;
/** Last round this screen confirmed itself, and last one the clock already tried to confirm. */
let confirmedRoundKey = null;
let expiredRoundKey = null;

const seatKey = (key) => (activeSalonId ? `${key}:${activeSalonId}` : key);
const readResumeToken = () => localStorage.getItem(seatKey(RESUME_TOKEN_KEY));
const readParticipantId = () => localStorage.getItem(seatKey(PARTICIPANT_ID_KEY));
const getRoundKey = ({ sessionId, packNumber, pickNumber }) =>
  `${String(sessionId)}:${String(packNumber)}:${String(pickNumber)}`;

function readSalons() {
  try {
    const salons = JSON.parse(localStorage.getItem(SALONS_KEY) ?? "[]");
    return Array.isArray(salons) ? salons : [];
  } catch {
    return [];
  }
}

function saveSeat(resumeToken, participantId, cubeKey) {
  localStorage.setItem(seatKey(RESUME_TOKEN_KEY), resumeToken);
  localStorage.setItem(seatKey(PARTICIPANT_ID_KEY), participantId);
  if (!activeSalonId) return;
  const day = new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
  const label = [cubeLabels[cubeKey] ?? CUBE_CONFIGS[cubeKey]?.name ?? "Salon privé", day].join(" · ");
  const others = readSalons().filter(({ salonId }) => salonId !== activeSalonId);
  localStorage.setItem(SALONS_KEY, JSON.stringify([{ salonId: activeSalonId, label }, ...others]));
}

function clearSeat() {
  localStorage.removeItem(seatKey(RESUME_TOKEN_KEY));
  localStorage.removeItem(seatKey(PARTICIPANT_ID_KEY));
  currentPlayerState = null;
  selectedCardInstanceId = null;
  clockDeadline = null;
  if (!activeSalonId) return;
  const others = readSalons().filter(({ salonId }) => salonId !== activeSalonId);
  localStorage.setItem(SALONS_KEY, JSON.stringify(others));
}

const getSalonPath = (salonId) =>
  salonId ? `/multi?salon=${encodeURIComponent(salonId)}` : "/multi";

/** Shows another Salon; whatever the previous one still answers is dropped. */
function showSalon(salonId) {
  if (salonId !== activeSalonId) {
    activeSalonId = salonId;
    salonMissing = false;
    currentLobby = null;
    currentPlayerState = null;
    selectedCardInstanceId = null;
    editingWorkspaceRevision = null;
    clockDeadline = null;
    confirmedRoundKey = null;
    expiredRoundKey = null;
    viewGeneration++;
  }
  const path = getSalonPath(salonId);
  if (window.location.pathname + window.location.search !== path) {
    window.history.replaceState(window.history.state, "", path);
  }
}

function renderSalons() {
  const { salons: container } = getElements();
  if (!container) return;
  const known = readSalons();
  if (activeSalonId && !known.some(({ salonId }) => salonId === activeSalonId)) {
    known.unshift({ salonId: activeSalonId, label: "Salon privé" });
  }
  const signature = JSON.stringify([activeSalonId, known]);
  if (container.dataset.signature === signature) return;
  container.dataset.signature = signature;
  container.hidden = known.length === 0;
  container.replaceChildren(
    ...[{ salonId: null, label: "Salon commun" }, ...known].map(({ salonId, label }) => {
      const link = document.createElement("a");
      link.href = getSalonPath(salonId);
      link.textContent = label;
      if (salonId === activeSalonId) link.setAttribute("aria-current", "page");
      return link;
    }),
  );
}

function getElements() {
  return {
    joinPanel: document.getElementById("multi-join-panel"),
    playerName: document.getElementById("multi-player-name"),
    cubeSelect: document.getElementById("multi-cube-select"),
    joinButton: document.getElementById("multi-join-btn"),
    page: document.getElementById("multi-page"),
    salons: document.getElementById("multi-salons"),
    lobbyGrid: document.getElementById("multi-lobby-grid"),
    clockSelect: document.getElementById("multi-clock-select"),
    salonClock: document.getElementById("multi-salon-clock"),
    invite: document.getElementById("multi-invite"),
    inviteLink: document.getElementById("multi-invite-link"),
    copyInvite: document.getElementById("multi-copy-invite"),
    openSalon: document.getElementById("multi-open-salon"),
    openSalonForm: document.getElementById("multi-open-salon-form"),
    openSalonButton: document.getElementById("multi-open-salon-btn"),
    salonName: document.getElementById("multi-salon-name"),
    salonCube: document.getElementById("multi-salon-cube"),
    salonSeconds: document.getElementById("multi-salon-seconds"),
    clock: document.getElementById("multi-clock"),
    held: document.getElementById("multi-held"),
    reclaimSeat: document.getElementById("multi-reclaim-seat"),
    absentees: document.getElementById("multi-absentees"),
    feedback: document.getElementById("multi-feedback"),
    status: document.getElementById("multi-lobby-status"),
    cubeName: document.getElementById("multi-cube-name"),
    cubeLock: document.getElementById("multi-cube-lock"),
    cubeList: document.getElementById("multi-cube-list"),
    participants: document.getElementById("multi-participants"),
    waiting: document.getElementById("multi-waiting-message"),
    resumePanel: document.getElementById("multi-resume-panel"),
    resumeCode: document.getElementById("multi-resume-code"),
    copyResume: document.getElementById("multi-copy-resume"),
    readyButton: document.getElementById("multi-ready-btn"),
    leaveButton: document.getElementById("multi-leave-btn"),
    draftPanel: document.getElementById("multi-draft-panel"),
    roundTitle: document.getElementById("multi-round-title"),
    poolCount: document.getElementById("multi-pool-count"),
    roundWaiting: document.getElementById("multi-round-waiting"),
    booster: document.getElementById("multi-current-booster"),
    draftedPool: document.getElementById("multi-drafted-pool"),
    confirmPick: document.getElementById("multi-confirm-pick"),
    abandonDraft: document.getElementById("multi-abandon-draft"),
    importCode: document.getElementById("multi-import-code"),
    importResume: document.getElementById("multi-import-resume"),
    deckWorkshop: document.getElementById("multi-deck-workshop"),
    deckCount: document.getElementById("multi-deck-count"),
    deckLegality: document.getElementById("multi-deck-legality"),
    recommendDeck: document.getElementById("multi-recommend-deck"),
    coachSummary: document.getElementById("multi-coach-summary"),
    coachStrategy: document.getElementById("multi-coach-strategy"),
    coachMana: document.getElementById("multi-coach-mana"),
    coachRadar: document.getElementById("multi-coach-radar"),
    includedReasons: document.getElementById("multi-included-reasons"),
    excludedReasons: document.getElementById("multi-excluded-reasons"),
    deckCards: document.getElementById("multi-deck-cards"),
    sideboardCards: document.getElementById("multi-sideboard-cards"),
    landRationale: document.getElementById("multi-land-rationale"),
    analyzeDeck: document.getElementById("multi-analyze-deck"),
    finalizeDeck: document.getElementById("multi-finalize-deck"),
    exportActions: document.getElementById("multi-export-actions"),
    copyExport: document.getElementById("multi-copy-export"),
    downloadExport: document.getElementById("multi-download-export"),
    copyTournamentExport: document.getElementById("multi-copy-tournament-export"),
    createTournament: document.getElementById("multi-create-tournament"),
    downloadTournamentExport: document.getElementById("multi-download-tournament-export"),
  };
}

function showFeedback(message, isError = false) {
  const { feedback } = getElements();
  if (!feedback) return;
  feedback.textContent = message;
  feedback.classList.toggle("is-error", isError);
  feedback.hidden = message.length === 0;
}

function renderSeats(container, lobby) {
  container.replaceChildren();
  let pendingBotIndex = 0;
  lobby.seats.forEach((seat, index) => {
    const item = document.createElement("li");
    const seatKind = seat?.kind ?? "pending-bot";
    item.className = `multi-seat is-${seatKind}`;
    const seatNumber = document.createElement("span");
    seatNumber.className = "multi-seat-number";
    seatNumber.textContent = String(index + 1);
    const label = document.createElement("span");
    label.className = "multi-seat-label";
    if (seat?.kind === "human") {
      label.textContent = `${seat.displayName} • ${seat.ready ? "prêt" : "pas prêt"}`;
    } else if (seat?.kind === "bot") {
      label.textContent = `${seat.displayName} • bot prêt`;
    } else {
      label.textContent = `${friendBotNames[pendingBotIndex++] ?? "Friend-Bot"} • rejoint au départ`;
    }
    item.append(seatNumber, label);
    container.append(item);
  });
}

let cubeListRequest = null;

/** Says which list the table will play; asked again whenever the open Salon changes. */
async function refreshCubeList(lobby) {
  const { cubeList } = getElements();
  if (!cubeList || lobby.status !== "open") return;
  const request = lobby.cubeKey ? `${lobby.cubeKey}:${String(lobby.revision)}` : null;
  if (request === cubeListRequest) return;
  cubeListRequest = request;
  if (!request) {
    cubeList.hidden = true;
    return;
  }
  try {
    const response = await fetch(
      `/api/multiplayer/cube-list?cubeKey=${encodeURIComponent(lobby.cubeKey)}`,
      { cache: "no-store" },
    );
    const { list } = await response.json();
    if (request !== cubeListRequest || currentLobby?.status !== "open") return;
    cubeList.hidden = !list;
    if (!list) return;
    cubeList.textContent =
      list.kind === "physical"
        ? `Liste physique v${String(list.revision)} · ${String(list.cardCount)} cartes, dans leurs éditions exactes.`
        : `Liste publiée · ${String(list.cardCount)} cartes.${list.reason ? ` Liste physique non jouable : ${list.reason}` : ""}`;
  } catch {
    if (request === cubeListRequest) cubeList.hidden = true;
  }
}

function renderLobby(lobby) {
  currentLobby = lobby;
  void refreshCubeList(lobby);
  renderSalons();
  const elements = getElements();
  if (elements.lobbyGrid) elements.lobbyGrid.hidden = false;
  const storedToken = readResumeToken();
  const storedParticipantId = readParticipantId();
  const isParticipant = lobby.participants.some(
    (participant) => participant.participantId === storedParticipantId,
  );
  const currentParticipant = lobby.participants.find(
    (participant) => participant.participantId === storedParticipantId,
  );
  const isEmpty = lobby.participants.length === 0;
  const canChangeCube = isParticipant && lobby.participants.length === 1 && !lobby.cubeLocked;

  if (elements.status) {
    elements.status.textContent =
      lobby.status === "drafting"
        ? "Draft en cours"
        : `${String(lobby.participants.length)}/8 amis`;
    elements.status.classList.toggle("is-busy", lobby.status === "drafting");
  }
  if (elements.cubeName) {
    elements.cubeName.textContent = lobby.cubeKey
      ? (cubeLabels[lobby.cubeKey] ?? CUBE_CONFIGS[lobby.cubeKey]?.name ?? lobby.cubeKey)
      : "À choisir par le premier joueur";
  }
  if (elements.cubeLock) {
    elements.cubeLock.textContent = lobby.cubeLocked
      ? "Cube verrouillé pour ce groupe"
      : isEmpty
        ? "Le premier joueur choisit le cube"
        : "Modifiable tant que vous restez seul";
  }
  if (elements.participants) renderSeats(elements.participants, lobby);
  if (elements.waiting) {
    elements.waiting.textContent =
      lobby.status === "drafting"
        ? isParticipant
          ? "Le draft est lancé."
          : "Une partie est en cours ici. Vous pouvez ouvrir un Salon privé sans attendre."
        : lobby.participants.length < 2
          ? "En attente d'au moins un autre ami : envoyez-lui le lien d'invitation."
          : "Le draft part quand chaque joueur a confirmé qu'il est prêt.";
  }
  if (elements.salonClock) {
    elements.salonClock.textContent = lobby.cubeKey
      ? lobby.pickSeconds
        ? `${String(lobby.pickSeconds)} secondes par choix`
        : "Sans chrono"
      : "";
  }
  if (elements.invite && elements.inviteLink) {
    elements.invite.hidden = lobby.status !== "open" || isEmpty;
    elements.inviteLink.value = new URL(getSalonPath(activeSalonId), window.location.origin).href;
  }
  if (elements.cubeSelect) {
    if (!canChangeCube) delete elements.cubeSelect.dataset.userSelected;
    if (lobby.cubeKey && elements.cubeSelect.dataset.userSelected !== "true") {
      elements.cubeSelect.value = lobby.cubeKey;
      if (elements.clockSelect) elements.clockSelect.value = String(lobby.pickSeconds ?? "");
    }
    elements.cubeSelect.disabled = (!isEmpty && !canChangeCube) || lobby.status !== "open";
    if (elements.clockSelect) elements.clockSelect.disabled = elements.cubeSelect.disabled;
  }
  if (elements.joinButton) {
    elements.joinButton.textContent = canChangeCube ? "Enregistrer les réglages" : "Rejoindre le draft";
    elements.joinButton.disabled =
      lobby.status !== "open" || (!canChangeCube && lobby.participants.length >= 8);
  }
  if (elements.playerName) {
    if (currentParticipant) elements.playerName.value = currentParticipant.displayName;
    elements.playerName.disabled = isParticipant;
  }
  if (elements.joinPanel) {
    elements.joinPanel.hidden = isParticipant && !canChangeCube;
  }
  if (elements.resumePanel && elements.resumeCode) {
    elements.resumePanel.hidden = !(isParticipant && storedToken);
    elements.resumeCode.value = isParticipant && storedToken ? storedToken : "";
  }
  if (elements.readyButton) {
    elements.readyButton.hidden = !isParticipant || lobby.status !== "open";
    elements.readyButton.disabled = lobby.participants.length < 2;
    elements.readyButton.textContent = currentParticipant?.ready
      ? "Annuler mon accord"
      : "Je suis prêt";
  }
  if (elements.leaveButton) {
    elements.leaveButton.hidden = !isParticipant || lobby.status !== "open";
  }
  const isDrafting = isParticipant && lobby.status === "drafting";
  elements.page?.classList.toggle("is-drafting", isDrafting);
  if (isDrafting) {
    void refreshPlayerState();
  } else if (currentPlayerState?.status === "deckbuilding") {
    void refreshPlayerState();
  } else if (elements.draftPanel) {
    elements.draftPanel.hidden = true;
  }
}

function getBasicLandInputs() {
  return Object.fromEntries(
    ["Plains", "Island", "Swamp", "Mountain", "Forest"].map((name) => [
      name,
      document.getElementById(`multi-basic-${name}`),
    ]),
  );
}

function renderReasonList(container, reasons, cardsById) {
  if (!container) return;
  container.replaceChildren();
  for (const entry of reasons ?? []) {
    const item = document.createElement("li");
    const names = entry.cardInstanceIds.map((id) => cardsById.get(id)?.name ?? id);
    item.textContent = `${names.join(" + ")} — ${entry.reason}`;
    container.append(item);
  }
}

function makeDeckCardButton(card, selected) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "multi-deck-card";
  button.textContent = card.name;
  button.setAttribute(
    "aria-label",
    selected ? `Retirer ${card.name} du deck` : `Ajouter ${card.name} au deck`,
  );
  button.addEventListener("click", () => {
    if (selected) editingDeckIds.delete(card.instanceId);
    else editingDeckIds.add(card.instanceId);
    renderDeckWorkshop(currentPlayerState);
  });
  return button;
}

function renderDeckWorkshop(playerState) {
  const elements = getElements();
  const workspace = playerState?.deckWorkspace;
  if (elements.deckWorkshop) elements.deckWorkshop.hidden = playerState?.status !== "deckbuilding";
  if (playerState?.status !== "deckbuilding") return;

  if (workspace && editingWorkspaceRevision !== workspace.revision) {
    editingDeckIds = new Set(workspace.maindeckCardInstanceIds);
    editingBasicLands = { ...workspace.basicLands };
    editingWorkspaceRevision = workspace.revision;
  }
  const basicInputs = getBasicLandInputs();
  for (const [name, input] of Object.entries(basicInputs)) {
    if (input) input.value = String(editingBasicLands[name] ?? 0);
  }
  const basicCount = Object.values(editingBasicLands).reduce((sum, count) => sum + count, 0);
  const totalCount = editingDeckIds.size + basicCount;
  if (elements.deckCount) elements.deckCount.textContent = `${String(totalCount)} / 40`;
  if (elements.deckLegality) {
    elements.deckLegality.textContent =
      totalCount === 40
        ? "Liste de 40 cartes prête pour la validation locale."
        : `Ajoutez ou retirez ${String(Math.abs(40 - totalCount))} carte${Math.abs(40 - totalCount) > 1 ? "s" : ""}.`;
  }
  if (elements.finalizeDeck) elements.finalizeDeck.disabled = totalCount !== 40;
  if (elements.analyzeDeck) elements.analyzeDeck.disabled = totalCount > 40;
  if (elements.exportActions) elements.exportActions.hidden = workspace?.status !== "finalized";

  const cardsById = new Map(playerState.pool.map((card) => [card.instanceId, card]));
  const deckCardsSignature = JSON.stringify(
    playerState.pool.map((card) => [card.instanceId, card.name, editingDeckIds.has(card.instanceId)]),
  );
  if (
    elements.deckCards &&
    elements.sideboardCards &&
    elements.deckCards.dataset.signature !== deckCardsSignature
  ) {
    elements.deckCards.dataset.signature = deckCardsSignature;
    elements.deckCards.replaceChildren();
    elements.sideboardCards.replaceChildren();
    for (const card of playerState.pool) {
      const selected = editingDeckIds.has(card.instanceId);
      (selected ? elements.deckCards : elements.sideboardCards).append(
        makeDeckCardButton(card, selected),
      );
    }
  }

  const recommendation = workspace?.recommendation;
  if (elements.coachSummary) elements.coachSummary.hidden = !recommendation;
  if (recommendation) {
    if (elements.coachStrategy) {
      elements.coachStrategy.textContent = `${recommendation.strategy} • ${recommendation.primaryColors.join("/") || "Incolore"}${recommendation.splashColors.length ? ` • Splash ${recommendation.splashColors.join("/")}` : ""}`;
    }
    if (elements.coachMana) {
      elements.coachMana.textContent = `${recommendation.manaRationale} ${recommendation.landCountRationale} Source : ${recommendation.provider} (${recommendation.source}).`;
    }
    if (elements.coachRadar) {
      elements.coachRadar.replaceChildren();
      for (const [axis, score] of Object.entries(workspace.evaluation.radar)) {
        const term = document.createElement("dt");
        term.textContent = axis;
        const value = document.createElement("dd");
        value.textContent = String(Math.round(score));
        elements.coachRadar.append(term, value);
      }
    }
    renderReasonList(elements.includedReasons, recommendation.includedReasons, cardsById);
    renderReasonList(elements.excludedReasons, recommendation.excludedReasons, cardsById);
  }
}

function renderPlayerState(playerState) {
  const elements = getElements();
  const previous = currentPlayerState;
  const previousRoundKey = previous ? getRoundKey(previous) : null;
  if (previous && playerState.pool.length > previous.pool.length && !previous.heldByBot) {
    announceAutomaticPick(previous, playerState);
  }
  if (getRoundKey(playerState) !== previousRoundKey) selectedCardInstanceId = null;
  currentPlayerState = playerState;
  clockDeadline =
    playerState.remainingMs === undefined ? null : performance.now() + playerState.remainingMs;
  renderClock();
  if (elements.held) elements.held.hidden = !playerState.heldByBot;
  renderAbsentees(elements.absentees, playerState.absentees ?? []);
  if (elements.cubeList && playerState.workshopRevision && currentLobby?.status === "drafting") {
    elements.cubeList.hidden = false;
    elements.cubeList.textContent = `Liste physique v${String(playerState.workshopRevision)}, figée pour ce draft.`;
  }
  if (elements.draftPanel) elements.draftPanel.hidden = false;
  if (elements.roundTitle) {
    elements.roundTitle.textContent =
      playerState.status === "deckbuilding"
        ? "Draft terminé • Construction du deck"
        : `Pack ${String(playerState.packNumber)} • Choix ${String(playerState.pickNumber)}`;
  }
  if (elements.poolCount) {
    elements.poolCount.textContent = `${String(playerState.pool.length)} carte${playerState.pool.length > 1 ? "s" : ""}`;
  }
  if (elements.roundWaiting) {
    elements.roundWaiting.textContent =
      playerState.status === "deckbuilding"
        ? "Vos 45 cartes sont prêtes pour la construction du deck."
        : playerState.pickSubmitted || playerState.heldByBot
          ? `${playerState.pickSubmitted ? "Choix confirmé. " : ""}En attente de : ${playerState.waitingFor.join(", ") || "personne"}.`
          : playerState.pickSeconds
            ? "À zéro, la carte sélectionnée est confirmée. Sans sélection, le bot choisit pour vous."
            : "Prenez votre temps : aucun chrono et aucun choix automatique.";
    if (playerState.seatsHeldByBot?.length > 0) {
      elements.roundWaiting.textContent += ` Bot remplaçant : ${playerState.seatsHeldByBot.join(", ")}.`;
    }
  }
  if (elements.booster) {
    const language = readCardLanguage();
    const locked = playerState.pickSubmitted || Boolean(playerState.heldByBot);
    const boosterSignature = `${language}:${String(locked)}:${selectedCardInstanceId ?? ""}:${playerState.currentBooster.map(({ instanceId }) => instanceId).join(",")}`;
    if (elements.booster.dataset.signature !== boosterSignature) {
      elements.booster.dataset.signature = boosterSignature;
      elements.booster.replaceChildren();
      for (const card of playerState.currentBooster) {
        const displayName = getCardDisplayName(card, language);
        const button = document.createElement("button");
        button.type = "button";
        button.className = "multi-booster-card";
        button.dataset.instanceId = card.instanceId;
        button.title = displayName;
        button.setAttribute("aria-label", `Choisir ${displayName}`);
        button.disabled = locked;
        button.classList.toggle("is-selected", card.instanceId === selectedCardInstanceId);
        const image = document.createElement("img");
        image.alt = displayName;
        image.loading = "lazy";
        loadImageWithFallback(
          image,
          getCardImageUrl(card, language),
          getCardImageFallbackUrl(card, language),
        );
        const name = document.createElement("span");
        name.textContent = displayName;
        button.append(image, name);
        button.addEventListener("click", () => {
          selectedCardInstanceId = card.instanceId;
          renderPlayerState(currentPlayerState);
        });
        elements.booster.append(button);
      }
    }
  }
  if (elements.draftedPool) {
    const language = readCardLanguage();
    const poolSignature = `${language}:${playerState.pool.map(({ instanceId }) => instanceId).join(",")}`;
    if (elements.draftedPool.dataset.signature !== poolSignature) {
      elements.draftedPool.dataset.signature = poolSignature;
      elements.draftedPool.replaceChildren();
      for (const card of playerState.pool) {
        const displayName = getCardDisplayName(card, language);
        const item = document.createElement("div");
        item.className = "multi-pool-card";
        item.title = displayName;
        const image = document.createElement("img");
        image.alt = displayName;
        image.loading = "lazy";
        loadImageWithFallback(
          image,
          getCardImageUrl(card, language),
          getCardImageFallbackUrl(card, language),
        );
        item.append(image);
        elements.draftedPool.append(item);
      }
    }
  }
  if (elements.confirmPick) {
    elements.confirmPick.hidden = playerState.status !== "drafting";
    elements.confirmPick.disabled =
      commandInFlight ||
      playerState.pickSubmitted ||
      Boolean(playerState.heldByBot) ||
      !selectedCardInstanceId;
  }
  if (elements.abandonDraft) {
    elements.abandonDraft.hidden = playerState.status !== "drafting";
  }
  renderDeckWorkshop(playerState);
}

function announceAutomaticPick(previous, next) {
  if (previous.pickSubmitted || confirmedRoundKey === getRoundKey(previous)) return;
  const known = new Set(previous.pool.map(({ instanceId }) => instanceId));
  const card = next.pool.find(({ instanceId }) => !known.has(instanceId));
  if (!card) return;
  showFeedback(
    `Temps écoulé : le bot a choisi ${getCardDisplayName(card, readCardLanguage())} pour vous.`,
  );
}

function renderAbsentees(container, absentees) {
  if (!container) return;
  const signature = JSON.stringify(absentees);
  if (container.dataset.signature === signature) return;
  container.dataset.signature = signature;
  container.replaceChildren(
    ...absentees.map(({ participantId, displayName }) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "multi-secondary-btn";
      button.textContent = `${displayName} est absent : confier son siège au bot`;
      button.addEventListener("click", () => void handOverSeat(participantId, displayName));
      return button;
    }),
  );
}

/** Counts down between two polls and confirms the selected card when the time is over. */
function renderClock() {
  const { clock } = getElements();
  if (!clock) return;
  clock.hidden = clockDeadline === null;
  if (clockDeadline === null) return;
  const seconds = Math.max(0, Math.ceil((clockDeadline - performance.now()) / 1_000));
  const text = `${String(Math.floor(seconds / 60))}:${String(seconds % 60).padStart(2, "0")}`;
  if (clock.textContent !== text) clock.textContent = text;
  clock.classList.toggle("is-urgent", seconds <= URGENT_SECONDS);
  if (seconds > 0 || !currentPlayerState || !selectedCardInstanceId) return;
  const roundKey = getRoundKey(currentPlayerState);
  if (currentPlayerState.pickSubmitted || commandInFlight || expiredRoundKey === roundKey) return;
  expiredRoundKey = roundKey;
  void confirmPick();
}

/**
 * Sends a command about the current round. A conflict only means that another player acted first:
 * the state is read again and the command retried while it still makes sense.
 */
async function sendRoundCommand(path, body, stillApplies, failure) {
  const resumeToken = readResumeToken();
  if (!resumeToken || !currentPlayerState || commandInFlight) return false;
  commandInFlight = true;
  const generation = viewGeneration;
  try {
    for (let attempt = 1; ; attempt += 1) {
      const response = await fetch(`/api/multiplayer/${path}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resumeToken}`,
          "Content-Type": "application/json",
          "Idempotency-Key": crypto.randomUUID(),
        },
        body: JSON.stringify({ ...body, expectedRevision: currentPlayerState.revision }),
      });
      const payload = await response.json();
      if (generation !== viewGeneration) return false;
      if (response.ok && payload.ok) {
        commandInFlight = false;
        if (path === "pick") confirmedRoundKey = getRoundKey(currentPlayerState);
        renderPlayerState(payload.state);
        return true;
      }
      if (payload.error?.code !== "REVISION_CONFLICT" || attempt === MAX_COMMAND_ATTEMPTS) {
        throw new Error(payload.error?.message ?? failure);
      }
      await refreshPlayerState(true);
      if (generation !== viewGeneration || !stillApplies(currentPlayerState)) return false;
    }
  } catch (error) {
    commandInFlight = false;
    showFeedback(error instanceof Error ? error.message : failure, true);
    await refreshPlayerState(true);
    return false;
  } finally {
    commandInFlight = false;
  }
}

async function handOverSeat(participantId, displayName) {
  const done = await sendRoundCommand(
    "seat/hand-over",
    { participantId },
    ({ absentees }) => absentees.some((absentee) => absentee.participantId === participantId),
    "Impossible de confier ce siège.",
  );
  if (done) showFeedback(`Le bot joue pour ${displayName}, qui peut reprendre la main.`);
}

async function reclaimSeat() {
  const done = await sendRoundCommand(
    "seat/reclaim",
    {},
    ({ heldByBot }) => heldByBot,
    "Impossible de reprendre la main.",
  );
  if (done) showFeedback("Vous avez repris votre siège.");
}

async function refreshPlayerState(silent = false) {
  const resumeToken = readResumeToken();
  if (!resumeToken) return;
  const generation = viewGeneration;
  try {
    const response = await fetch("/api/multiplayer/state", {
      cache: "no-store",
      headers: { Authorization: `Bearer ${resumeToken}` },
    });
    const payload = await response.json();
    if (!response.ok || !payload.ok) {
      throw new Error(payload.error?.message ?? "Session indisponible.");
    }
    if (generation !== viewGeneration) return;
    // An answer sent before the last command must not bring the previous round back.
    const { sessionId, revision } = payload.state;
    if (currentPlayerState?.sessionId === sessionId && revision < currentPlayerState.revision) {
      return;
    }
    renderPlayerState(payload.state);
  } catch (error) {
    if (!silent) {
      showFeedback(error instanceof Error ? error.message : "Session indisponible.", true);
    }
  }
}

function renderMissingSalon() {
  const elements = getElements();
  salonMissing = true;
  clearSeat();
  renderSalons();
  for (const panel of [elements.lobbyGrid, elements.resumePanel, elements.draftPanel]) {
    if (panel) panel.hidden = true;
  }
  if (elements.status) elements.status.textContent = "Salon introuvable";
  showFeedback("Ce Salon n'existe pas. Vérifiez le lien d'invitation avec votre ami.", true);
}

const readSeconds = (select) => (select?.value ? { pickSeconds: Number(select.value) } : {});

async function openSalon() {
  const elements = getElements();
  const playerName = elements.salonName.value.trim();
  if (!playerName) {
    showFeedback("Choisissez un nom avant d'ouvrir un Salon.", true);
    return;
  }
  elements.openSalonButton.disabled = true;
  showFeedback("");
  try {
    const response = await fetch("/api/multiplayer/salons", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
      body: JSON.stringify({
        playerName,
        cubeKey: elements.salonCube.value,
        ...readSeconds(elements.salonSeconds),
      }),
    });
    const payload = await response.json();
    if (!response.ok || !payload.ok) {
      throw new Error(payload.error?.message ?? "Impossible d'ouvrir ce Salon.");
    }
    showSalon(payload.state.lobbyId);
    saveSeat(payload.resumeToken, payload.participantId, payload.state.cubeKey);
    elements.openSalon.open = false;
    renderLobby(payload.state);
    showFeedback("Salon ouvert. Envoyez le lien d'invitation à vos amis.");
  } catch (error) {
    showFeedback(error instanceof Error ? error.message : "Impossible d'ouvrir ce Salon.", true);
  } finally {
    elements.openSalonButton.disabled = false;
  }
}

async function copyInvite() {
  const { inviteLink } = getElements();
  if (!inviteLink?.value) return;
  try {
    await navigator.clipboard.writeText(inviteLink.value);
    showFeedback("Lien d'invitation copié.");
  } catch {
    inviteLink.select();
    showFeedback("Copie bloquée par le navigateur : le lien est sélectionné.", true);
  }
}

async function refreshLobby() {
  const generation = viewGeneration;
  try {
    const query = activeSalonId ? `?salon=${encodeURIComponent(activeSalonId)}` : "";
    const response = await fetch(`/api/multiplayer/lobby${query}`, { cache: "no-store" });
    const payload = await response.json();
    if (generation !== viewGeneration) return;
    if (payload.error?.code === "SALON_NOT_FOUND") {
      renderMissingSalon();
      return;
    }
    if (!response.ok || !payload.ok) {
      throw new Error(payload.error?.message ?? "Salon indisponible");
    }
    if (generation !== viewGeneration) return;
    renderLobby(payload.state);
  } catch (error) {
    showFeedback(error instanceof Error ? error.message : "Salon indisponible", true);
  }
}

async function joinLobby() {
  const elements = getElements();
  const participantId = readParticipantId();
  const isParticipant = currentLobby?.participants.some(
    (participant) => participant.participantId === participantId,
  );
  if (isParticipant) {
    await changeCube();
    return;
  }
  const playerName = elements.playerName?.value.trim() ?? "";
  if (!playerName || !currentLobby) {
    showFeedback("Choisissez un nom avant de rejoindre le Salon.", true);
    return;
  }
  elements.joinButton.disabled = true;
  showFeedback("");
  try {
    const response = await fetch("/api/multiplayer/lobby/join", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": crypto.randomUUID(),
      },
      body: JSON.stringify({
        playerName,
        expectedRevision: currentLobby.revision,
        ...(activeSalonId ? { salonId: activeSalonId } : {}),
        ...(currentLobby.participants.length === 0
          ? { cubeKey: elements.cubeSelect?.value, ...readSeconds(elements.clockSelect) }
          : {}),
      }),
    });
    const payload = await response.json();
    if (!response.ok || !payload.ok) {
      throw new Error(payload.error?.message ?? "Impossible de rejoindre le Salon.");
    }
    saveSeat(payload.resumeToken, payload.participantId, payload.state.cubeKey);
    renderLobby(payload.state);
    showFeedback("Vous avez rejoint le Salon.");
  } catch (error) {
    showFeedback(
      error instanceof Error ? error.message : "Impossible de rejoindre le Salon.",
      true,
    );
    await refreshLobby();
  } finally {
    if (elements.joinButton) elements.joinButton.disabled = false;
  }
}

async function changeCube() {
  const elements = getElements();
  const resumeToken = readResumeToken();
  const cubeKey = elements.cubeSelect?.value;
  if (!resumeToken || !cubeKey || !currentLobby) return;
  elements.joinButton.disabled = true;
  showFeedback("");
  try {
    const response = await fetch("/api/multiplayer/lobby/cube", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resumeToken}`,
        "Content-Type": "application/json",
        "Idempotency-Key": crypto.randomUUID(),
      },
      body: JSON.stringify({
        cubeKey,
        pickSeconds: readSeconds(elements.clockSelect).pickSeconds ?? null,
        expectedRevision: currentLobby.revision,
      }),
    });
    const payload = await response.json();
    if (!response.ok || !payload.ok) {
      throw new Error(payload.error?.message ?? "Impossible de changer le cube.");
    }
    renderLobby(payload.state);
    delete elements.cubeSelect.dataset.userSelected;
    showFeedback("Les réglages du Salon sont enregistrés.");
  } catch (error) {
    showFeedback(error instanceof Error ? error.message : "Impossible de changer le cube.", true);
    await refreshLobby();
  } finally {
    if (elements.joinButton) elements.joinButton.disabled = false;
  }
}

async function copyResumeCode() {
  const { resumeCode, copyResume } = getElements();
  if (!resumeCode?.value) return;
  await navigator.clipboard.writeText(resumeCode.value);
  if (copyResume) {
    copyResume.textContent = "Copié ✓";
    window.setTimeout(() => {
      copyResume.textContent = "Copier le code";
    }, 1_500);
  }
}

async function setReady() {
  const elements = getElements();
  const resumeToken = readResumeToken();
  const participantId = readParticipantId();
  const participant = currentLobby?.participants.find(
    (candidate) => candidate.participantId === participantId,
  );
  if (!resumeToken || !participant || !currentLobby) return;
  elements.readyButton.disabled = true;
  showFeedback("");
  try {
    const response = await fetch("/api/multiplayer/ready", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resumeToken}`,
        "Content-Type": "application/json",
        "Idempotency-Key": crypto.randomUUID(),
      },
      body: JSON.stringify({
        ready: !participant.ready,
        expectedRevision: currentLobby.revision,
      }),
    });
    const payload = await response.json();
    if (!response.ok || !payload.ok) {
      throw new Error(payload.error?.message ?? "Impossible de confirmer votre accord.");
    }
    renderLobby(payload.state);
  } catch (error) {
    showFeedback(
      error instanceof Error ? error.message : "Impossible de confirmer votre accord.",
      true,
    );
    await refreshLobby();
  }
}

async function leaveLobby() {
  const elements = getElements();
  const resumeToken = readResumeToken();
  if (!resumeToken || !currentLobby) return;
  elements.leaveButton.disabled = true;
  showFeedback("");
  try {
    const response = await fetch("/api/multiplayer/lobby/leave", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resumeToken}`,
        "Content-Type": "application/json",
        "Idempotency-Key": crypto.randomUUID(),
      },
      body: JSON.stringify({ expectedRevision: currentLobby.revision }),
    });
    const payload = await response.json();
    if (!response.ok || !payload.ok) {
      throw new Error(payload.error?.message ?? "Impossible de quitter le Salon.");
    }
    clearSeat();
    renderLobby(payload.state);
    showFeedback("Vous avez quitté le Salon.");
  } catch (error) {
    showFeedback(error instanceof Error ? error.message : "Impossible de quitter le Salon.", true);
    await refreshLobby();
  } finally {
    if (elements.leaveButton) elements.leaveButton.disabled = false;
  }
}

async function confirmPick() {
  if (!currentPlayerState || !selectedCardInstanceId || commandInFlight) return;
  const { packNumber, pickNumber } = currentPlayerState;
  const { confirmPick: button } = getElements();
  if (button) button.disabled = true;
  await sendRoundCommand(
    "pick",
    { cardInstanceId: selectedCardInstanceId, packNumber, pickNumber },
    (state) =>
      !state.pickSubmitted && state.packNumber === packNumber && state.pickNumber === pickNumber,
    "Impossible de confirmer ce choix.",
  );
  await refreshLobby();
}

async function recommendDeck() {
  const resumeToken = readResumeToken();
  const elements = getElements();
  if (!resumeToken || !currentPlayerState) return;
  elements.recommendDeck.disabled = true;
  showFeedback("Le Coach analyse les 45 cartes…");
  try {
    const response = await fetch("/api/multiplayer/deck/recommend", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resumeToken}`,
        "Content-Type": "application/json",
        "Idempotency-Key": crypto.randomUUID(),
      },
      body: JSON.stringify({ expectedRevision: currentPlayerState.revision }),
    });
    const payload = await response.json();
    if (!response.ok || !payload.ok) {
      throw new Error(payload.error?.message ?? "Le Coach n'a pas pu proposer de liste.");
    }
    editingWorkspaceRevision = null;
    await refreshPlayerState();
    showFeedback(
      payload.workspace.recommendation.source === "external"
        ? "Recommandation de l’IA validée localement."
        : "Recommandation locale prête : le Coach externe était indisponible ou invalide.",
    );
  } catch (error) {
    showFeedback(error instanceof Error ? error.message : "Coach indisponible.", true);
    await refreshPlayerState(true);
  } finally {
    if (elements.recommendDeck) elements.recommendDeck.disabled = false;
  }
}

function updateBasicLand(name, value) {
  editingBasicLands = {
    ...editingBasicLands,
    [name]: Math.max(0, Number.parseInt(value, 10) || 0),
  };
  renderDeckWorkshop(currentPlayerState);
}

async function saveDeck(finalize) {
  const resumeToken = readResumeToken();
  const elements = getElements();
  if (!resumeToken || !currentPlayerState) return;
  const button = finalize ? elements.finalizeDeck : elements.analyzeDeck;
  if (button) button.disabled = true;
  try {
    const response = await fetch("/api/multiplayer/deck", {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${resumeToken}`,
        "Content-Type": "application/json",
        "Idempotency-Key": crypto.randomUUID(),
      },
      body: JSON.stringify({
        expectedRevision: currentPlayerState.revision,
        maindeckCardInstanceIds: [...editingDeckIds],
        basicLands: editingBasicLands,
        finalize,
        landCountRationale: elements.landRationale?.value.trim() || undefined,
      }),
    });
    const payload = await response.json();
    if (!response.ok || !payload.ok) {
      throw new Error(payload.error?.message ?? "La Liste n'a pas pu être validée.");
    }
    editingWorkspaceRevision = null;
    await refreshPlayerState();
    showFeedback(finalize ? "Liste finale verrouillée et prête pour MTGA." : "Analyse recalculée.");
  } catch (error) {
    showFeedback(error instanceof Error ? error.message : "Validation impossible.", true);
    await refreshPlayerState(true);
  } finally {
    renderDeckWorkshop(currentPlayerState);
  }
}

async function fetchMtgaExport() {
  const resumeToken = readResumeToken();
  if (!resumeToken) throw new Error("Code de reprise manquant.");
  const response = await fetch("/api/multiplayer/deck/export.mtga", {
    cache: "no-store",
    headers: { Authorization: `Bearer ${resumeToken}` },
  });
  if (!response.ok) {
    const payload = await response.json();
    const incompatibleCards = payload.error?.details?.incompatibleCards;
    const detail = Array.isArray(incompatibleCards)
      ? incompatibleCards
          .map((card) => `${card.name ?? card.cardInstanceId}: ${card.reason ?? "incompatible"}`)
          .join(" ; ")
      : "";
    throw new Error(
      `${payload.error?.message ?? "Export MTGA incompatible."}${detail ? ` ${detail}` : ""}`,
    );
  }
  return response.text();
}

async function copyMtgaExport() {
  try {
    await navigator.clipboard.writeText(await fetchMtgaExport());
    showFeedback("Liste MTGA copiée.");
  } catch (error) {
    showFeedback(error instanceof Error ? error.message : "Copie impossible.", true);
  }
}

async function downloadMtgaExport() {
  try {
    const text = await fetchMtgaExport();
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "draftmaster-deck.mtga.txt";
    anchor.click();
    URL.revokeObjectURL(url);
    showFeedback("Liste MTGA téléchargée.");
  } catch (error) {
    showFeedback(error instanceof Error ? error.message : "Téléchargement impossible.", true);
  }
}

async function fetchTournamentDeckExport() {
  const resumeToken = readResumeToken();
  if (!resumeToken) throw new Error("Code de reprise manquant.");
  const response = await fetch("/api/multiplayer/deck/export.tournament.txt", {
    cache: "no-store",
    headers: { Authorization: `Bearer ${resumeToken}` },
  });
  if (!response.ok) {
    const payload = await response.json();
    throw new Error(payload.error?.message ?? "Export pour tournoi indisponible.");
  }
  return response.text();
}

async function copyTournamentDeckExport() {
  try {
    await navigator.clipboard.writeText(await fetchTournamentDeckExport());
    showFeedback("Liste pour tournoi copiée.");
  } catch (error) {
    showFeedback(error instanceof Error ? error.message : "Copie impossible.", true);
  }
}

async function downloadTournamentDeckExport() {
  try {
    const text = await fetchTournamentDeckExport();
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "draftmaster-tournoi-deck.txt";
    anchor.click();
    URL.revokeObjectURL(url);
    showFeedback("Liste pour tournoi téléchargée.");
  } catch (error) {
    showFeedback(error instanceof Error ? error.message : "Téléchargement impossible.", true);
  }
}

/** A physical list prints its exact editions; Arena availability never matters on paper. */
async function printDeck() {
  try {
    const { deckWorkspace, pool, workshopRevision } = currentPlayerState ?? {};
    if (!workshopRevision && !pool?.every((card) => card.lang && card.doubleFaced !== undefined)) {
      printList(await fetchTournamentDeckExport());
      return;
    }
    const kept = new Set(deckWorkspace.maindeckCardInstanceIds);
    printDraft(
      pool
        .filter((card) => kept.has(card.instanceId))
        .map((card) => ({ ...card, workshopPrint: card.printingId })),
      deckWorkspace.basicLands,
    );
  } catch (error) {
    showFeedback(error instanceof Error ? error.message : "Impression impossible.", true);
  }
}

async function createTournament() {
  const { createTournament: button } = getElements();
  const resumeToken = readResumeToken();
  if (!button || !resumeToken) return;
  button.disabled = true;
  showFeedback("");
  try {
    const response = await fetch("/api/tournaments/from-draft", {
      method: "POST",
      headers: { Authorization: `Bearer ${resumeToken}` },
    });
    const payload = await response.json();
    if (!response.ok || !payload.ok) {
      throw new Error(payload.error?.message ?? "Impossible de créer le tournoi.");
    }
    const missing = payload.missingDecks.join(", ");
    window.dispatchEvent(
      new CustomEvent("draftmaster-tournament", {
        detail: {
          tournamentId: payload.tournament.tournamentId,
          message: missing
            ? `Tournoi prêt. Decks à compléter : ${missing}. Ces joueurs les ajoutent en finalisant leur liste, puis « Créer le tournoi ».`
            : "Tournoi prêt : joueurs et decks du draft sont inscrits.",
        },
      }),
    );
  } catch (error) {
    showFeedback(
      error instanceof Error ? error.message : "Impossible de créer le tournoi.",
      true,
    );
  } finally {
    button.disabled = false;
  }
}

async function resumeWithCode() {
  const elements = getElements();
  const resumeToken = elements.importCode?.value.trim();
  if (!resumeToken) {
    showFeedback("Collez votre code privé pour reprendre le siège.", true);
    return;
  }
  try {
    const response = await fetch("/api/multiplayer/state", {
      cache: "no-store",
      headers: { Authorization: `Bearer ${resumeToken}` },
    });
    const payload = await response.json();
    if (!response.ok || !payload.ok) {
      throw new Error(payload.error?.message ?? "Ce code de reprise est invalide.");
    }
    // The code of a private Salon starts with the identifier of that Salon.
    showSalon(resumeToken.includes(".") ? resumeToken.split(".", 1)[0] : null);
    saveSeat(resumeToken, payload.state.participantId);
    renderPlayerState(payload.state);
    await refreshLobby();
    showFeedback("Siège repris sur cet appareil.");
  } catch (error) {
    showFeedback(error instanceof Error ? error.message : "Ce code de reprise est invalide.", true);
  }
}

async function abandonDraft() {
  const resumeToken = readResumeToken();
  if (
    !resumeToken ||
    !currentPlayerState ||
    !window.confirm(
      "Abandonner ce draft pour tout le groupe ? Les choix ne seront pas réutilisés et le Salon sera libéré.",
    )
  ) {
    return;
  }
  try {
    const response = await fetch("/api/multiplayer/abandon", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resumeToken}`,
        "Content-Type": "application/json",
        "Idempotency-Key": crypto.randomUUID(),
      },
      body: JSON.stringify({ expectedRevision: currentPlayerState.revision, confirmed: true }),
    });
    const payload = await response.json();
    if (!response.ok || !payload.ok) {
      throw new Error(payload.error?.message ?? "Impossible d'abandonner cette Session.");
    }
    clearSeat();
    renderLobby(payload.state);
    showFeedback("Draft abandonné. Le Salon est prêt pour un nouveau groupe.");
  } catch (error) {
    showFeedback(error instanceof Error ? error.message : "Impossible d'abandonner.", true);
  }
}

export function initMultiplayerDraftView() {
  if (!initialized) {
    initialized = true;
    getElements().joinButton?.addEventListener("click", () => void joinLobby());
    const { cubeSelect, clockSelect, salonCube, salonSeconds } = getElements();
    for (const select of [cubeSelect, clockSelect]) {
      select?.addEventListener("change", () => {
        cubeSelect.dataset.userSelected = "true";
      });
    }
    if (cubeSelect && salonCube) salonCube.innerHTML = cubeSelect.innerHTML;
    if (clockSelect && salonSeconds) salonSeconds.innerHTML = clockSelect.innerHTML;
    getElements().openSalonForm?.addEventListener("submit", (event) => {
      event.preventDefault();
      void openSalon();
    });
    getElements().copyInvite?.addEventListener("click", () => void copyInvite());
    getElements().reclaimSeat?.addEventListener("click", () => void reclaimSeat());
    getElements().copyResume?.addEventListener("click", () => void copyResumeCode());
    getElements().readyButton?.addEventListener("click", () => void setReady());
    getElements().leaveButton?.addEventListener("click", () => void leaveLobby());
    getElements().confirmPick?.addEventListener("click", () => void confirmPick());
    getElements().importResume?.addEventListener("click", () => void resumeWithCode());
    getElements().abandonDraft?.addEventListener("click", () => void abandonDraft());
    getElements().recommendDeck?.addEventListener("click", () => void recommendDeck());
    getElements().analyzeDeck?.addEventListener("click", () => void saveDeck(false));
    getElements().finalizeDeck?.addEventListener("click", () => void saveDeck(true));
    document.getElementById("multi-print")?.addEventListener("click", () => void printDeck());
    getElements().createTournament?.addEventListener("click", () => void createTournament());
    getElements().copyExport?.addEventListener("click", () => void copyMtgaExport());
    getElements().downloadExport?.addEventListener("click", () => void downloadMtgaExport());
    getElements().copyTournamentExport?.addEventListener(
      "click",
      () => void copyTournamentDeckExport(),
    );
    getElements().downloadTournamentExport?.addEventListener(
      "click",
      () => void downloadTournamentDeckExport(),
    );
    for (const [name, input] of Object.entries(getBasicLandInputs())) {
      input?.addEventListener("input", (event) => updateBasicLand(name, event.target.value));
    }
  }
  viewActive = true;
  viewGeneration++;
  // An invitation names its Salon; coming back through the menu returns to the one on screen.
  showSalon(new URLSearchParams(window.location.search).get("salon") ?? activeSalonId);
  void pollLobby();
  if (readResumeToken()) void refreshPlayerState(true);
  if (pollTimer === null) {
    pollTimer = window.setInterval(() => void pollLobby(), POLL_INTERVAL_MS);
    clockTimer = window.setInterval(renderClock, CLOCK_INTERVAL_MS);
  }
}

/** Stops polling when the view is left; pending answers are ignored. */
export function deactivateMultiplayerDraftView() {
  viewActive = false;
  viewGeneration++;
  if (pollTimer !== null) {
    window.clearInterval(pollTimer);
    window.clearInterval(clockTimer);
    pollTimer = null;
    clockTimer = null;
  }
}

/** One poll at a time, only while the view is shown and the tab is visible. */
async function pollLobby() {
  if (!viewActive || salonMissing || lobbyPollInFlight || document.hidden) return;
  lobbyPollInFlight = true;
  try {
    await refreshLobby();
  } finally {
    lobbyPollInFlight = false;
  }
}

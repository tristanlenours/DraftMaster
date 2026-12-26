// Pick du jour: one first pick from a 15-card pack, then the verdict and everybody's takes.
import { state } from "./app-state.js";
import { loadImageWithFallback } from "./card-image.js";
import { getCardDisplayName, getCardImageFallbackUrl, getCardImageUrl } from "./card-language.js";
import { openCardModal } from "./card-modal.js";
import { CUBE_CONFIGS } from "./cube-config.js";
import { voicesSection } from "./pro-voices-view.js";
import { principleFor, voicesForPack } from "./pro-voices.js";

const API = "/api/daily-pick";
const MAX_TAKE_LENGTH = 280;
const LEVELS = {
  strong: { label: "Premier choix", title: "Premier choix." },
  debatable: { label: "Défendable", title: "Ça se défend." },
  bet: { label: "Pari", title: "C’est un pari." },
  unknown: { label: "Peu de recul", title: "Trop tôt pour trancher." },
};

const el = (id) => document.getElementById(id);
const either = new Intl.ListFormat("fr", { type: "disjunction" });
const together = new Intl.ListFormat("fr", { type: "conjunction" });
const longDay = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

let mode = "daily";
let pack = null; // { date?, days?, seed?, cube, cards, players?, canRecord?, result }
let selected = null;
let request = 0;
let wired = false;
const practiceTally = { played: 0, strong: 0 };

function remember(key, value) {
  try {
    if (value !== undefined) localStorage.setItem(`lmcdeu_pick_${key}`, value);
    return localStorage.getItem(`lmcdeu_pick_${key}`);
  } catch {
    return value ?? null; // Private browsing: the pick still counts for this visit.
  }
}

let memberId = null;
function member() {
  memberId ??= remember("member") ?? remember("member", crypto.randomUUID());
  return memberId;
}

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function button(text, className, onClick) {
  const element = node("button", className, text);
  element.type = "button";
  element.addEventListener("click", onClick);
  return element;
}

const cardOf = (oracleId) => state.cards.find((card) => card.oracleId === oracleId);
const nameOf = (oracleId) => {
  const card = cardOf(oracleId);
  return card ? getCardDisplayName(card, state.cardLanguage) : "cette carte";
};

function paint(image, oracleId) {
  const card = cardOf(oracleId);
  if (!card) return;
  loadImageWithFallback(
    image,
    getCardImageUrl(card, state.cardLanguage),
    getCardImageFallbackUrl(card, state.cardLanguage),
  );
}

async function call(path, body) {
  const response = await fetch(API + path, {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : { "X-Guild-Member": member() },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const answer = await response.json().catch(() => null);
  if (!answer?.ok) throw new Error(answer?.error ?? "Le serveur ne répond pas. Réessayez.");
  return answer;
}

/** Loads a pack; a slower, older request never replaces a newer one. */
async function load(fetchPack) {
  const turn = ++request;
  pack = null;
  selected = null;
  render();
  try {
    const next = await fetchPack();
    if (turn !== request) return;
    pack = next;
    render();
  } catch (error) {
    if (turn === request) renderFailure(error.message, () => load(fetchPack));
  }
}

const loadDay = (date) => load(() => call(date ? `?date=${date}` : ""));

function loadPractice() {
  const seed = crypto.randomUUID();
  const cube = el("pack-cube").value;
  return load(async () => ({
    seed,
    ...(await call(`/practice?${new URLSearchParams({ cube, seed })}`)),
    result: null,
  }));
}

function setMode(next) {
  if (mode === next && pack) return;
  mode = next;
  void (mode === "daily" ? loadDay() : loadPractice());
}

// --- Drawing

function renderHead() {
  const daily = mode === "daily";
  el("pack-mode-daily").setAttribute("aria-pressed", String(daily));
  el("pack-mode-practice").setAttribute("aria-pressed", String(!daily));
  el("pack-days").hidden = !daily;
  el("pack-practice").hidden = daily;
  const cubeName = pack ? (CUBE_CONFIGS[pack.cube.cubeKey]?.name ?? pack.cube.name) : "";
  if (!daily) {
    el("pack-intro").textContent =
      practiceTally.played === 0
        ? "Des boosters à volonté, sans enregistrement. Plusieurs bons choix à chaque fois."
        : `${practiceTally.strong} premier${practiceTally.strong > 1 ? "s" : ""} choix sur ${practiceTally.played} booster${practiceTally.played > 1 ? "s" : ""} depuis votre arrivée.`;
    return;
  }
  el("pack-intro").textContent = pack
    ? `Un booster du ${cubeName}, le même pour toute la guilde. Vous prenez quoi ?`
    : "Un booster, le même pour toute la guilde. Vous prenez quoi ?";
  const position = pack ? pack.days.indexOf(pack.date) : 0;
  el("pack-day").textContent = !pack
    ? ""
    : position === 0
      ? "Aujourd’hui"
      : longDay.format(new Date(`${pack.date}T00:00:00Z`));
  el("pack-newer").disabled = !pack || position === 0;
  el("pack-older").disabled = !pack || position === pack.days.length - 1;
}

function renderCards() {
  const list = el("pack-cards");
  const result = pack?.result;
  list.classList.toggle("is-revealed", Boolean(result));
  if (!pack) {
    list.replaceChildren(...Array.from({ length: 15 }, () => node("li", "pack-slot")));
    return;
  }
  list.replaceChildren(
    ...pack.cards.map((oracleId, index) => {
      const item = node("li");
      item.style.setProperty("--order", index);
      item.dataset.card = oracleId;
      const pick = button(undefined, "pack-card", () => {
        if (pack.result) {
          state.activeCubeKey = pack.cube.cubeKey;
          openCardModal(cardOf(oracleId));
        } else select(oracleId);
      });
      const image = node("img");
      image.alt = "";
      image.width = 488;
      image.height = 680;
      paint(image, oracleId);
      pick.append(image);
      item.append(pick);
      if (result) {
        const { level } = result.ratings.find((rating) => rating.oracleId === oracleId);
        const voices = result.picks.filter((entry) => entry.oracleId === oracleId).length;
        const label = node("span", "pack-level", LEVELS[level].label);
        item.dataset.level = level;
        item.classList.toggle("is-mine", result.picked === oracleId);
        if (voices > 0) label.append(node("b", "", String(voices)));
        item.append(label);
        pick.setAttribute(
          "aria-label",
          `${nameOf(oracleId)}, ${LEVELS[level].label}${voices ? `, choisie ${voices} fois` : ""}. Lire la fiche`,
        );
      } else {
        pick.setAttribute("aria-label", nameOf(oracleId));
        pick.setAttribute("aria-pressed", String(selected === oracleId));
      }
      return item;
    }),
  );
}

/** Selecting only touches the two cards concerned, so images never flicker. */
function select(oracleId) {
  selected = oracleId;
  for (const item of el("pack-cards").children)
    item.firstElementChild.setAttribute("aria-pressed", String(item.dataset.card === oracleId));
  renderPanel();
}

function takeField(value) {
  const label = node("label", "pack-field", "Votre take");
  const area = node("textarea");
  area.name = "take";
  area.rows = 3;
  area.maxLength = MAX_TAKE_LENGTH;
  area.placeholder = "Pourquoi celle-là ? (facultatif)";
  area.value = value;
  label.append(area);
  return label;
}

function choiceForm() {
  const recorded = mode === "daily" && pack.canRecord;
  const form = node("form", "pack-choice");
  const image = node("img", "pack-large");
  image.alt = nameOf(selected);
  paint(image, selected);
  const fields = node("div", "pack-fields");
  fields.append(node("h2", "", nameOf(selected)));
  if (recorded) {
    const label = node("label", "pack-field", "Votre nom");
    const input = node("input");
    input.name = "name";
    input.maxLength = 24;
    input.required = true;
    input.autocomplete = "nickname";
    input.value = remember("name") ?? "";
    label.append(input);
    fields.append(label, takeField(""));
  } else if (mode === "daily") {
    fields.append(
      node(
        "p",
        "pack-note",
        "Vous n’êtes pas connecté à la guilde : votre choix ne sera pas compté.",
      ),
    );
  }
  const error = node("p", "pack-error");
  error.setAttribute("role", "alert");
  const confirm = node("button", "btn-primary-action", "Prendre cette carte");
  confirm.type = "submit";
  const row = node("div", "pack-buttons");
  row.append(
    confirm,
    button("Continuer à regarder", "btn-quiet pack-dismiss", () => select(null)),
  );
  fields.append(error, row);
  form.append(image, fields);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    if (recorded) remember("name", data.name.trim());
    confirm.disabled = true;
    void send(data).catch((failure) => {
      error.textContent = failure.message;
      confirm.disabled = false;
    });
  });
  return form;
}

async function send(fields) {
  const current = pack;
  const oracleId = selected;
  const answer =
    mode === "daily"
      ? await call("", { ...fields, date: current.date, member: member(), oracleId })
      : await call("/practice", { cube: current.cube.cubeKey, seed: current.seed, oracleId });
  if (pack !== current) return;
  pack = { ...current, result: answer.result };
  selected = null;
  if (mode === "practice") {
    practiceTally.played += 1;
    if (levelOf(answer.result) === "strong") practiceTally.strong += 1;
  }
  render();
  el("pack-panel").querySelector("h2")?.focus({ preventScroll: true });
  if (matchMedia("(max-width: 900px)").matches) el("pack-panel").scrollIntoView({ block: "start" });
}

const levelOf = (result) => result.ratings.find(({ oracleId }) => oracleId === result.picked).level;

function verdictText(result) {
  const others = result.ratings
    .filter(({ level, oracleId }) => level === "strong" && oracleId !== result.picked)
    .sort((left, right) => left.rank - right.rank)
    .map(({ oracleId }) => nameOf(oracleId));
  const shown = others.slice(0, 3);
  if (others.length > 3) shown[2] = `${others.length - 2} autres cartes`;
  const list = either.format(shown);
  const mine = nameOf(result.picked);
  switch (levelOf(result)) {
    case "strong":
      return others.length > 0
        ? `${mine} est un excellent départ. ${together.format(shown)} ${others.length > 1 ? "se valaient" : "se valait"} aussi.`
        : `${mine} se détache nettement du reste du booster.`;
    case "debatable":
      return `Les drafteurs préfèrent souvent ${list}, mais ${mine} garde de vrais partisans.`;
    case "bet":
      return `Les drafteurs partent plutôt sur ${list}. Vous avez une bonne raison de prendre ${mine} ? C’est elle qui nous intéresse.`;
    default:
      return `${mine} a été choisie moins de 500 fois sur CubeCobra. Les valeurs sûres ici : ${list}.`;
  }
}

function takesList(result) {
  const box = node("section", "pack-takes");
  const count = result.picks.length;
  box.append(node("h3", "", count > 1 ? `Les ${count} choix de la guilde` : "Vous ouvrez le bal"));
  if (count === 1)
    box.append(node("p", "pack-note", "Les choix des autres apparaîtront ici. Revenez plus tard."));
  const list = node("ul");
  for (const entry of [...result.picks].sort(
    (a, b) => Number(Boolean(b.take)) - Number(Boolean(a.take)),
  )) {
    const item = node("li");
    const line = node("p", "pack-take-by");
    line.append(node("b", "", entry.mine ? `${entry.name} (vous)` : entry.name));
    line.append(` prend ${nameOf(entry.oracleId)}`);
    item.append(line);
    if (entry.take) item.append(node("blockquote", "", entry.take));
    list.append(item);
  }
  box.append(list);
  return box;
}

/** The picked card speaks first, then the others from the best rated down. */
function prosSection(result) {
  const byRank = [...result.ratings].sort(
    (left, right) => (left.rank ?? Infinity) - (right.rank ?? Infinity),
  );
  const order = [result.picked, ...byRank.map(({ oracleId }) => oracleId)];
  const cards = [...new Set(order)].map(cardOf).filter(Boolean);
  const entries = voicesForPack(cards.map(({ name }) => name)).map(({ name, voice }) => ({
    voice,
    about: nameOf(cards.find((card) => card.name === name).oracleId),
  }));
  if (entries.length > 0) return voicesSection("Ce qu’en disent les pros", entries);
  return voicesSection("Un conseil de pro", [{ voice: principleFor(pack.seed ?? pack.date) }]);
}

function takeEditor(result) {
  const mine = result.picks.find((entry) => entry.mine);
  const form = node("form", "pack-edit");
  const area = takeField(mine.take);
  const save = node("button", "btn-quiet", mine.take ? "Modifier mon take" : "Publier mon take");
  save.type = "submit";
  const status = node("p", "pack-error");
  status.setAttribute("role", "alert");
  form.append(area, save, status);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const current = pack;
    save.disabled = true;
    call("/take", {
      date: current.date,
      member: member(),
      take: area.querySelector("textarea").value,
    })
      .then((answer) => {
        if (pack !== current) return;
        pack = { ...current, result: answer.result };
        renderPanel();
      })
      .catch((failure) => {
        status.textContent = failure.message;
        save.disabled = false;
      });
  });
  return form;
}

function renderPanel() {
  const panel = el("pack-panel");
  const result = pack?.result;
  panel.classList.toggle("is-choosing", Boolean(selected && !result));
  panel.classList.toggle("is-revealed", Boolean(result));
  if (result) {
    const level = levelOf(result);
    const title = node("h2", "pack-verdict", LEVELS[level].title);
    title.tabIndex = -1;
    panel.dataset.level = level;
    const next =
      mode === "practice"
        ? button("Booster suivant", "btn-primary-action", () => void loadPractice())
        : button("Continuer à l’entraînement", "btn-quiet", () => setMode("practice"));
    panel.replaceChildren(
      title,
      node("p", "pack-why", verdictText(result)),
      ...(result.recorded ? [takesList(result), takeEditor(result)] : []),
      prosSection(result),
      next,
      node(
        "p",
        "pack-note",
        "Verdict tiré des drafts enregistrés sur CubeCobra, tous cubes confondus. Il ne connaît pas les archétypes de ce cube.",
      ),
    );
    return;
  }
  delete panel.dataset.level;
  if (selected) {
    panel.replaceChildren(choiceForm());
    return;
  }
  const waiting = node("p", "pack-why", pack ? "Touchez une carte pour la voir de près." : "");
  const players =
    pack && mode === "daily" && pack.players > 0
      ? `${pack.players} membre${pack.players > 1 ? "s ont" : " a"} déjà choisi. Leurs takes s’affichent après votre choix.`
      : "Le verdict et les takes s’affichent après votre choix.";
  panel.replaceChildren(waiting, node("p", "pack-note", pack ? players : ""));
}

function renderFailure(message, retry) {
  render();
  const text = node("p", "pack-why", message);
  text.setAttribute("role", "alert");
  el("pack-panel").replaceChildren(text, button("Réessayer", "btn-quiet", retry));
}

function render() {
  renderHead();
  renderCards();
  renderPanel();
}

function wire() {
  wired = true;
  el("pack-cube").replaceChildren(
    ...Object.values(CUBE_CONFIGS)
      .filter((config) => !config.guild)
      .map((config) => new Option(config.name, config.key)),
  );
  if ([...el("pack-cube").options].some(({ value }) => value === state.activeCubeKey))
    el("pack-cube").value = state.activeCubeKey;
  el("pack-cube").addEventListener("change", () => void loadPractice());
  el("pack-next").addEventListener("click", () => void loadPractice());
  el("pack-mode-daily").addEventListener("click", () => setMode("daily"));
  el("pack-mode-practice").addEventListener("click", () => setMode("practice"));
  el("pack-older").addEventListener(
    "click",
    () => void loadDay(pack.days[pack.days.indexOf(pack.date) + 1]),
  );
  el("pack-newer").addEventListener(
    "click",
    () => void loadDay(pack.days[pack.days.indexOf(pack.date) - 1]),
  );
}

/** Opens the page. Coming back keeps the pack in play, unless it is an earlier visit's day. */
export async function showDailyPick() {
  if (!wired) wire();
  if (pack && (mode === "practice" || selected)) return;
  await (mode === "daily" ? loadDay(pack?.date) : loadPractice());
}

/** Redraws names and scans after a change of card language. */
export function refreshDailyPick() {
  if (!pack) return;
  const draft = el("pack-panel").querySelector("textarea")?.value;
  render();
  const area = el("pack-panel").querySelector("textarea");
  if (area && draft) area.value = draft;
}

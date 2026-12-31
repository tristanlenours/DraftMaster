// « Mes matchs »: account, results and replays sent by Lumen and Veillée.
import { state } from "./app-state.js";
import {
  RESULTS,
  coloursLabel,
  eventLabel,
  isVeillee,
  ownTurns,
  percent,
  readSignInFragment,
  streakLabel,
  tallyLabel,
} from "./match-text.js";

const PERIODS = [
  ["", "Depuis le début"],
  ["7", "7 derniers jours"],
  ["30", "30 derniers jours"],
  ["90", "90 derniers jours"],
];
const SOURCES = [
  ["", "Arena et Veillée"],
  ["arena", "Magic Arena"],
  ["veillee", "Veillée"],
];
const TABS = [
  ["resume", "Résumé"],
  ["decks", "Decks"],
  ["parties", "Parties"],
  ["drafts", "Drafts"],
];
const DAYS_SHOWN = 30;
const RECENT_SHOWN = 5;
const LINES_SHOWN = 5;

const el = (id) => document.getElementById(id);

// Read at once: the token must leave the address bar, and nothing else may use it.
let arrival = location.pathname === "/matchs" ? readSignInFragment(location.hash) : null;
if (arrival) history.replaceState(null, "", "/matchs");

let account = null; // { player, devices }
let players = [];
let filters = { source: "", period: "", event: "", player: "" };
let tab = "resume";
let visit = 0; // Answers of an earlier screen are dropped.
let detail = null; // { match, turns, turn, frame, draw } of the open game, draft or deck.

// --- Small helpers

function node(tag, className, ...content) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.append(...content.filter((item) => item !== null && item !== undefined));
  return element;
}

function button(text, className, onClick) {
  const element = node("button", className, text);
  element.type = "button";
  element.addEventListener("click", onClick);
  return element;
}

function choice(label, options, value, onChange) {
  const select = node("select", "");
  select.setAttribute("aria-label", label);
  for (const [key, text] of options) select.append(new Option(text, key, false, key === value));
  select.addEventListener("change", () => onChange(select.value));
  return select;
}

async function api(path, body) {
  let response;
  try {
    response = await fetch(`/api/lumen/site${path}`, {
      method: body ? "POST" : "GET",
      ...(body
        ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
        : {}),
    });
  } catch {
    throw new Error("Connexion impossible. Vérifiez votre réseau.");
  }
  const answer = await response.json().catch(() => null);
  if (!response.ok || !answer?.ok)
    throw new Error(answer?.error ?? "Service indisponible. Réessayez dans un instant.");
  return answer;
}

const board = () => el("matches-board");
const show = (...content) => board().replaceChildren(...content);
const problem = (error) => node("p", "matches-error", error.message);

/** Runs an action of the page and says what went wrong next to it. */
async function attempt(place, action) {
  place.replaceChildren();
  try {
    await action();
  } catch (error) {
    place.replaceChildren(problem(error));
  }
}

function status() {
  const place = node("div", "matches-status");
  place.setAttribute("role", "status");
  return place;
}

function colourSymbols(colours) {
  const label = node("span", "matches-colours");
  if (!colours) return label;
  for (const colour of colours) {
    const image = node("img", "");
    image.src = `https://svgs.scryfall.io/card-symbols/${colour}.svg`;
    image.alt = "";
    label.append(image);
  }
  label.append(node("span", "matches-hidden", coloursLabel(colours)));
  return label;
}

const dateOf = (iso, options) =>
  new Date(iso).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", ...options });
const dayLabel = (day) =>
  dateOf(`${day}T12:00:00Z`, { weekday: "long", day: "numeric", month: "long" });

// --- Sign-in

function field(id, type, text, autocomplete) {
  const input = node("input", "");
  Object.assign(input, { id, type, required: true, autocomplete });
  const label = node("label", "", text);
  label.htmlFor = id;
  return { input, label };
}

function signInPanel(message) {
  const place = status();
  if (message) place.append(node("p", "matches-error", message));
  const email = field("matches-email", "email", "Adresse e-mail", "username");
  const password = field("matches-password", "password", "Mot de passe", "current-password");
  const send = node("button", "btn-primary-action", "Se connecter");
  const link = button("Recevoir un lien par e-mail", "btn-quiet", () => {
    if (!email.input.reportValidity()) return;
    void run(async () => {
      await api("/email", { email: email.input.value });
      place.append(
        node(
          "p",
          "",
          "Si ce compte existe, un lien vient de partir. Rien reçu ? Demandez un nouveau mot de passe à l’hôte.",
        ),
      );
    });
  });
  const run = (action) => {
    send.disabled = link.disabled = true;
    return attempt(place, action).finally(() => {
      send.disabled = link.disabled = false;
    });
  };
  const form = node(
    "form",
    "matches-form",
    email.label,
    email.input,
    password.label,
    password.input,
    send,
    link,
    place,
  );
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    void run(async () => {
      await api("/session", { email: email.input.value, password: password.input.value });
      await showMatches();
    });
  });
  return node(
    "section",
    "matches-panel",
    node("h2", "", "Connectez-vous"),
    node(
      "p",
      "",
      "Pas encore de compte ? Demandez-le à l’hôte. Vos parties restent privées tant que vous n’activez pas le partage.",
    ),
    form,
  );
}

// --- Account

function lumenPanel() {
  const place = status();
  const { devices } = account;
  const connectGame = button("Connecter Veillée", "btn-quiet", () => {
    void attempt(place, async () => {
      const { code } = await api("/pairing", {});
      place.append(
        node("p", "matches-code", code),
        node(
          "p",
          "",
          "Tapez ce code dans Veillée. Il sert une seule fois et expire dans dix minutes. Le jeu vous demandera ensuite ce que vous acceptez d’envoyer ici, pour retrouver vos parties et l’améliorer : tout, sans les images, ou rien.",
        ),
      );
    });
  });
  const connect = button("Connecter Lumen", "btn-quiet", () => {
    void attempt(place, async () => {
      const { code } = await api("/pairing", {});
      const link = node("input", "matches-link");
      link.readOnly = true;
      link.value = `${location.origin}#${code}`;
      link.setAttribute("aria-label", "Lien à coller dans Lumen");
      link.addEventListener("focus", () => link.select());
      const copy = button("Copier", "btn-quiet", () => {
        navigator.clipboard
          .writeText(link.value)
          .then(() => {
            copy.textContent = "Copié";
          })
          .catch(() => link.focus());
      });
      place.append(
        node("div", "matches-row", link, copy),
        node(
          "p",
          "",
          "Collez ce lien dans le panneau de Lumen. Il sert une seule fois et expire dans dix minutes.",
        ),
      );
    });
  });
  return node(
    "div",
    "matches-block",
    node("h3", "", "Veillée et Lumen sur vos PC"),
    devices.length > 0
      ? node(
          "ul",
          "matches-devices",
          ...devices.map(({ label, createdAt }) =>
            node(
              "li",
              "",
              `${label || "PC"}, connecté le ${dateOf(createdAt, { day: "numeric", month: "long" })}`,
            ),
          ),
        )
      : node(
          "p",
          "",
          "Aucun PC connecté. Veillée, le jeu, et Lumen, le compagnon Arena, demandent ce compte.",
        ),
    node(
      "div",
      "matches-row",
      connectGame,
      connect,
      devices.length > 0
        ? button("Déconnecter mes PC", "btn-quiet", () => {
            void attempt(place, async () => {
              await api("/disconnect-devices", {});
              await showMatches();
            });
          })
        : null,
    ),
    place,
  );
}

function profilePanel() {
  const place = status();
  const name = node("input", "");
  name.id = "matches-name";
  name.maxLength = 40;
  name.required = true;
  name.value = account.player.displayName;
  const label = node("label", "", "Nom affiché");
  label.htmlFor = name.id;
  const share = node("input", "");
  share.type = "checkbox";
  share.checked = account.player.shareStats;
  const form = node(
    "form",
    "matches-form",
    label,
    name,
    node(
      "label",
      "matches-check",
      share,
      node(
        "span",
        "",
        "Partager mes résultats, mes decks et mes replays avec la guilde. Mes notes restent privées.",
      ),
    ),
    node("button", "btn-quiet", "Enregistrer"),
    place,
  );
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    void attempt(place, async () => {
      const { player } = await api("/profile", {
        displayName: name.value,
        shareStats: share.checked,
      });
      account = { ...account, player };
      place.append(node("p", "", "Enregistré."));
    });
  });
  return node("div", "matches-block", node("h3", "", "Mon profil"), form);
}

function passwordPanel() {
  const place = status();
  const current = field(
    "matches-password-current",
    "password",
    "Mot de passe actuel",
    "current-password",
  );
  const next = field("matches-password-next", "password", "Nouveau mot de passe", "new-password");
  next.input.minLength = 8;
  const form = node(
    "form",
    "matches-form",
    current.label,
    current.input,
    next.label,
    next.input,
    node("button", "btn-quiet", "Changer mon mot de passe"),
    place,
  );
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    void attempt(place, async () => {
      await api("/password", { current: current.input.value, next: next.input.value });
      form.reset();
      place.append(node("p", "", "Mot de passe changé. Vos autres navigateurs sont déconnectés."));
    });
  });
  return node(
    "div",
    "matches-block",
    node("h3", "", "Mon mot de passe"),
    node("p", "", "Il change aussi sur les autres sites où vous utilisez ce compte."),
    form,
  );
}

function leavePanel() {
  const place = status();
  const leave = async (path) => {
    await api(path, {});
    // The site itself may now be closed to this browser: the server decides what comes next.
    location.assign("/matchs");
  };
  return node(
    "div",
    "matches-block",
    node(
      "div",
      "matches-row",
      button("Me déconnecter", "btn-quiet", () => void attempt(place, () => leave("/sign-out"))),
      button("Supprimer mes données", "btn-quiet matches-danger", () => {
        place.replaceChildren(
          node(
            "p",
            "",
            "Votre profil, vos parties, vos drafts et vos replays seront effacés du site, sans retour possible. L’historique de votre PC ne change pas.",
          ),
          node(
            "div",
            "matches-row",
            button(
              "Tout effacer",
              "btn-quiet matches-danger",
              () => void attempt(place, () => leave("/forget")),
            ),
            button("Annuler", "btn-quiet", () => place.replaceChildren()),
          ),
        );
      }),
    ),
    place,
  );
}

function accountPanel(open) {
  const panel = node(
    "details",
    "matches-panel matches-account",
    node("summary", "", `Mon compte : ${account.player.displayName}`),
    node(
      "div",
      "matches-account-body",
      lumenPanel(),
      profilePanel(),
      passwordPanel(),
      leavePanel(),
    ),
  );
  panel.open = open;
  return panel;
}

// --- Statistics

function tile(label, value, note) {
  return node(
    "div",
    "matches-tile",
    node("dt", "", label),
    node("dd", "", node("strong", "", value), node("small", "", note)),
  );
}

function tiles(stats) {
  const { total, onPlay, onDraw } = stats;
  const known = (tally) => (tally.winRate === null ? "Aucune partie" : tallyLabel(tally));
  return node(
    "dl",
    "matches-tiles",
    tile("Victoires", percent(total.winRate), tallyLabel(total)),
    tile("En commençant", percent(onPlay.winRate), known(onPlay)),
    tile("En second", percent(onDraw.winRate), known(onDraw)),
    tile(
      "Série en cours",
      streakLabel(stats.streak),
      stats.averageTurns === null
        ? ""
        : `${(stats.averageTurns / 2).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} tours par partie`,
    ),
  );
}

function legend() {
  return node(
    "p",
    "matches-legend",
    node("span", "", node("i", "is-win"), "Victoires"),
    node("span", "", node("i", "is-loss"), "Défaites"),
  );
}

/** One column per day played: wins at the bottom, losses above. */
function dayChart(days) {
  const recent = days.slice(-DAYS_SHOWN);
  const highest = Math.max(...recent.map(({ wins, losses }) => wins + losses), 1);
  const chart = node("ol", "matches-days");
  for (const day of recent) {
    const column = node("li", "matches-day");
    const text = `${dayLabel(day.key)} : ${tallyLabel(day)}`;
    column.tabIndex = 0;
    const bars = node(
      "span",
      "matches-bars",
      node("b", "matches-day-total", String(day.wins + day.losses)),
    );
    for (const [amount, name] of [
      [day.losses, "is-loss"],
      [day.wins, "is-win"],
    ]) {
      if (amount === 0) continue;
      const bar = node("i", name);
      bar.style.height = `${(amount / highest) * 100}%`;
      bars.append(bar);
    }
    column.append(
      bars,
      node(
        "span",
        "matches-day-name",
        dateOf(`${day.key}T12:00:00Z`, { day: "numeric", month: "numeric" }),
      ),
      node("span", "matches-tip", text),
    );
    chart.append(column);
  }
  return node(
    "section",
    "matches-panel",
    node("div", "matches-panel-head", node("h2", "", "Jour par jour"), legend()),
    chart,
  );
}

function breakdown(title, lines, nameOf) {
  const more = button("Tout voir", "btn-quiet", () => {
    for (const line of panel.querySelectorAll("li")) line.hidden = false;
    more.remove();
  });
  const panel = node(
    "section",
    "matches-panel",
    node("h2", "", title),
    node(
      "ul",
      "matches-lines",
      ...lines.map((line, index) => {
        const bar = node("span", "matches-split");
        bar.setAttribute("aria-hidden", "true");
        for (const [amount, name] of [
          [line.wins, "is-win"],
          [line.losses, "is-loss"],
        ]) {
          if (amount === 0) continue;
          const part = node("i", name);
          part.style.flexGrow = String(amount);
          bar.append(part);
        }
        const item = node(
          "li",
          "",
          node("span", "matches-line-name", nameOf(line.key)),
          node("strong", "", percent(line.winRate)),
          bar,
          node("small", "", tallyLabel(line)),
        );
        item.hidden = index >= LINES_SHOWN;
        return item;
      }),
    ),
    lines.length > LINES_SHOWN ? more : null,
  );
  return panel;
}

const opponentName = (key) =>
  key === "" ? "Inconnu" : /^[WUBRG]+$/u.test(key) ? colourSymbols(key) : key;

function versus({ opponent, opponentColors }) {
  if (!opponent && !opponentColors) return [node("span", "", "adversaire inconnu")];
  return [node("span", "", "contre"), opponent || opponentName(opponentColors)];
}

// --- List of games

function matchLine(match, decks) {
  const time = new Date(match.playedAt).toLocaleTimeString("fr-FR", {
    timeZone: "Europe/Paris",
    hour: "2-digit",
    minute: "2-digit",
  });
  const isDraft = match.kind === "draft";
  const played = decks.find(({ key }) => key === match.id);
  const facts = isDraft
    ? [played ? tallyLabel(played) : ""]
    : [
        match.onPlay === null ? "" : match.onPlay ? "en commençant" : "en second",
        match.turns ? `${ownTurns(match.turns)} tours` : "",
      ];
  const line = button("", "matches-game", () => openDetail(match.id));
  line.dataset.result = match.result ?? "draft";
  line.append(
    node("b", "matches-result", isDraft ? "Draft" : RESULTS[match.result]),
    node("span", "matches-versus", colourSymbols(match.colors), ...(isDraft ? [] : versus(match))),
    node("small", "", [eventLabel(match.event), ...facts, time].filter(Boolean).join(", ")),
  );
  return node("li", "", line);
}

function matchList(title, matches, decks) {
  const days = Map.groupBy(matches, ({ day }) => day);
  return node(
    "section",
    "matches-panel matches-list",
    node("h2", "", title),
    ...[...days].flatMap(([day, items]) => [
      node("h3", "", dayLabel(day)),
      node("ul", "", ...items.map((match) => matchLine(match, decks))),
    ]),
  );
}

// --- Decks

function deckLine(deck) {
  const line = button("", "matches-game", () => openDeck(deck.key));
  line.append(
    node("b", "matches-rate", percent(deck.winRate)),
    node(
      "span",
      "matches-versus",
      colourSymbols(deck.colors),
      node("span", "", eventLabel(deck.event)),
    ),
    node(
      "small",
      "",
      `${tallyLabel(deck)}, joué le ${dateOf(deck.lastPlayedAt, { day: "numeric", month: "long" })}`,
    ),
  );
  return node("li", "", line);
}

const deckList = (decks) =>
  node(
    "section",
    "matches-panel matches-list",
    node("h2", "", "Mes decks"),
    node("ul", "", ...decks.map(deckLine)),
  );

const toList = () =>
  button("← Mes matchs", "btn-quiet", () => {
    history.pushState(null, "", tabAddress());
    void showOverview();
  });

function openDeck(key) {
  history.pushState(null, "", `/matchs?${new URLSearchParams({ deck: key })}`);
  void showDeck(key);
}

const ownerQuery = () =>
  filters.player ? `?${new URLSearchParams({ player: filters.player })}` : "";
const readMatch = (id) => api(`/matches/${encodeURIComponent(id)}${ownerQuery()}`);

async function showDeck(key) {
  const mine = ++visit;
  show(node("p", "", "Chargement…"));
  try {
    const { decks, matches } = await api(`/matches${ownerQuery()}`);
    const deck = decks.find((line) => line.key === key);
    if (!deck) throw new Error("Ce deck n’a pas encore de partie.");
    const { match } = await readMatch(deck.gameIds[0]);
    if (mine !== visit) return;
    const games = matches.filter(({ id }) => deck.gameIds.includes(id));
    const draft = matches.find(({ id }) => id === deck.draftId);
    detail = { match, turns: [], turn: 0, frame: 0, draw: () => drawDeck(deck, games, draft) };
    detail.draw().focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  } catch (error) {
    if (mine === visit) show(toList(), problem(error));
  }
}

function drawDeck(deck, games, draft) {
  const title = node("h2", "matches-title", eventLabel(deck.event));
  title.tabIndex = -1;
  const known = (tally) => (tally.winRate === null ? "Aucune partie" : tallyLabel(tally));
  // Veillée does not say who starts: two empty tiles would teach nothing.
  const starts = deck.onPlay.winRate !== null || deck.onDraw.winRate !== null;
  show(
    toList(),
    node(
      "header",
      "matches-detail-head",
      title,
      node("p", "matches-versus", colourSymbols(deck.colors)),
    ),
    node(
      "dl",
      "matches-tiles",
      tile("Victoires", percent(deck.winRate), tallyLabel(deck)),
      starts ? tile("En commençant", percent(deck.onPlay.winRate), known(deck.onPlay)) : null,
      starts ? tile("En second", percent(deck.onDraw.winRate), known(deck.onDraw)) : null,
    ),
    deckPanel(detail.match.body.deck),
    draft ? button("Voir le draft", "btn-quiet", () => openDetail(draft.id)) : "",
    matchList("Ses parties", games, []),
  );
  return title;
}

// --- Overview

function filterBar(events) {
  const change = (key) => (value) => {
    filters = { ...filters, [key]: value, ...(key === "event" ? {} : { event: "" }) };
    void showOverview();
  };
  return node(
    "div",
    "matches-filters",
    choice("Jeu", SOURCES, filters.source, change("source")),
    choice("Période", PERIODS, filters.period, change("period")),
    choice(
      "Format",
      [["", "Tous les formats"], ...events.map((event) => [event, eventLabel(event)])],
      filters.event,
      change("event"),
    ),
    players.length > 0
      ? choice(
          "Joueur",
          [["", "Mes parties"], ...players.map(({ id, displayName }) => [id, displayName])],
          filters.player,
          change("player"),
        )
      : null,
  );
}

const tabAddress = () => (tab === "resume" ? "/matchs" : `/matchs?vue=${tab}`);

function tabBar() {
  const bar = node(
    "nav",
    "matches-tabs",
    ...TABS.map(([key, text]) => {
      const link = button(text, "matches-tab", () => {
        tab = key;
        history.pushState(null, "", tabAddress());
        void showOverview().then(() => board().querySelector('[aria-current="page"]')?.focus());
      });
      if (key === tab) link.setAttribute("aria-current", "page");
      return link;
    }),
  );
  bar.setAttribute("aria-label", "Mes matchs");
  return bar;
}

const nothing = (text) => node("p", "matches-empty", text);

function summaryTab({ matches, stats, decks }) {
  if (!matches.some(({ kind }) => kind === "game"))
    return [nothing("Aucune partie sur cette sélection.")];
  return [
    tiles(stats),
    matchList("Dernières parties", matches.slice(0, RECENT_SHOWN), decks),
    node(
      "div",
      "matches-columns",
      dayChart(stats.byDay),
      breakdown("Par format", stats.byEvent, eventLabel),
      breakdown("Par couleurs", stats.byColors, opponentName),
      breakdown("Par adversaire", stats.byOpponent, opponentName),
    ),
  ];
}

function tabContent({ matches, stats, decks }) {
  if (tab === "decks")
    return [decks.length > 0 ? deckList(decks) : nothing("Aucun deck joué sur cette sélection.")];
  if (tab === "resume") return summaryTab({ matches, stats, decks });
  const [kind, title, empty] =
    tab === "drafts"
      ? ["draft", "Mes drafts", "Aucun draft sur cette sélection."]
      : ["game", "Mes parties", "Aucune partie sur cette sélection."];
  const shown = matches.filter((match) => match.kind === kind);
  return [shown.length > 0 ? matchList(title, shown, decks) : nothing(empty)];
}

async function showOverview() {
  const mine = ++visit;
  detail = null;
  try {
    const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
    const { events, matches, stats, decks } = await api(`/matches?${query}`);
    if (mine !== visit) return;
    const isNew = events.length === 0 && filters.player === "";
    show(
      ...(isNew
        ? [
            node(
              "p",
              "matches-empty",
              "Aucune partie pour l’instant. Connectez Lumen ou Veillée pour retrouver vos parties ici.",
            ),
          ]
        : [tabBar(), filterBar(events), ...tabContent({ matches, stats, decks })]),
      accountPanel(isNew),
    );
  } catch (error) {
    if (mine === visit) show(problem(error), account ? accountPanel(false) : "");
  }
}

// --- One game or draft

function cardName(id) {
  const [english, french] = detail.match.body.cards[id] ?? [];
  return (state.cardLanguage === "FR" && french) || english || "Carte inconnue";
}

function cardChip(id, note, marked) {
  const english = detail.match.body.cards[id]?.[0];
  const chip = node(english ? "a" : "span", "matches-card", cardName(id));
  if (english) {
    chip.href = `https://scryfall.com/search?${new URLSearchParams({ q: `!"${english}"` })}`;
    chip.target = "_blank";
    chip.rel = "noopener noreferrer";
  }
  if (marked) chip.classList.add("is-chosen");
  if (note) chip.append(node("small", "", note));
  return chip;
}

function cardRow(ids, empty) {
  if (ids.length === 0) return node("p", "matches-none", empty);
  return node("div", "matches-cards", ...ids.map((id) => cardChip(id)));
}

/** Copies of a card on one chip, spells before lands. */
function deckRow(ids) {
  const copies = Map.groupBy(ids, (id) => id);
  const isLand = (id) => detail.match.body.cards[id]?.[2] ?? 0;
  const sorted = [...copies].sort(
    ([a], [b]) => isLand(a) - isLand(b) || cardName(a).localeCompare(cardName(b), "fr"),
  );
  return node(
    "div",
    "matches-cards",
    ...sorted.map(([id, all]) => cardChip(id, all.length > 1 ? `× ${all.length}` : "")),
  );
}

function deckPanel(deck) {
  return node(
    "section",
    "matches-panel",
    node("h2", "", `Deck, ${deck.length} cartes`),
    deck.length > 0 ? deckRow(deck) : node("p", "matches-none", "Deck inconnu."),
  );
}

function permanentNote(permanent) {
  return [
    permanent.power === null || permanent.power === undefined
      ? ""
      : `${permanent.power}/${permanent.tough ?? "?"}`,
    permanent.tapped ? "engagé" : "",
    permanent.attack ? "attaque" : "",
    permanent.block?.length > 0 ? "bloque" : "",
    permanent.damage ? `${permanent.damage} blessures` : "",
  ]
    .filter(Boolean)
    .join(", ");
}

function battlefield(frame, side, title) {
  const permanents = frame.board.filter((permanent) => permanent.side === side);
  return node(
    "div",
    "matches-side",
    node("h3", "", title, node("span", "", `${frame.life[side] ?? "?"} PV`)),
    permanents.length > 0
      ? node("div", "matches-cards", ...permanents.map((p) => cardChip(p.card, permanentNote(p))))
      : node("p", "matches-none", "Aucun permanent visible."),
  );
}

function moveFrame(step) {
  const { turns } = detail;
  let { turn, frame } = detail;
  frame += step;
  if (frame < 0 && turn > 0) {
    turn -= 1;
    frame = turns[turn].frames.length - 1;
  } else if (frame >= turns[turn].frames.length && turn < turns.length - 1) {
    turn += 1;
    frame = 0;
  }
  const kept = Math.min(Math.max(frame, 0), turns[turn].frames.length - 1);
  detail = { ...detail, turn, frame: kept };
  drawReplay();
}

function drawReplay() {
  const place = el("matches-replay");
  if (!place) return;
  const { turns, turn, frame } = detail;
  const current = turns[turn];
  const shown = current.frames[frame];
  const picker = choice(
    "Tour",
    turns.map(({ no, me }, index) => [
      String(index),
      `Tour ${no}${me === true ? ", à moi" : me === false ? ", adversaire" : ""}`,
    ]),
    String(turn),
    (value) => {
      detail = { ...detail, turn: Number(value), frame: 0 };
      drawReplay();
    },
  );
  // Redrawing must not take the keyboard away from the control in use.
  const focused = document.activeElement?.dataset?.replay;
  picker.dataset.replay = "turn";
  const back = button("←", "btn-quiet", () => moveFrame(-1));
  back.dataset.replay = "back";
  back.setAttribute("aria-label", "Étape précédente");
  const next = button("→", "btn-quiet", () => moveFrame(1));
  next.dataset.replay = "next";
  next.setAttribute("aria-label", "Étape suivante");
  place.replaceChildren(
    node(
      "div",
      "matches-row",
      back,
      picker,
      next,
      node("small", "", `Étape ${frame + 1} sur ${current.frames.length}`),
    ),
    battlefield(shown, "opp", "Adversaire"),
    battlefield(shown, "me", "Mon champ de bataille"),
    node("h3", "", "Ma main"),
    cardRow(shown.hand, "Main vide ou inconnue."),
    ...(shown.events.length > 0
      ? [node("ul", "matches-events", ...shown.events.map((text) => node("li", "", text)))]
      : []),
  );
  if (focused) place.querySelector(`[data-replay="${focused}"]`)?.focus();
}

function gameDetail({ event, body }) {
  // Veillée keeps its games in its own journal: only the deck and the result are shown here.
  if (isVeillee(event)) return [deckPanel(body.deck)];
  return [
    node(
      "section",
      "matches-panel",
      node("h2", "", "Tour par tour"),
      detail.turns.length > 0
        ? Object.assign(node("div", "matches-replay"), { id: "matches-replay" })
        : node("p", "matches-none", "Le détail des tours n’a pas été enregistré."),
    ),
    node(
      "section",
      "matches-panel",
      node("h2", "", "Main de départ"),
      cardRow(body.hand, "Main de départ inconnue."),
    ),
    deckPanel(body.deck),
  ];
}

function draftDetail({ body }) {
  const pool = body.picks.flatMap(([, , , chosen]) => chosen);
  return [
    ...(body.deck?.length > 0 ? [deckPanel(body.deck)] : []),
    node(
      "section",
      "matches-panel",
      node("h2", "", "Choix par choix"),
      node(
        "ol",
        "matches-picks",
        ...body.picks.map(([pack, pick, offered, chosen]) =>
          node(
            "li",
            "",
            node(
              "details",
              "",
              node(
                "summary",
                "",
                node("small", "", `Booster ${pack}, choix ${pick}`),
                node("b", "", chosen.map(cardName).join(", ") || "Choix inconnu"),
              ),
              node(
                "div",
                "matches-cards",
                ...offered.map((id) =>
                  cardChip(id, chosen.includes(id) ? "choisie" : "", chosen.includes(id)),
                ),
              ),
            ),
          ),
        ),
      ),
    ),
    node("section", "matches-panel", node("h2", "", `Pool, ${pool.length} cartes`), deckRow(pool)),
  ];
}

function drawDetail() {
  const { match } = detail;
  const isDraft = match.kind === "draft";
  const { topic, note } = match.body;
  const { deck } = detail;
  const title = node("h2", "matches-title", isDraft ? "Draft" : RESULTS[match.result]);
  title.tabIndex = -1;
  show(
    toList(),
    node(
      "header",
      "matches-detail-head",
      title,
      node("p", "matches-versus", colourSymbols(match.colors), ...(isDraft ? [] : versus(match))),
      node(
        "p",
        "",
        [
          eventLabel(match.event),
          dateOf(match.playedAt, {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric",
          }),
          match.onPlay === null ? "" : match.onPlay ? "en commençant" : "en second",
        ]
          .filter(Boolean)
          .join(", "),
      ),
    ),
    deck
      ? button(isDraft ? `Ses parties : ${tallyLabel(deck)}` : "Voir ce deck", "btn-quiet", () =>
          openDeck(deck.key),
        )
      : "",
    ...(topic || note
      ? [
          node(
            "section",
            "matches-panel",
            node("h2", "", topic || "Mon bilan"),
            node("p", "matches-note", note),
          ),
        ]
      : []),
    ...(isDraft ? draftDetail(match) : gameDetail(match)),
  );
  if (!isDraft && detail.turns.length > 0) drawReplay();
  return title;
}

function openDetail(id) {
  history.pushState(null, "", `/matchs?partie=${id}`);
  void showDetail(id);
}

async function showDetail(id) {
  const mine = ++visit;
  show(node("p", "", "Chargement…"));
  try {
    const [{ match }, { turns }, { decks }] = await Promise.all([
      readMatch(id),
      api(`/matches/${encodeURIComponent(id)}/replay${ownerQuery()}`),
      api(`/matches${ownerQuery()}`),
    ]);
    if (mine !== visit) return;
    const deck = decks.find(({ key, gameIds }) => key === id || gameIds.includes(id));
    detail = { match, turns, turn: 0, frame: 0, deck, draw: drawDetail };
    drawDetail().focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  } catch (error) {
    if (mine !== visit) return;
    show(toList(), problem(error));
  }
}

// --- Entry points

export async function showMatches() {
  const mine = ++visit;
  try {
    if (arrival) {
      const { accessToken } = arrival;
      arrival = null;
      if (!accessToken) {
        show(signInPanel("Ce lien a expiré ou a déjà servi. Demandez-en un nouveau."));
        return;
      }
      await api("/session", { accessToken });
    }
    const { player, devices } = await api("/me");
    if (mine !== visit) return;
    account = player ? { player, devices } : null;
    if (!account) {
      show(signInPanel());
      return;
    }
    ({ players } = await api("/players"));
    if (mine !== visit) return;
    const address = new URLSearchParams(location.search);
    const [id, deck, asked] = ["partie", "deck", "vue"].map((name) => address.get(name));
    if (id) await showDetail(id);
    else if (deck) await showDeck(deck);
    else {
      tab = TABS.some(([key]) => key === asked) ? asked : "resume";
      await showOverview();
    }
  } catch (error) {
    if (mine === visit) show(problem(error));
  }
}

/** Card names follow the language chosen in the header. */
export function refreshMatches() {
  if (detail && !el("view-matches").hidden) detail.draw();
}

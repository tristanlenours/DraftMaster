// Quiz page: one question at a time, the card and the pros after each answer.
import { state } from "./app-state.js";
import { loadImageWithFallback } from "./card-image.js";
import { getCardDisplayName, getCardImageFallbackUrl, getCardImageUrl } from "./card-language.js";
import { openCardModal } from "./card-modal.js";
import { CUBE_CONFIGS } from "./cube-config.js";
import { voicesSection } from "./pro-voices-view.js";
import { PRO_PLAYERS, PRO_SOURCES, voicesFor } from "./pro-voices.js";
import {
  buildRound,
  effectText,
  manaSymbols,
  readProgress,
  recordAnswer,
  recordScore,
  replaceQuestion,
  toReview,
} from "./quiz.js";

const STORAGE_KEY = "lmcdeu_quiz";
const STANCES = { for: "Pour", depends: "Ça dépend", against: "Contre" };
const VERDICTS = { for: "est pour", depends: "répond que ça dépend", against: "est contre" };
const COLOURS = { W: "blanc", U: "bleu", B: "noir", R: "rouge", G: "vert", C: "incolore" };

const el = (id) => document.getElementById(id);

let questions = [];
let index = 0;
let answers = []; // Chosen option of each question answered so far.
let progress = null;
let wired = false;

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

function loadProgress() {
  try {
    return readProgress(localStorage.getItem(STORAGE_KEY));
  } catch {
    return readProgress(null); // Private browsing: progress lasts for this visit.
  }
}

function saveProgress(next) {
  progress = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Nothing to do: the round goes on without being remembered.
  }
}

const cubeKey = () => el("quiz-cube").value;
const cardOf = (oracleId) => state.cards.find((card) => card.oracleId === oracleId);
// The front face only: « // » would betray a double-faced card.
const nameOf = (card) => getCardDisplayName(card, state.cardLanguage).split(" // ")[0];
const isRight = (position) => answers[position] === questions[position].answer;
const score = () => answers.filter((_, position) => isRight(position)).length;

// --- Mana and rules text

function manaSymbol(symbol) {
  const image = node("img", "quiz-mana");
  image.src = `https://svgs.scryfall.io/card-symbols/${symbol.replaceAll("/", "")}.svg`;
  image.alt = symbol
    .split("/")
    .map((part) => COLOURS[part] ?? part)
    .join(" ou ");
  return image;
}

function costLabel(cost) {
  const label = node("span", "quiz-cost");
  label.append(...manaSymbols(cost).map(manaSymbol));
  return label;
}

/** Rules text with its symbols drawn, one paragraph per ability. */
function rulesText(text) {
  const box = node("blockquote", "quiz-effect");
  for (const line of text.split("\n")) {
    const paragraph = node("p");
    for (const part of line.split(/(\{[^}]+\})/u)) {
      const symbol = /^\{([^}]+)\}$/u.exec(part)?.[1];
      paragraph.append(symbol ? manaSymbol(symbol.replace("-", "/")) : part);
    }
    box.append(paragraph);
  }
  return box;
}

// --- Question

const playerOf = (voice) => PRO_PLAYERS[PRO_SOURCES[voice.source].player].name;

/** The question itself; a player's name never breaks in the middle. */
function wording({ kind, card, voice }) {
  if (kind === "art") return ["Quelle est cette carte ?"];
  if (kind === "effect") return ["Quelle carte fait ça ?"];
  if (kind === "cost") return [`Combien coûte ${nameOf(card)} ?`];
  return ["Que pense ", node("span", "quiz-player", playerOf(voice)), ` de ${nameOf(card)} ?`];
}

function illustration(question) {
  const image = node("img", "quiz-art");
  image.alt = question.kind === "art" ? "Illustration à reconnaître" : "";
  image.addEventListener("error", () => {
    // Without its picture an illustration cannot be guessed: another question takes its place.
    if (question.kind !== "art") image.remove();
    else if (questions[index] === question && answers.length === index) {
      questions = replaceQuestion(questions, index, state.cards, cubeKey());
      renderQuestion();
    }
  });
  image.src = question.card.image?.artCropUrl ?? "";
  return image;
}

function optionLabel(question, option) {
  if (question.kind === "cost") return costLabel(option);
  if (question.kind === "pros") return node("span", "", STANCES[option]);
  return node("span", "", nameOf(cardOf(option)));
}

function renderProgress() {
  el("quiz-steps").replaceChildren(
    ...questions.map((_, position) => {
      const step = node("li");
      const done = position < answers.length;
      if (done) step.dataset.result = isRight(position) ? "right" : "wrong";
      else if (position === index) step.setAttribute("aria-current", "step");
      step.setAttribute(
        "aria-label",
        `Question ${position + 1}${done ? (isRight(position) ? ", juste" : ", ratée") : ""}`,
      );
      return step;
    }),
  );
  const best = progress.best[cubeKey()];
  const waiting = toReview(progress, state.cards, cubeKey());
  const facts = [
    best === undefined
      ? "Dix questions sur les cartes d’un cube."
      : `Votre record ici : ${best} sur 10.`,
    waiting > 0 ? `${waiting} question${waiting > 1 ? "s" : ""} à revoir.` : "",
  ];
  el("quiz-intro").textContent = facts.filter(Boolean).join(" ");
}

function renderQuestion() {
  const question = questions[index];
  renderProgress();
  if (!question) {
    el("quiz-board").replaceChildren(
      node("p", "quiz-line", "Les cartes ne répondent pas. Rechargez la page."),
    );
    return;
  }
  const answered = answers.length > index;
  const board = node("div", "quiz-question");
  board.dataset.kind = question.kind;
  const subject = node("div", "quiz-subject");
  subject.append(
    question.kind === "effect"
      ? rulesText(effectText(question.card, state.cardLanguage))
      : illustration(question),
  );

  const side = node("div", "quiz-side");
  const count = node("p", "quiz-count", `Question ${index + 1} sur ${questions.length}`);
  if (question.returning) count.append(node("span", "quiz-returning", "Ratée la dernière fois"));
  const title = node("h2");
  title.append(...wording(question));
  title.id = "quiz-title";
  title.tabIndex = -1;
  const list = node("ol", "quiz-options");
  list.setAttribute("aria-labelledby", "quiz-title");
  question.options.forEach((option, position) => {
    const item = node("li");
    const choice = button(undefined, "quiz-option", () => answer(position));
    choice.append(node("kbd", "", String(position + 1)), optionLabel(question, option));
    if (answered) {
      choice.disabled = true;
      const mark =
        position === question.answer ? "right" : position === answers[index] ? "wrong" : null;
      if (mark) {
        choice.dataset.result = mark;
        choice.append(node("em", "", mark === "right" ? "Juste" : "Votre réponse"));
      }
    }
    item.append(choice);
    list.append(item);
  });
  side.append(count, title, list);
  if (answered) side.append(explanation(question));
  board.append(subject, side);
  el("quiz-board").replaceChildren(board);
}

function answer(position) {
  if (answers.length > index) return;
  answers = [...answers, position];
  let next = recordAnswer(progress, questions[index].id, isRight(index));
  if (answers.length === questions.length) next = recordScore(next, cubeKey(), score());
  saveProgress(next);
  renderQuestion();
  el("quiz-next").focus({ preventScroll: true });
  if (matchMedia("(max-width: 900px)").matches)
    el("quiz-board").querySelector(".quiz-result").scrollIntoView({ block: "nearest" });
}

// --- After the answer

function cardFigure(card, caption) {
  const figure = node("figure", "quiz-card");
  const open = button(undefined, "", () => {
    state.activeCubeKey = cubeKey();
    openCardModal(card);
  });
  open.setAttribute("aria-label", `${nameOf(card)}. Lire la fiche`);
  const image = node("img");
  image.alt = "";
  image.width = 488;
  image.height = 680;
  loadImageWithFallback(
    image,
    getCardImageUrl(card, state.cardLanguage),
    getCardImageFallbackUrl(card, state.cardLanguage),
  );
  open.append(image);
  figure.append(open);
  if (caption) figure.append(node("figcaption", "", caption));
  return figure;
}

function verdictLine({ kind, card, options, answer: right, voice }) {
  const line = node("p", "quiz-line");
  if (kind === "cost") line.append(`${nameOf(card)} coûte `, costLabel(options[right]));
  else if (kind === "pros") line.append(`${playerOf(voice)} ${VERDICTS[voice.stance]}.`);
  else line.append(`C’est ${nameOf(card)}.`);
  return line;
}

function explanation(question) {
  const right = isRight(index);
  const box = node("section", "quiz-result");
  box.setAttribute("role", "status");
  const verdict = node("h3", "quiz-verdict", right ? "Bien vu." : "Raté.");
  verdict.dataset.result = right ? "right" : "wrong";
  const last = answers.length === questions.length;
  const next = button(last ? "Voir mon score" : "Question suivante", "btn-primary-action", advance);
  next.id = "quiz-next";

  const cards = node("div", "quiz-cards");
  const mistaken =
    !right && ["art", "effect"].includes(question.kind) && cardOf(question.options[answers[index]]);
  cards.append(cardFigure(question.card, mistaken ? "La bonne carte" : ""));
  if (mistaken) cards.append(cardFigure(mistaken, "Votre réponse"));

  const voices = voicesFor(question.card.name);
  const ordered = question.voice
    ? [question.voice, ...voices.filter((voice) => voice !== question.voice)]
    : voices;
  box.append(verdict, verdictLine(question), next, cards);
  if (ordered.length > 0)
    box.append(
      voicesSection(
        "Ce qu’en disent les pros",
        ordered.map((voice) => ({ voice })),
        1,
      ),
    );
  return box;
}

function advance() {
  index += 1;
  if (index < questions.length) {
    renderQuestion();
    el("quiz-title")?.focus({ preventScroll: true });
    // On a phone the page title would push the answers off the screen.
    if (matchMedia("(max-width: 900px)").matches) {
      el("quiz-steps").scrollIntoView({ block: "start" });
      return;
    }
  } else renderScore();
  window.scrollTo({ top: 0 });
}

function renderScore() {
  renderProgress();
  const total = score();
  const missed = questions.filter((_, position) => !isRight(position));
  const box = node("div", "quiz-end");
  const title = node("h2", "", `${total} sur ${questions.length}`);
  title.tabIndex = -1;
  const comment =
    total === questions.length
      ? "Sans faute. Essayez un cube que vous jouez moins."
      : total >= 7
        ? "Vous connaissez bien ce cube."
        : "Les cartes ratées sont les plus utiles : regardez-les maintenant.";
  const again = button("Nouvelle partie", "btn-primary-action", startRound);
  box.append(title, node("p", "quiz-line", comment), again);
  if (missed.length > 0) {
    const cards = node("div", "quiz-cards");
    cards.append(...missed.map(({ card }) => cardFigure(card, nameOf(card))));
    box.append(
      node(
        "h3",
        "",
        missed.length > 1 ? `Les ${missed.length} cartes à revoir` : "La carte à revoir",
      ),
      node("p", "pack-note", "Ces questions reviendront dans vos prochaines parties sur ce cube."),
      cards,
    );
  }
  el("quiz-board").replaceChildren(box);
  title.focus({ preventScroll: true });
}

function startRound() {
  questions = buildRound(state.cards, cubeKey(), { review: progress.review });
  index = 0;
  answers = [];
  renderQuestion();
}

function onKey(event) {
  if (state.currentView !== "quiz" || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.target.closest?.("select, input, textarea")) return;
  if (el("card-modal-backdrop").classList.contains("is-open")) return;
  const position = Number(event.key) - 1;
  if (questions[index]?.options[position] !== undefined) answer(position);
}

function wire() {
  wired = true;
  progress = loadProgress();
  el("quiz-cube").replaceChildren(
    ...Object.values(CUBE_CONFIGS)
      .filter((config) => !config.guild)
      .map((config) => new Option(config.name, config.key)),
  );
  if ([...el("quiz-cube").options].some(({ value }) => value === state.activeCubeKey))
    el("quiz-cube").value = state.activeCubeKey;
  el("quiz-cube").addEventListener("change", startRound);
  document.addEventListener("keydown", onKey);
}

/** Opens the page. Coming back keeps the round in progress. */
export function showQuiz() {
  if (!wired) wire();
  if (questions.length === 0) startRound();
}

/** Redraws names, texts and scans after a change of card language. */
export function refreshQuiz() {
  if (questions.length === 0) return;
  if (index < questions.length) renderQuestion();
  else renderScore();
}

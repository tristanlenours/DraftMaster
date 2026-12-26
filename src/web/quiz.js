// Quiz: ten questions about the cards of a cube. Pure rules, no page access.
import { PRO_SOURCES, voicesFor } from "./pro-voices.js";

export const ROUND_SIZE = 10;
const REVIEWS_PER_ROUND = 3;
const MAX_REVIEW = 60;
const MAX_TEXT = 320;
// Beyond this, a voice is about a family of cards (dual lands, counterspells), not about one.
const MAX_NAMED_CARDS = 5;
const STANCES = ["for", "depends", "against"];
const PATTERN = ["art", "effect", "cost", "pros", "effect", "art", "cost", "effect", "pros", "art"];

const SMALL_WORDS = new Set(
  "the and for from with into your les des une aux dans pour sur par".split(" "),
);

function shuffle(list, random) {
  const result = [...list];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

const pickOne = (list, random) => list[Math.floor(random() * list.length)];
const isDouble = (card) =>
  card.name.includes("//") ||
  /SPLIT|\/\//u.test(card.manaCost) ||
  /\n\/\/\n/u.test(card.oracleText);

// --- Rules text

const FRENCH_LEADS = { d: "de ", du: "de ", des: "de ", au: "à ", aux: "à ", qu: "que " };

const sentenceCase = (text) =>
  text.replace(/(^|\n|\. )(\p{Ll})/gu, (_, before, letter) => before + letter.toUpperCase());

/** Replaces the card's own name, and gives up when another word still gives it away. */
function maskName(text, name, language) {
  const names = [name, name.split(",")[0]]
    .map((part) => part.trim().replace(/[.*+?^${}()|[\]\\]/gu, "\\$&"))
    .join("|");
  // French articles and elisions belong to the name: « l’Avemain » becomes « cette carte ».
  const lead = language === "FR" ? "(?:(l|d|qu)['’]|(la|le|les|du|des|au|aux)\\s+)?" : "()()";
  const masked = text.replace(
    new RegExp(`(?<!\\p{L})${lead}(?:${names})(?!\\p{L})`, "giu"),
    (_, elided, article) =>
      language === "FR"
        ? `${FRENCH_LEADS[(elided ?? article ?? "").toLowerCase()] ?? ""}cette carte`
        : "this card",
  );
  const words = new Set(masked.toLowerCase().match(/\p{L}+/gu) ?? []);
  const telling = name
    .toLowerCase()
    .match(/\p{L}+/gu)
    .filter((word) => word.length > 2 && !SMALL_WORDS.has(word));
  if (telling.some((word) => words.has(word) || words.has(`${word}s`))) return null;
  return sentenceCase(masked);
}

/** The effect as a riddle, in the wanted language when the catalog has it. Null when unusable. */
export function effectText(card, language) {
  if (isDouble(card)) return null;
  const versions = [[card.oracleText, card.name, "EN"]];
  if (language === "FR" && card.frenchText && card.frenchName && !card.frenchName.includes("//"))
    versions.unshift([card.frenchText, card.frenchName, "FR"]);
  for (const [text, name, wording] of versions) {
    const withoutReminders = text.replace(/\s*\([^)]*\)/gu, "").trim();
    const masked = maskName(withoutReminders || text, name, wording);
    if (masked && masked.length >= 25 && masked.length <= MAX_TEXT) return masked;
  }
  return null;
}

// --- Mana costs

/** Splits a cost into symbols, in the printed order: X, generic, then colours. */
export function manaSymbols(cost) {
  const symbols = [...cost.matchAll(/\{([^}]+)\}/gu)].map(([, symbol]) => symbol.replace("-", "/"));
  const rank = (symbol) =>
    /^[XYZ]$/u.test(symbol) ? 0 : /^\d+$/u.test(symbol) ? 1 : symbol === "C" ? 2 : 3;
  return symbols
    .map((symbol, index) => ({ symbol, index }))
    .sort((left, right) => rank(left.symbol) - rank(right.symbol) || left.index - right.index)
    .map(({ symbol }) => symbol);
}

const written = (generic, others) => {
  const variable = others.filter((symbol) => /^[XYZ]$/u.test(symbol));
  const fixed = others.filter((symbol) => !/^[XYZ]$/u.test(symbol));
  const amount = generic > 0 || others.length === 0 ? [String(generic)] : [];
  return [...variable, ...amount, ...fixed].map((symbol) => `{${symbol}}`).join("");
};

const manaValue = (cost) =>
  manaSymbols(cost).reduce(
    (sum, symbol) =>
      sum + (/^\d/u.test(symbol) ? parseInt(symbol, 10) : /^[XYZ]$/u.test(symbol) ? 0 : 1),
    0,
  );

/** Costs one could reasonably confuse with this one. */
function nearbyCosts(cost) {
  const symbols = manaSymbols(cost);
  const others = symbols.filter((symbol) => !/^\d+$/u.test(symbol));
  const generic = symbols
    .filter((symbol) => /^\d+$/u.test(symbol))
    .reduce((sum, symbol) => sum + Number(symbol), 0);
  const right = written(generic, others);
  const near = [-2, -1, 1, 2]
    .filter((step) => generic + step >= 0)
    .map((step) => written(generic + step, others));
  const colour = others.findLast((symbol) => /^[WUBRG]$/u.test(symbol));
  if (colour) {
    if (generic > 0) near.push(written(generic - 1, [...others, colour]));
    if (others.filter((symbol) => symbol === colour).length > 1)
      near.push(written(generic + 1, others.toSpliced(others.lastIndexOf(colour), 1)));
  }
  return { right, near: [...new Set(near)].filter((other) => other !== right) };
}

// --- Questions

const mainType = (card) =>
  ["Land", "Creature", "Planeswalker", "Instant", "Sorcery", "Enchantment", "Artifact"].find(
    (type) => card.typeLine.includes(type),
  );

/** Three cards easy to mistake for this one. */
function lookalikes(card, pool, random) {
  const likeness = (other) =>
    (mainType(other) === mainType(card) ? 4 : 0) +
    (other.colors.join() === card.colors.join() ? 3 : 0) +
    (other.colors.some((colour) => card.colors.includes(colour)) ? 1 : 0) +
    (Math.abs(other.cmc - card.cmc) <= 1 ? 2 : 0);
  const others = shuffle(pool, random)
    .filter((other) => other.oracleId !== card.oracleId && other.oracleText !== card.oracleText)
    .sort((left, right) => likeness(right) - likeness(left))
    .slice(0, 12);
  return shuffle(others, random).slice(0, 3);
}

function cardChoice(kind, card, pool, random) {
  const others = lookalikes(card, pool, random);
  if (others.length < 3) return null;
  const options = shuffle([card, ...others], random).map(({ oracleId }) => oracleId);
  return {
    id: `${kind}:${card.oracleId}`,
    kind,
    card,
    options,
    answer: options.indexOf(card.oracleId),
  };
}

/** Voices about a few named cards, from a player with a single opinion on this one. */
function askableVoices(card) {
  const voices = voicesFor(card.name);
  const playerOf = (voice) => PRO_SOURCES[voice.source].player;
  return voices.filter(
    (voice) =>
      voice.cards.length <= MAX_NAMED_CARDS &&
      !voices.some((other) => playerOf(other) === playerOf(voice) && other.stance !== voice.stance),
  );
}

const BUILDERS = {
  art(card, pool, random) {
    return card.image?.artCropUrl && !card.typeLine.startsWith("Basic")
      ? cardChoice("art", card, pool, random)
      : null;
  },
  effect(card, pool, random) {
    return effectText(card, "EN") ? cardChoice("effect", card, pool, random) : null;
  },
  cost(card, _pool, random) {
    if (isDouble(card) || !card.manaCost || manaValue(card.manaCost) !== card.cmc) return null;
    const { right, near } = nearbyCosts(card.manaCost);
    if (near.length < 3) return null;
    const options = [right, ...shuffle(near, random).slice(0, 3)].sort(
      (left, other) => manaValue(left) - manaValue(other) || left.localeCompare(other),
    );
    return {
      id: `cost:${card.oracleId}`,
      kind: "cost",
      card,
      options,
      answer: options.indexOf(right),
    };
  },
  pros(card, _pool, random, source) {
    const voices = askableVoices(card).filter((voice) => !source || voice.source === source);
    if (voices.length === 0) return null;
    const voice = pickOne(voices, random);
    return {
      id: `pros:${card.oracleId}:${voice.source}`,
      kind: "pros",
      card,
      voice,
      options: STANCES,
      answer: STANCES.indexOf(voice.stance),
    };
  },
};

/** Cards worth asking about, in a random order. Opinions are drawn evenly: most are favourable. */
function candidates(kind, pool, random) {
  if (kind !== "pros") return shuffle(pool, random);
  const byStance = shuffle(STANCES, random).map((stance) =>
    shuffle(
      pool.filter((card) => askableVoices(card).some((voice) => voice.stance === stance)),
      random,
    ),
  );
  const longest = Math.max(...byStance.map(({ length }) => length));
  return Array.from({ length: longest }, (_, index) =>
    byStance.map((cards) => cards[index]).filter(Boolean),
  ).flat();
}

/**
 * Builds a round for one cube. `review` holds the ids of missed questions, oldest first;
 * a few of them come back first. `random` is injected so a round can be replayed.
 */
export function buildRound(cards, cubeKey, { review = [], random = Math.random } = {}) {
  const pool = cards.filter((card) => card.presentInCubes?.includes(cubeKey));
  const used = new Set();
  const accept = (question) => {
    if (!question || used.has(question.card.oracleId)) return null;
    used.add(question.card.oracleId);
    return question;
  };
  const returning = [];
  for (const id of review) {
    if (returning.length === REVIEWS_PER_ROUND) break;
    const [kind, oracleId, source] = id.split(":");
    const card = pool.find((candidate) => candidate.oracleId === oracleId);
    const question = card && accept(BUILDERS[kind]?.(card, pool, random, source));
    if (question) returning.push({ ...question, returning: true });
  }

  const voiced = pool.filter((card) => askableVoices(card).length > 0).length;
  let prosLeft = voiced >= 20 ? 2 : voiced > 0 ? 1 : 0;
  const questions = [];
  for (const wanted of PATTERN) {
    const kind = wanted === "pros" && prosLeft-- <= 0 ? "effect" : wanted;
    const same = returning.findIndex((question) => question.kind === kind);
    if (same >= 0) {
      questions.push(...returning.splice(same, 1));
      continue;
    }
    for (const card of candidates(kind, pool, random)) {
      const question = accept(BUILDERS[kind](card, pool, random));
      if (!question) continue;
      questions.push(question);
      break;
    }
  }
  // A returning question whose kind had no room left takes the place of a new one.
  for (const question of returning) {
    const index = questions.findLastIndex((other) => !other.returning);
    if (index >= 0) questions[index] = question;
  }
  return questions;
}

/** Another question about the effect of a card, when an illustration cannot be shown. */
export function replaceQuestion(questions, index, cards, cubeKey, random = Math.random) {
  const pool = cards.filter((card) => card.presentInCubes?.includes(cubeKey));
  const used = new Set(questions.map(({ card }) => card.oracleId));
  for (const card of shuffle(pool, random)) {
    const question = used.has(card.oracleId) ? null : BUILDERS.effect(card, pool, random);
    if (question) return questions.with(index, question);
  }
  return questions;
}

// --- Progress

/** Accepts anything found in storage and keeps only what makes sense. */
export function readProgress(stored) {
  let value = null;
  try {
    value = JSON.parse(stored ?? "null");
  } catch {
    // Unreadable progress starts afresh.
  }
  const best = Object.entries(value?.best ?? {}).filter(
    ([, score]) => Number.isInteger(score) && score >= 0 && score <= ROUND_SIZE,
  );
  const review = Array.isArray(value?.review) ? value.review : [];
  return {
    best: Object.fromEntries(best),
    review: review.filter((id) => typeof id === "string").slice(-MAX_REVIEW),
  };
}

/** A missed question goes to the back of the queue; a right answer takes it out. */
export function recordAnswer(progress, id, right) {
  const review = progress.review.filter((other) => other !== id);
  return { ...progress, review: right ? review : [...review, id].slice(-MAX_REVIEW) };
}

export function recordScore(progress, cubeKey, score) {
  const best = Math.max(score, progress.best[cubeKey] ?? 0);
  return { ...progress, best: { ...progress.best, [cubeKey]: best } };
}

/** How many missed questions wait for this cube. */
export function toReview(progress, cards, cubeKey) {
  const inCube = new Set(
    cards.filter((card) => card.presentInCubes?.includes(cubeKey)).map(({ oracleId }) => oracleId),
  );
  return progress.review.filter((id) => inCube.has(id.split(":")[1])).length;
}

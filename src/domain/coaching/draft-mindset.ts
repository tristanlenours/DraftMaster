import { buildColorProfile, getEffectiveProducingColors } from "./color-profile.ts";
import type { CardEvaluation, CardEvaluationInput, MtGColor } from "./types.ts";

export type DraftMindsetPrincipleId =
  | "commit-to-plan"
  | "free-cards"
  | "one-mana-interaction"
  | "multi-spell-curve"
  | "heavy-without-ramp"
  | "mana-before-splash"
  | "threats-vs-answers"
  | "avoid-narrow-traps"
  | "wheel-discipline";

export type DraftMindsetPhase = "early" | "mid" | "late" | "any";

export interface DraftMindsetPrinciple {
  readonly id: DraftMindsetPrincipleId;
  readonly title: string;
  readonly summary: string;
  readonly phase: DraftMindsetPhase;
}

export interface DraftMindsetSignal {
  readonly id: DraftMindsetPrincipleId;
  readonly priority: number;
  readonly title: string;
  readonly message: string;
  readonly cardIds?: readonly string[] | undefined;
}

export interface DraftMindsetAnalysis {
  readonly primaryCue: DraftMindsetSignal | null;
  readonly signals: readonly DraftMindsetSignal[];
}

export interface DraftMindsetInput {
  /** Reuse the colors already selected by the Arena calibration when available. */
  readonly deckColors?: readonly MtGColor[];
  readonly priorPool: readonly CardEvaluationInput[];
  readonly offeredCards: readonly CardEvaluationInput[];
  readonly evaluated?: readonly CardEvaluation[] | undefined;
  readonly packNumber: number;
  readonly pickNumber: number;
}

/**
 * Portable Cube drafting mindset principles shared by DraftMaster, Lumen, and MTGClient
 * through MTGCoachDraft. Keep concise, tactical, and free of cube-private data.
 */
export const CUBE_DRAFT_PRINCIPLES: readonly DraftMindsetPrinciple[] = Object.freeze([
  {
    id: "commit-to-plan",
    title: "S’engager sur un plan et fermer la fenêtre",
    summary:
      "En cube, rester ouvert trop longtemps dilue le deck : engage-toi sur un plan cohérent et exécute-le vite au lieu de courir deux plans à la fois.",
    phase: "early",
  },
  {
    id: "free-cards",
    title: "Valoriser les cartes gratuites",
    summary:
      "Les cartes à 0 mana, sorts alternatifs gratuits et terrains utilitaires fluidifient le deck, nourrissent les synergies et facilitent le double sort.",
    phase: "any",
  },
  {
    id: "one-mana-interaction",
    title: "Privilégier l’interaction à 1 mana",
    summary:
      "Un removal ou une défausse à 1 mana surclasse souvent un tour 3 ou 4 ordinaire : commencer à jouer seulement au tour 3 coûte trop cher en cube.",
    phase: "any",
  },
  {
    id: "multi-spell-curve",
    title: "Respecter la courbe pour faire double sort",
    summary:
      "Garde une courbe basse pour lancer deux sorts par tour ; ne paie pas cher des tours 3 remplaçables et surveille les créneaux déjà saturés.",
    phase: "mid",
  },
  {
    id: "heavy-without-ramp",
    title: "Pas de haut de courbe sans accélération",
    summary:
      "Empiler des cartes à 4 manas ou plus sans accélération fait perdre le rythme face aux départs rapides du cube.",
    phase: "mid",
  },
  {
    id: "mana-before-splash",
    title: "Assurer le mana des deux couleurs d’abord",
    summary:
      "Sécurise les fetchlands et bilands non engagés de tes deux couleurs avant tout splash ; les terrains engagés freinent les decks actifs.",
    phase: "mid",
  },
  {
    id: "threats-vs-answers",
    title: "Équilibrer menaces, réponses et recharge",
    summary:
      "Combine pression rapide et interaction peu chère : un deck sans menaces ne ferme pas la partie, et un deck qui vide vite sa main gagne à inclure de quoi recharger.",
    phase: "late",
  },
  {
    id: "avoid-narrow-traps",
    title: "Éviter les combos étroites et les pièges conditionnels",
    summary:
      "Ne prends pas une carte faible juste pour en améliorer une seule autre ; une combo fragile perd souvent quand les pièces ne s’assemblent pas.",
    phase: "any",
  },
  {
    id: "wheel-discipline",
    title: "Prendre l’universel, faire tourner le spécifique",
    summary:
      "Sécurise tôt ce que toute la table veut (mana rapide, fetchlands, cartes gratuites, interactions à 1 mana) et laisse tourner les cartes lourdes ou de niche.",
    phase: "early",
  },
]);

const COLOR_LABELS: Readonly<Record<MtGColor, string>> = {
  W: "blanc",
  U: "bleu",
  B: "noir",
  R: "rouge",
  G: "vert",
};

const CLOSE_DYNAMIC_GAP = 4.0;

function isZeroOrPhyrexianOnlyCost(manaCost: string | undefined): boolean {
  if (!manaCost) return false;
  const tokens = manaCost.match(/\{[^}]+\}/gu) ?? [];
  if (tokens.length === 0) return false;
  return tokens.every((token) => /^\{(?:0|[WUBRG](?:\/[WUBRG])?\/P)\}$/iu.test(token));
}

/** True for 0-mana spells, Phyrexian-only spells, pitch spells, or utility channel lands. */
export function isFreeCard(card: Readonly<CardEvaluationInput>): boolean {
  if (card.isLand) {
    return /\bchannel\b/iu.test(card.oracleText ?? "");
  }
  if ((card.cmc ?? 99) === 0) return true;
  if (isZeroOrPhyrexianOnlyCost(card.manaCost)) return true;
  const text = card.oracleText ?? "";
  // Cascade pays for a different card. Only an alternative cost for this spell counts.
  return /rather than pay this spell['’]s mana cost|cast (?:this spell|this card) without paying its mana cost/iu.test(
    text,
  );
}

/** True for 0–2 mana non-land ramp sources (dorks, Moxen, rocks, early land ramp). */
export function isEarlyRamp(card: Readonly<CardEvaluationInput>): boolean {
  if (card.isLand) return false;
  if ((card.cmc ?? 99) > 2) return false;
  if ((card.producesColors?.length ?? 0) > 0) return true;
  const text = card.oracleText ?? "";
  return /\badd\s+\{|additional\s+\{|search your library for (?:a|an) [^.]*land/iu.test(text);
}

/** True for 1-mana (or 0-mana) interactive spells: removal, burn, counter, hand disruption. */
export function isCheapInteraction(card: Readonly<CardEvaluationInput>): boolean {
  if (card.isLand || (card.cmc ?? 99) > 1) return false;
  if (card.roles?.some((role) => /removal|interaction|counter|discard/iu.test(role))) return true;
  const text = card.oracleText ?? "";
  return /destroy target|exile target|deals? \d+ damage|counter target|reveals? their hand|discards? (?:that|a) card|gets -\d+\/-\d+/iu.test(
    text,
  );
}

/** True for dual/triome/fetch lands that fix two or more colors. */
export function isFixingLand(card: Readonly<CardEvaluationInput>): boolean {
  if (!card.isLand) return false;
  if (getEffectiveProducingColors(card).length >= 2) return true;
  return /search your library for (?:a|an) [^.]*(?:plains|island|swamp|mountain|forest|basic land)/iu.test(
    card.oracleText ?? "",
  );
}

function isCreatureCard(card: Readonly<CardEvaluationInput>): boolean {
  if (card.isLand) return false;
  if (card.types?.some((t) => t.toLowerCase() === "creature")) return true;
  return /\bcreature\b/iu.test(card.typeLine ?? "");
}

function fitsColors(card: Readonly<CardEvaluationInput>, dominant: readonly MtGColor[]): boolean {
  if (dominant.length === 0) return true;
  if (card.isLand) {
    const produced = getEffectiveProducingColors(card);
    return produced.length === 0 || produced.some((color) => dominant.includes(color));
  }
  if (card.colors.length === 0) return true;
  return card.colors.every((color) => dominant.includes(color));
}

export function readCubeCurve(
  priorPool: readonly CardEvaluationInput[],
  colors?: readonly MtGColor[],
) {
  const dominant = colors ?? buildColorProfile(priorPool).dominant;
  const spells = priorPool.filter((card) => !card.isLand && fitsColors(card, dominant));
  const rampCount = spells.filter(isEarlyRamp).length;
  const heavy = spells.filter((card) => (card.cmc ?? 0) >= 4).length;
  const threes = spells.filter((card) => card.cmc === 3).length;
  const heavyWarning =
    heavy >= 4 && rampCount < 2
      ? String(heavy) +
        " sorts à 4 manas ou plus " +
        (rampCount === 0 ? "sans accélération" : "avec un seul accélérateur précoce")
      : undefined;
  return { spells, heavyWarning, threes, saturatedThree: threes >= 5 };
}

function matchesTwoDominantColors(
  card: Readonly<CardEvaluationInput>,
  dominant: readonly MtGColor[],
): boolean {
  if (!card.isLand || dominant.length < 2) return false;
  const produced = getEffectiveProducingColors(card);
  if (produced.length >= 5) return true;
  return dominant.filter((color) => produced.includes(color)).length >= 2;
}

function describeColors(colors: readonly MtGColor[]): string {
  return colors.map((color) => COLOR_LABELS[color]).join("-");
}

function isUniversallyDrafted(card: Readonly<CardEvaluationInput>): boolean {
  return (
    isFreeCard(card) ||
    isFixingLand(card) ||
    isEarlyRamp(card) ||
    (!card.isLand && (card.cmc ?? 99) <= 1 && card.colors.length <= 1)
  );
}

function isLikelyWheelCandidate(card: Readonly<CardEvaluationInput>): boolean {
  if (card.isLand || isFreeCard(card)) return false;
  return (card.cmc ?? 0) >= 4 || card.colors.length >= 2;
}

/**
 * Deterministic tactical mindset analysis for the current draft pick.
 * Emits only concrete signals justified by the pool and offered booster.
 */
export function analyzeDraftMindset(input: DraftMindsetInput): DraftMindsetAnalysis {
  const { priorPool, offeredCards, evaluated, packNumber, pickNumber } = input;
  if (offeredCards.length === 0) {
    return { primaryCue: null, signals: [] };
  }

  const byId = new Map(offeredCards.map((card) => [card.id, card]));
  const rankedCards: readonly {
    readonly card: CardEvaluationInput;
    readonly dynamicScore: number;
    readonly staticScore: number;
    readonly colorPenalty: number;
  }[] =
    evaluated && evaluated.length > 0
      ? evaluated.flatMap((ev) => {
          const card = byId.get(ev.id);
          return card
            ? [
                {
                  card,
                  dynamicScore: ev.dynamicScore,
                  staticScore: ev.staticScore,
                  colorPenalty: ev.breakdown.colorPenalty,
                },
              ]
            : [];
        })
      : [...offeredCards]
          .sort((left, right) => right.staticScore - left.staticScore)
          .map((card) => ({
            card,
            dynamicScore: card.staticScore,
            staticScore: card.staticScore,
            colorPenalty: 0,
          }));

  const top = rankedCards[0];
  if (!top) {
    return { primaryCue: null, signals: [] };
  }

  const profile = buildColorProfile(priorPool);
  const dominant = input.deckColors ?? profile.dominant;
  const curve = readCubeCurve(priorPool, dominant);
  const onColorSpells = curve.spells;
  const oneDropCount = onColorSpells.filter((card) => (card.cmc ?? 99) <= 1).length;
  const twoDropCount = onColorSpells.filter((card) => card.cmc === 2).length;
  const threeDropCount = curve.threes;
  const dualsForDominant = priorPool.filter((card) =>
    matchesTwoDominantColors(card, dominant),
  ).length;
  const totalFixers = priorPool.filter(isFixingLand).length;

  const topThree = rankedCards.slice(0, 3);
  const closeToTop = rankedCards.filter(
    (entry) => top.dynamicScore - entry.dynamicScore <= CLOSE_DYNAMIC_GAP,
  );

  const signals: DraftMindsetSignal[] = [];

  // 1. Free / zero-opportunity-cost card in top candidates
  const freeCandidate = closeToTop.find(
    ({ card }) => isFreeCard(card) && fitsColors(card, dominant),
  );
  if (freeCandidate) {
    signals.push({
      id: "free-cards",
      priority: freeCandidate.card.id === top.card.id ? 82 : 76,
      title: "Carte gratuite à fort rendement",
      message: `${freeCandidate.card.name} ne coûte presque rien en tempo : les cartes gratuites fluidifient le deck, nourrissent les synergies et facilitent le double sort.`,
      cardIds: [freeCandidate.card.id],
    });
  }

  // 2. Heavy top-end without ramp
  const topIsHeavy = !top.card.isLand && (top.card.cmc ?? 0) >= 4;
  if (curve.heavyWarning && (topIsHeavy || packNumber >= 2)) {
    const cheaperAlt = closeToTop.find(
      ({ card }) => !card.isLand && (card.cmc ?? 99) <= 2 && fitsColors(card, dominant),
    );
    signals.push({
      id: "heavy-without-ramp",
      priority: topIsHeavy ? 88 : 74,
      title: "Haut de courbe chargé",
      message: cheaperAlt
        ? `Tu as déjà ${curve.heavyWarning}. ${cheaperAlt.card.name} te permet de lancer deux sorts par tour.`
        : `Tu as déjà ${curve.heavyWarning}. Cherche des réponses à 1 ou 2 manas.`,
      cardIds: cheaperAlt ? [cheaperAlt.card.id] : [top.card.id],
    });
  }

  // 3. Mana before splash (2 main colors established, too few duals/fetches)
  if (dominant.length >= 2 && onColorSpells.length >= 5 && dualsForDominant < 2) {
    const fixingCandidate = topThree.find(({ card }) => matchesTwoDominantColors(card, dominant));
    const splashTemptation = topThree.find(
      ({ card, colorPenalty }) =>
        !card.isLand && colorPenalty > 0 && card.colors.some((c) => !dominant.includes(c)),
    );
    if (fixingCandidate) {
      signals.push({
        id: "mana-before-splash",
        priority: 86,
        title: "Assure ton mana avant tout",
        message: `${fixingCandidate.card.name} relie ton ${describeColors(dominant)} (${String(dualsForDominant)} biland/fetch pour l’instant). Un mana fiable passe devant un sort moyen ou un splash.`,
        cardIds: [fixingCandidate.card.id],
      });
    } else if (splashTemptation && packNumber >= 2) {
      signals.push({
        id: "mana-before-splash",
        priority: 72,
        title: "Stabilise tes deux couleurs d’abord",
        message: `Avant de splasher ${splashTemptation.card.name}, assure d’abord le mana de ton ${describeColors(dominant)} (${String(dualsForDominant)} terrain double en pool).`,
        cardIds: [splashTemptation.card.id],
      });
    }
  }

  // 4. Commit to a single plan instead of hedging across 3+ colors without fixing
  const activeColorsCount = Object.values(profile.counts).filter((count) => count >= 2).length;
  const offColorBomb = rankedCards.find(
    ({ card, colorPenalty }) =>
      !card.isLand &&
      colorPenalty >= 8 &&
      card.staticScore >= top.staticScore + 2 &&
      !fitsColors(card, dominant),
  );
  if (
    (packNumber >= 2 || pickNumber >= 6) &&
    onColorSpells.length >= 5 &&
    ((activeColorsCount >= 3 && totalFixers < 2) || offColorBomb)
  ) {
    signals.push({
      id: "commit-to-plan",
      priority: offColorBomb ? 80 : 78,
      title: "Engage-toi sur un seul plan",
      message: offColorBomb
        ? `${offColorBomb.card.name} tente hors de ton ${describeColors(dominant)}, mais courir deux plans dilue le deck. Verrouille ton plan principal pour fermer la fenêtre.`
        : `Ton pool s’éparpille sur ${String(activeColorsCount)} couleurs avec peu de fixeurs : choisis vite ton plan principal plutôt que de rester ouvert trop longtemps.`,
      cardIds: offColorBomb ? [offColorBomb.card.id] : [top.card.id],
    });
  }

  // 5. Curve slot saturation (2-drops or replaceable 3-drops) -> lower curve to multi-spell
  const saturatedThree = curve.saturatedThree && !top.card.isLand && top.card.cmc === 3;
  const saturatedTwo = twoDropCount >= 6 && !top.card.isLand && top.card.cmc === 2;
  if (saturatedThree || saturatedTwo) {
    const slot = saturatedThree ? 3 : 2;
    const count = saturatedThree ? threeDropCount : twoDropCount;
    const relief = closeToTop.find(
      ({ card }) =>
        card.id !== top.card.id &&
        ((!card.isLand && (card.cmc ?? 99) < slot && fitsColors(card, dominant)) ||
          matchesTwoDominantColors(card, dominant)),
    );
    signals.push({
      id: "multi-spell-curve",
      priority: relief ? 81 : 68,
      title: "Créneau saturé · pense double sort",
      message: relief
        ? `Tu as déjà ${String(count)} cartes à ${String(slot)} manas. ${relief.card.name} évite d’empiler un créneau plein et aide à lancer deux sorts par tour.`
        : `Tu as déjà ${String(count)} cartes à ${String(slot)} manas : les tours ${String(slot)} se remplacent vite en cube, cherche plus bas sur la courbe ou du mana.`,
      cardIds: relief ? [relief.card.id] : [top.card.id],
    });
  }

  // 6. One-mana interaction / acting before turn 3
  const cheapAnswer = topThree.find(
    ({ card }) =>
      fitsColors(card, dominant) &&
      (isCheapInteraction(card) || (!card.isLand && card.cmc === 1 && oneDropCount <= 1)),
  );
  if (
    cheapAnswer &&
    onColorSpells.length >= 4 &&
    (oneDropCount <= 1 || isCheapInteraction(cheapAnswer.card))
  ) {
    const threeOrFourCompeting = topThree.some(
      ({ card }) =>
        card.id !== cheapAnswer.card.id &&
        !card.isLand &&
        (card.cmc ?? 0) >= 3 &&
        fitsColors(card, dominant),
    );
    if (threeOrFourCompeting || oneDropCount <= 1) {
      signals.push({
        id: "one-mana-interaction",
        priority: isCheapInteraction(cheapAnswer.card) ? 75 : 66,
        title: "Priorité au tour 1 et au double sort",
        message: `${cheapAnswer.card.name} te permet d’agir dès le tour 1 et de doubler tes sorts : en cube, un sort à 1 mana surclasse souvent un tour 3 ou 4 ordinaire.`,
        cardIds: [cheapAnswer.card.id],
      });
    }
  }

  // 7. Wheel discipline (picks 1–7: take the universal card, try to wheel the narrower/heavier one)
  if (pickNumber <= 7 && closeToTop.length >= 2) {
    const universal = closeToTop.find(
      ({ card }) => isUniversallyDrafted(card) && fitsColors(card, dominant),
    );
    const wheelable = closeToTop.find(
      ({ card }) =>
        card.id !== universal?.card.id &&
        isLikelyWheelCandidate(card) &&
        fitsColors(card, dominant),
    );
    if (universal && wheelable) {
      signals.push({
        id: "wheel-discipline",
        priority: 73,
        title: "Prends l’universel, fais tourner le spécifique",
        message: `Entre deux choix proches, ${universal.card.name} intéresse toute la table tandis que ${wheelable.card.name} a plus de chances de faire le tour.`,
        cardIds: [universal.card.id, wheelable.card.id],
      });
    }
  }

  // 8. Threats vs answers balance (only when creature typing is present in pool)
  const typedSpells = onColorSpells.filter(
    (card) => Boolean(card.typeLine) || (card.types?.length ?? 0) > 0,
  );
  if (typedSpells.length >= 8) {
    const creatureCount = typedSpells.filter(isCreatureCard).length;
    if (creatureCount < Math.floor(typedSpells.length * 0.3)) {
      const threatOption = topThree.find(
        ({ card }) => isCreatureCard(card) && fitsColors(card, dominant),
      );
      signals.push({
        id: "threats-vs-answers",
        priority: 70,
        title: "Il faut des menaces pour conclure",
        message: threatOption
          ? `Seulement ${String(creatureCount)} créatures sur ${String(typedSpells.length)} sorts : ${threatOption.card.name} apporte la pression nécessaire pour fermer la partie.`
          : `Seulement ${String(creatureCount)} créatures sur ${String(typedSpells.length)} sorts : un deck tout en réponses laisse à l’adversaire le temps de revenir.`,
        cardIds: threatOption ? [threatOption.card.id] : undefined,
      });
    }
  }

  const ordered = [...signals].sort((left, right) => right.priority - left.priority);
  return {
    primaryCue: ordered[0] ?? null,
    signals: ordered,
  };
}

/**
 * Compact French mindset prompt block shared across AI draft coaches (DraftMaster & Lumen).
 */
export function formatMindsetPromptBlock(analysis?: DraftMindsetAnalysis): string {
  const rules = [
    "PRINCIPES DE DRAFT CUBE (MINDSET) :",
    "- S’engager dans un plan unique plutôt que rester ouvert trop longtemps : courir deux plans dilue le deck ; privilégie la cohérence et la capacité à fermer la fenêtre vite.",
    "- Valoriser les cartes gratuites (0 mana, coûts alternatifs gratuits, terrains utilitaires) : elles fluidifient le deck, nourrissent les synergies et facilitent le double sort.",
    "- Privilégier l’interaction et les sorts à 1 mana : commencer à agir seulement au tour 3 coûte cher, et un removal à 1 mana surclasse souvent un tour 3 ou 4 ordinaire.",
    "- Respecter la courbe pour faire double sort : évite d’empiler des créneaux déjà pleins (surtout les tours 3 remplaçables) et n’accumule pas de cartes à 4 manas ou plus sans accélération.",
    "- Assurer le mana des deux couleurs principales (fetchlands, bilands non engagés) avant tout splash.",
    "- Éviter les combos étroites et les cartes faibles qui ne servent qu’à améliorer une seule autre carte.",
    "- En début de booster (picks 1 à 7), prendre ce que toute la table convoite (mana rapide, fetchs, cartes gratuites, interactions à 1 mana) et laisser tourner les cartes lourdes ou spécifiques.",
  ];

  if (analysis && analysis.signals.length > 0) {
    rules.push(
      "SIGNAUX TACTIQUES DÉTECTÉS SUR CE BOOSTER :",
      ...analysis.signals.slice(0, 2).map((signal) => `- ${signal.title} : ${signal.message}`),
    );
  }

  return rules.join("\n");
}

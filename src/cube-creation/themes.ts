import type { LibraryCard } from "./types.ts";

interface Theme {
  readonly id: string;
  readonly label: string;
  /** Scryfall Oracle tags of the cards that reward the plan. */
  readonly payoffs: readonly string[];
  /** Scryfall Oracle tags of the cards that feed the plan. */
  readonly supports: readonly string[];
  readonly also?: (card: LibraryCard) => boolean;
}

const hasSubtype = (...names: readonly string[]) => {
  return (card: LibraryCard) => names.some((name) => card.subtypes.includes(name));
};

/** Closed list: the AI may only build on themes the card data can actually prove. */
export const THEMES: readonly Theme[] = [
  {
    id: "jetons",
    label: "Jetons et attaque en masse",
    payoffs: ["synergy-token", "synergy-token-creature", "creature-count-matters"],
    supports: ["repeatable-creature-tokens", "multiple-bodies", "power-boost-to-all"],
  },
  {
    id: "marqueurs",
    label: "Marqueurs +1/+1",
    payoffs: ["pp-counters-matter", "counters-matter", "gives-pp-counters-to-all"],
    supports: ["gives-pp-counters", "gains-pp-counters", "repeatable-pp-counters"],
  },
  {
    id: "sacrifice",
    label: "Sacrifice et morts rentables",
    payoffs: ["sacrifice-outlet-creature", "repeatable-sacrifice-outlet", "death-trigger"],
    supports: ["death-trigger-self", "cheat-death", "cheat-death-self", "reanimate-self"],
  },
  {
    id: "reanimation",
    label: "Réanimation",
    payoffs: ["reanimate", "reanimate-creature", "temporary-reanimation"],
    supports: ["discard-outlet", "mill-self", "graveyard-fuel"],
  },
  {
    id: "cimetiere",
    label: "Cimetière et récursion",
    payoffs: ["cards-in-graveyard-matter", "card-types-in-graveyard-matter"],
    supports: ["castable-from-graveyard", "activate-from-graveyard", "mill-self", "recursion"],
  },
  {
    id: "artefacts",
    label: "Artefacts",
    payoffs: ["synergy-artifact", "artifact-count-matters", "sacrifice-outlet-artifact"],
    supports: ["repeatable-artifact-tokens", "recursion-artifact", "reanimate-artifact"],
    also: (card) => /\bArtifact\b/u.test(card.typeLine),
  },
  {
    id: "sorts",
    label: "Éphémères et rituels",
    payoffs: ["synergy-instant", "synergy-sorcery", "synergy-noncreature"],
    supports: ["cantrip", "cast-trigger-you"],
  },
  {
    id: "gain_de_vie",
    label: "Gain de points de vie",
    payoffs: ["lifegain-matters", "repeatable-lifegain"],
    supports: ["lifegain"],
  },
  {
    id: "arrivees",
    label: "Blink et arrivées en jeu",
    payoffs: ["flicker", "flicker-creature"],
    supports: ["bounce"],
    also: (card) => card.isCreature && /\bwhen [^.]*\benters\b/iu.test(card.oracleText),
  },
  {
    id: "vol",
    label: "Créatures volantes et tempo",
    payoffs: ["synergy-flying"],
    supports: ["bounce", "gives-flying", "gains-flying"],
    also: (card) => card.isCreature && /\bflying\b/iu.test(card.oracleText),
  },
  {
    id: "agression",
    label: "Agression rapide",
    payoffs: ["attacking-matters", "gives-haste", "burn-player"],
    supports: ["attacking-matters-self", "gains-haste", "power-boost-to-all"],
    also: (card) => card.isCreature && card.cmc <= 2,
  },
  {
    id: "controle",
    label: "Contrôle et épuisement",
    payoffs: ["sweeper", "counterspell", "draw-engine"],
    supports: ["removal-creature", "pure-draw", "repeatable-removal"],
  },
  {
    id: "ramp",
    label: "Accélération et grosses menaces",
    payoffs: ["ramp", "land-ramp", "multi-land-ramp"],
    supports: ["power-matters"],
    also: (card) => card.isCreature && card.cmc >= 6,
  },
  {
    id: "terrains",
    label: "Terrains et landfall",
    payoffs: ["landfall", "land-count-matters"],
    supports: ["land-ramp", "tutor-land-to-battlefield", "untapper-land"],
  },
  {
    id: "defausse",
    label: "Défausse",
    payoffs: ["hand-disruption", "discard", "draw-matters"],
    supports: ["discard-outlet", "discarded-type-matters"],
  },
  {
    id: "equipements",
    label: "Équipements et auras",
    payoffs: ["quick-equip", "synergy-equipment", "synergy-aura"],
    supports: ["rescue-artifact", "rescue-enchantment"],
    also: hasSubtype("Equipment", "Aura"),
  },
  {
    id: "vol_de_cartes",
    label: "Prise de contrôle et copies",
    payoffs: ["theft", "theft-creature", "copy-creature"],
    supports: ["copy", "theft-cast"],
  },
];

const byId = new Map(THEMES.map((theme) => [theme.id, theme]));

export function isTheme(id: unknown): id is string {
  return typeof id === "string" && byId.has(id);
}

export function themeLabel(id: string): string {
  return byId.get(id)?.label ?? id;
}

/** 1 for a card rewarding the theme, 0.5 for one feeding it, 0 otherwise. */
export function themeFit(card: LibraryCard, id: string): number {
  const theme = byId.get(id);
  if (!theme || card.isLand) return 0;
  if (theme.payoffs.some((tag) => card.tags.has(tag))) return 1;
  if (theme.supports.some((tag) => card.tags.has(tag)) || theme.also?.(card)) return 0.5;
  return 0;
}

/** Above any theme: a tribe only works with numbers. Payoffs, then members, then changelings. */
export function tribeFit(card: LibraryCard, tribe: string): number {
  if (card.isLand) return 0;
  if (card.tags.has(`typal-${tribe.toLowerCase()}`)) return 1.5;
  if (card.subtypes.includes(tribe)) return 1.25;
  return /\bchangeling\b/iu.test(card.oracleText) ? 0.8 : 0;
}

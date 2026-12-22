import { COLORS } from "./library.ts";
import { themeFit, tribeFit } from "./themes.ts";
import {
  CreationError,
  type ArchetypeChoice,
  type ArchetypeConcept,
  type LibraryCard,
} from "./types.ts";

const LAND_SHARE = 0.11;
const COLORLESS_SHARE = 0.08;
const GOLD_SHARE = 0.1;
const SHORTLIST_SIZE = 70;
/** Enough cards for one archetype of an eight-player draft. */
const ARCHETYPE_GOAL = 24;
const FIT_THRESHOLD = 0.5;
/** Fewer creatures of a tribe than that cannot fill one deck once the packs are shared. */
const TRIBE_GOAL = 14;
/** Beyond that, a list of members no longer says what the archetype is about. */
const MAX_MEMBERS = 45;

const CREATURE_SHARE = { W: 0.58, U: 0.42, B: 0.5, R: 0.5, G: 0.62 } as const;
const INTERACTION_SHARE = { W: 0.24, U: 0.26, B: 0.3, R: 0.34, G: 0.14 } as const;
/** Share of spells at 0-1, 2, 3, 4, 5 and 6+ mana. */
const CURVE = [0.18, 0.27, 0.23, 0.16, 0.09, 0.07] as const;

export interface AssembledArchetype extends ArchetypeConcept {
  /** Cards of the cube that carry the plan, chosen first. */
  readonly keys: readonly string[];
  readonly supports: readonly string[];
  /** Members added by the local engine from the card data, not named by the AI. */
  readonly inferred: ReadonlySet<string>;
}

export interface AssembledCube {
  readonly cards: readonly LibraryCard[];
  readonly archetypes: readonly AssembledArchetype[];
  readonly warnings: readonly string[];
}

export function archetypeFit(card: LibraryCard, archetype: ArchetypeConcept): number {
  if (card.isLand || !card.colors.every((color) => archetype.colors.includes(color))) return 0;
  const fits = archetype.themes.map((theme) => themeFit(card, theme));
  if (archetype.tribe) fits.push(tribeFit(card, archetype.tribe));
  return Math.max(0, ...fits);
}

/** What the AI chooses from: the most relevant cards of the pair, gold ones first at equal fit. */
export function shortlist(
  pool: readonly LibraryCard[],
  archetype: ArchetypeConcept,
): readonly LibraryCard[] {
  return pool
    .filter((card) => archetypeFit(card, archetype) > 0)
    .map((card) => ({
      card,
      value: archetypeFit(card, archetype) + card.score / 55 + (card.colors.length === 2 ? 0.3 : 0),
    }))
    .sort((left, right) => right.value - left.value)
    .slice(0, SHORTLIST_SIZE)
    .map(({ card }) => card);
}

function curveSlot(card: LibraryCard): number {
  return Math.max(0, Math.min(5, Math.floor(card.cmc) - 1));
}

function pairOf(colors: readonly string[]): string {
  return colors.join("");
}

function groupBy(cards: readonly LibraryCard[], keyOf: (card: LibraryCard) => string) {
  const groups = new Map<string, LibraryCard[]>();
  for (const card of cards) {
    const key = keyOf(card);
    groups.set(key, [...(groups.get(key) ?? []), card]);
  }
  return groups;
}

export function assembleCube(
  pool: readonly LibraryCard[],
  size: number,
  archetypes: readonly ArchetypeConcept[],
  choices: readonly ArchetypeChoice[],
): AssembledCube {
  const warnings: string[] = [];
  const spells = pool.filter((card) => !card.isLand);
  const byColors = groupBy(spells, (card) => pairOf(card.colors));
  const supply = (key: string) => byColors.get(key) ?? [];

  const lands = chooseLands(pool, Math.round(size * LAND_SHARE), archetypes);
  const pairs = archetypes.map((archetype) => pairOf(archetype.colors));
  const quotas = new Map<string, number>();
  const goldPerPair = Math.round((size * GOLD_SHARE) / pairs.length);
  for (const pair of pairs) quotas.set(pair, Math.min(goldPerPair, supply(pair).length));
  quotas.set("", Math.min(Math.round(size * COLORLESS_SHARE), supply("").length));
  fillQuotas(quotas, size - lands.length, pairs, (key) => supply(key).length);

  const chosen = new Map<string, LibraryCard>();
  const selection = createSelection(archetypes, choices);
  for (const [key, quota] of quotas) {
    for (const card of selection.pick(supply(key), quota, key)) chosen.set(card.oracleId, card);
  }
  for (const card of lands) chosen.set(card.oracleId, card);

  const cards = orderForReading([...chosen.values()]);
  const assembled = archetypes.map((archetype, index) =>
    describeArchetype(archetype, choices[index], cards, chosen),
  );
  for (const archetype of assembled) {
    const count = archetype.keys.length + archetype.supports.length;
    if (count < ARCHETYPE_GOAL)
      warnings.push(`${archetype.name} : ${String(count)} cartes seulement servent son plan.`);
    const { tribe } = archetype;
    const members = cards.filter(
      (card) =>
        tribe !== null && card.subtypes.includes(tribe) && archetypeFit(card, archetype) > 0,
    ).length;
    if (tribe && members < TRIBE_GOAL)
      warnings.push(`${archetype.name} : ${String(members)} ${tribe} seulement dans ses couleurs.`);
  }
  const fixing = lands.length / size;
  if (fixing < LAND_SHARE * 0.8)
    warnings.push(
      `Peu de terrains multicolores à ce niveau : ${String(lands.length)} sur ${String(size)} cartes.`,
    );
  return { cards, archetypes: assembled, warnings };
}

/** The same number of lands for every pair, then the ones that serve everybody. */
function chooseLands(
  pool: readonly LibraryCard[],
  target: number,
  archetypes: readonly ArchetypeConcept[],
): readonly LibraryCard[] {
  const byPair = groupBy(
    pool.filter((card) => card.fixes.length === 2).sort((a, b) => b.score - a.score),
    (card) => pairOf(card.fixes),
  );
  const available = archetypes.map(({ colors }) => byPair.get(pairOf(colors)) ?? []);
  const perPair = Math.min(
    Math.floor((target * 0.85) / archetypes.length),
    ...available.map(({ length }) => length),
  );
  const duals = available.flatMap((lands) => lands.slice(0, perPair));
  const rainbow = pool
    .filter((card) => card.fixes.length === COLORS.length)
    .sort((a, b) => b.score - a.score)
    .slice(0, target - duals.length);
  return [...duals, ...rainbow];
}

/** Spreads the remaining places evenly over the five colors, then wherever cards remain. */
function fillQuotas(
  quotas: Map<string, number>,
  total: number,
  pairs: readonly string[],
  supplyOf: (key: string) => number,
): void {
  let missing = total - [...quotas.values()].reduce((sum, quota) => sum + quota, 0);
  for (const group of [COLORS, [""], pairs] as readonly (readonly string[])[]) {
    let progressed = true;
    while (missing > 0 && progressed) {
      progressed = false;
      // A round smaller than the group would favor its first colors: colorless takes the rest.
      if (group === COLORS && missing < group.length && supplyOf("") > (quotas.get("") ?? 0)) break;
      for (const key of group) {
        const quota = quotas.get(key) ?? 0;
        if (missing === 0 || quota >= supplyOf(key)) continue;
        quotas.set(key, quota + 1);
        missing -= 1;
        progressed = true;
      }
    }
  }
  if (missing > 0)
    throw new CreationError(
      `La bibliothèque de la guilde n’a pas assez de cartes à ce niveau : il en manque ${String(missing)}. Choisissez une taille plus petite ou un autre niveau.`,
    );
}

function createSelection(
  archetypes: readonly ArchetypeConcept[],
  choices: readonly ArchetypeChoice[],
) {
  const plans = archetypes.map((archetype, index) => ({
    archetype,
    keys: new Set(choices[index]?.keys),
    supports: new Set(choices[index]?.supports),
    members: 0,
  }));

  function planValue(card: LibraryCard): number {
    let best = 0;
    for (const plan of plans) {
      const chosen = plan.keys.has(card.oracleId)
        ? 1.2
        : plan.supports.has(card.oracleId)
          ? 0.7
          : 0;
      const value = Math.max(chosen, archetypeFit(card, plan.archetype) * 0.45);
      // A plan already well served stops pulling cards away from the others.
      best = Math.max(best, value * (plan.members >= ARCHETYPE_GOAL ? 0.7 : 1));
    }
    return best;
  }

  return {
    pick(cards: readonly LibraryCard[], quota: number, colors: string): readonly LibraryCard[] {
      const color = colors.length === 1 ? (colors as keyof typeof CREATURE_SHARE) : null;
      const creatureGoal = quota * (color ? CREATURE_SHARE[color] : 0.5);
      const interactionGoal = quota * (color ? INTERACTION_SHARE[color] : 0.2);
      const remaining = new Set(cards);
      const picked: LibraryCard[] = [];
      const curve = CURVE.map(() => 0);
      let creatures = 0;
      let interaction = 0;

      function valueOf(card: LibraryCard): number {
        const slot = curveSlot(card);
        const planned = Math.max(1, quota * (CURVE[slot] ?? 0));
        const crowding = ((curve[slot] ?? 0) + 1 - planned) / planned;
        return (
          planValue(card) +
          (card.score / 55) * 0.8 +
          (card.isCreature ? 0.5 * Math.max(0, 1 - creatures / creatureGoal) : 0) +
          (card.isInteraction ? 0.5 * Math.max(0, 1 - interaction / interactionGoal) : 0) -
          (card.isCreature && creatures >= creatureGoal * 1.15 ? 0.4 : 0) -
          Math.max(0, Math.min(1, crowding)) * 0.6
        );
      }

      while (picked.length < quota) {
        let best: LibraryCard | undefined;
        let bestValue = -Infinity;
        for (const card of remaining) {
          const value = valueOf(card);
          if (value > bestValue) [best, bestValue] = [card, value];
        }
        if (!best) break;
        remaining.delete(best);
        picked.push(best);
        curve[curveSlot(best)] = (curve[curveSlot(best)] ?? 0) + 1;
        creatures += Number(best.isCreature);
        interaction += Number(best.isInteraction);
        for (const plan of plans) {
          const { oracleId } = best;
          if (
            plan.keys.has(oracleId) ||
            plan.supports.has(oracleId) ||
            archetypeFit(best, plan.archetype) >= FIT_THRESHOLD
          )
            plan.members += 1;
        }
      }
      return picked;
    },
  };
}

function describeArchetype(
  archetype: ArchetypeConcept,
  choice: ArchetypeChoice | undefined,
  cards: readonly LibraryCard[],
  chosen: ReadonlyMap<string, LibraryCard>,
): AssembledArchetype {
  const named = new Set([...(choice?.keys ?? []), ...(choice?.supports ?? [])]);
  const others = cards
    .filter((card) => !named.has(card.oracleId) && archetypeFit(card, archetype) >= FIT_THRESHOLD)
    .sort(
      (left, right) =>
        archetypeFit(right, archetype) - archetypeFit(left, archetype) || right.score - left.score,
    )
    .map((card) => card.oracleId)
    .slice(0, MAX_MEMBERS - named.size);
  const keys = (choice?.keys ?? []).filter((id) => chosen.has(id));
  // A plan needs a face: without surviving AI picks, its best cards take that place.
  const promoted = keys.length > 0 ? [] : others.slice(0, 6);
  const supports = [
    ...(choice?.supports ?? []).filter((id) => chosen.has(id)),
    ...others.filter((id) => !promoted.includes(id)),
  ];
  return { ...archetype, keys: [...keys, ...promoted], supports, inferred: new Set(others) };
}

function orderForReading(cards: readonly LibraryCard[]): readonly LibraryCard[] {
  const column = (card: LibraryCard) => {
    if (card.isLand) return 7;
    if (card.colors.length === 0) return 6;
    return card.colors.length > 1 ? 5 : COLORS.indexOf(card.colors[0] ?? "W");
  };
  return [...cards].sort(
    (left, right) =>
      column(left) - column(right) ||
      left.cmc - right.cmc ||
      left.name.localeCompare(right.name, "en"),
  );
}

import type { MasterCatalogCard, CubeTier } from "./types.ts";
import {
  computeCubeTierThresholds,
  scoreToRelativeTierWithThresholds,
  type CubeTierThreshold,
} from "./relative-tier-engine.ts";

export type SwapType = "strict_upgrade" | "versatile_alternative" | "archetype_booster";

export interface CubeCobraStats {
  readonly elo?: number | undefined;
  readonly cubeCount?: number | undefined;
  readonly popularity?: number | undefined;
}

export interface CardReleaseInfo {
  readonly firstPrintYear: number;
  readonly released_at?: string | undefined;
  readonly set?: string | undefined;
  readonly setName?: string | undefined;
  readonly rarity?: string | undefined;
}

export interface MetaAddedValueAnalysis {
  readonly summary: string;
  readonly affectedArchetypes: readonly string[];
  readonly strategicRole: string;
  readonly benchmarkPresence?: string | undefined;
  readonly releaseContext: string;
}

export interface UpgradeCardRef {
  readonly oracleId: string;
  readonly name: string;
  readonly score: number;
  readonly tier?: CubeTier | undefined;
  readonly cmc: number;
  readonly typeLine: string;
  readonly imageUrl?: string | undefined;
  readonly frenchName?: string | undefined;
  readonly frenchImageUrl?: string | undefined;
  readonly colors: readonly string[];
  readonly releaseYear?: number | undefined;
  readonly set?: string | undefined;
  readonly isRecent?: boolean | undefined;
}

export interface UpgradeProposal {
  readonly targetCard: UpgradeCardRef;
  readonly suggestedCard: UpgradeCardRef;
  readonly swapType: SwapType;
  readonly scoreDelta: number;
  readonly reason: string;
  readonly metaAddedValue: MetaAddedValueAnalysis;
  readonly releaseYear?: number | undefined;
  readonly isRecent?: boolean | undefined;
  readonly benchmarkCubes?: readonly string[] | undefined;
  readonly cubeCobraStats?: CubeCobraStats | undefined;
  readonly rankingScore: number;
  readonly rankingFactors: readonly RankingFactor[];
}

export interface UpgradeTargetSummary {
  readonly name: string;
  readonly frenchName?: string | undefined;
  readonly score: number;
  readonly tier?: CubeTier | undefined;
  readonly scoreDelta: number;
  readonly reason: string;
}

export interface EdhrecTribalInfo {
  readonly tribes: readonly string[];
  readonly synergy: number;
  readonly numDecks?: number | undefined;
  readonly inclusionRate?: number | undefined;
  readonly isTopCommander?: boolean | undefined;
  readonly isUniversalTribal?: boolean | undefined;
}

export interface MaybeboardSuggestion {
  readonly card: UpgradeCardRef;
  readonly archetypes: readonly string[];
  readonly role: "staple" | "archetype_payoff" | "engine" | "premium_interaction";
  readonly section?: "tribal" | "universal" | undefined;
  readonly tribes?: readonly string[] | undefined;
  readonly edhrecSynergy?: number | undefined;
  readonly rationale: string;
  readonly metaAddedValue: MetaAddedValueAnalysis;
  readonly releaseYear?: number | undefined;
  readonly isRecent?: boolean | undefined;
  readonly benchmarkCubes?: readonly string[] | undefined;
  readonly cubeCobraStats?: CubeCobraStats | undefined;
  readonly replacesCards?: readonly UpgradeTargetSummary[] | undefined;
  readonly rankingScore: number;
  readonly rankingFactors: readonly RankingFactor[];
  /** Hand-written opinion, joined from the cube's maybeboard-notes.json by data:sync. */
  readonly curatorNote?:
    { readonly verdict: "adopter" | "tester" | "passer"; readonly note: string } | undefined;
}

export interface RankingFactor {
  readonly key:
    | "power"
    | "role_alignment"
    | "mana_efficiency"
    | "tribal_coherence"
    | "edhrec_tribal_synergy"
    | "tribal_versatility"
    | "recent_release"
    | "peer_benchmark"
    | "popularity"
    | "elo"
    | "direct_replacement"
    | "archetype_match"
    | "synergy_overlap";
  readonly points: number;
}

export interface AdvisorSourceFingerprint {
  readonly id: string;
  readonly version: string;
  readonly sha256: string;
  readonly license: string;
  readonly method: string;
}

export interface AdvisorRunContext {
  readonly generatedAt: string;
  readonly catalog: AdvisorSourceFingerprint;
  readonly releaseMetadata: AdvisorSourceFingerprint;
  readonly benchmarks: AdvisorSourceFingerprint;
  readonly cubeCobra: AdvisorSourceFingerprint;
}

export interface CubeSuggestionsReport {
  readonly schemaVersion: 2;
  readonly engineVersion: "cube-upgrade-advisor@9";
  readonly cubeKey: string;
  readonly snapshotId: string;
  readonly generatedAt: string;
  readonly sourceProvenance: AdvisorRunContext & {
    readonly recentWindow: {
      readonly years: 3;
      readonly referenceYear: number | null;
      readonly earliestYear: number | null;
    };
  };
  readonly sourceCoverage: {
    readonly catalogCards: number;
    readonly availableCandidates: number;
    readonly benchmarkCards: number;
    readonly benchmarkCardsInCatalog: number;
    readonly missingBenchmarkCards: number;
    readonly benchmarkCoveragePercentage: number;
  };
  readonly stats: {
    readonly totalUpgrades: number;
    readonly totalMaybeboard: number;
    readonly tribalMaybeboardCount?: number | undefined;
    readonly universalMaybeboardCount?: number | undefined;
    readonly recentUpgradesCount: number;
    readonly benchmarkMatchesCount: number;
    readonly recentMaybeboardCount: number;
    readonly directReplacementMaybeboardCount: number;
  };
  readonly upgrades: Record<string, UpgradeProposal>;
  readonly maybeboard: readonly MaybeboardSuggestion[];
}

export interface AdvisorCubeMeta {
  readonly cubeKey: string;
  readonly activeSnapshotId?: string | undefined;
  readonly archetypes?: readonly {
    readonly id: string;
    readonly name: string;
    readonly primaryColors?: readonly string[];
    readonly splashColors?: readonly string[];
    readonly creatureTypes?: readonly string[];
    readonly keyCards?: readonly string[];
    readonly supportCards?: readonly string[];
    /** Curated archetype category (aggro, midrange, control, ramp, combo). */
    readonly category?: string | undefined;
  }[];
  readonly dominantMechanics?: readonly string[];
  /**
   * Ids of the combo archetypes curated in every cube (Tier 1 data). A card that our cubes play
   * only for those archetypes is a combo piece, whose power means nothing without its combo.
   */
  readonly peerComboArchetypeIds?: readonly string[] | undefined;
}

interface AdvisorCubePolicy {
  readonly rarity: "pauper" | "peasant" | "unrestricted";
  readonly preserveCreatureTypes: boolean;
  readonly allowsRestrictedFastMana: boolean;
}

const MIN_INTERESTING_CARD_SCORE = 25;
const UPGRADE_RECENCY_BONUS = 6;
const MAYBEBOARD_RECENCY_BONUS = 6;
const RECENT_WINDOW_YEARS = 3;
const MAX_DISCOVERY_SCORE_GAP = 6;
/**
 * The maybeboard has no target size: it lists every card that brings a real added value and
 * nothing else. This ceiling only keeps the largest cubes reviewable.
 */
export const MAX_MAYBEBOARD_SUGGESTIONS = 50;
/** Tribal cubes need room to showcase top cards across every tribe plus a separate universal slice. */
export const MAX_TRIBAL_MAYBEBOARD_SUGGESTIONS = 80;
/** EDHREC-proven tribal payoffs have lower generic CubeCobra Elo than Vintage staples. */
const MIN_TRIBAL_DISCOVERY_SCORE = 15;
const MIN_EDHREC_TRIBAL_SYNERGY = 0.25;
const MAX_UNIVERSAL_IN_TRIBAL_MAYBEBOARD = 15;
const MIN_PER_TRIBE_FAMILY_SLOTS = 6;
/** A direct replacement is worth noting when it clearly outclasses the slot it takes. */
const MIN_ADDED_VALUE_REPLACEMENT_DELTA = 10;
/** A card without a slot must be played by a peer cube and rank in this cube's tier A or better. */
const DISCOVERY_MIN_TIER = "A";

/**
 * Minimum power of a discovery, i.e. a card that replaces no identified slot: the score that
 * would place it in the cube's tier A. Falls back to the global floor for an empty cube.
 */
function getDiscoveryMinScore(thresholds: readonly CubeTierThreshold[]): number {
  return (
    thresholds.find((threshold) => threshold.tier === DISCOVERY_MIN_TIER)?.minScore ??
    MIN_INTERESTING_CARD_SCORE
  );
}

function getRecentReferenceYear(
  releaseMetadataMap?: ReadonlyMap<string, CardReleaseInfo>,
): number | undefined {
  if (!releaseMetadataMap) return undefined;
  const years = [...releaseMetadataMap.values()]
    .map((release) => release.firstPrintYear)
    .filter((year) => Number.isInteger(year));
  return years.length > 0 ? Math.max(...years) : undefined;
}

function isRecentRelease(
  releaseInfo: CardReleaseInfo | undefined,
  referenceYear: number | undefined,
): boolean {
  return (
    releaseInfo !== undefined &&
    referenceYear !== undefined &&
    releaseInfo.firstPrintYear >= referenceYear - (RECENT_WINDOW_YEARS - 1)
  );
}

function sumRankingFactors(factors: readonly RankingFactor[]): number {
  return factors.reduce((sum, factor) => sum + factor.points, 0);
}

function getAdvisorCubePolicy(cubeKey: string): AdvisorCubePolicy {
  return {
    rarity:
      cubeKey === "hugues_pauper"
        ? "pauper"
        : cubeKey === "titou_arena_peasant_plus"
          ? "peasant"
          : "unrestricted",
    preserveCreatureTypes: cubeKey === "titou_tribal",
    allowsRestrictedFastMana: cubeKey === "nico_candyshop" || cubeKey === "papayou_cube",
  };
}

function getCardScore(card: MasterCatalogCard): number {
  return Number.isFinite(card.powerScore.score) ? card.powerScore.score : 1;
}

function getCardTier(
  card: MasterCatalogCard,
  cubeKey: string,
  thresholds?: readonly CubeTierThreshold[],
): CubeTier {
  const ana = card.cubeAnalyses[cubeKey];
  if (ana?.tier) return ana.tier;
  if (thresholds && thresholds.length > 0) {
    const score = getCardScore(card);
    return scoreToRelativeTierWithThresholds(score, thresholds);
  }
  return "C";
}

/**
 * Key pieces of the cube's archetypes (curated Tier 1 data) are never proposed for a cut: their
 * power score comes from limited-oriented signals that undervalue narrow but decisive combo and
 * engine cards (Show and Tell, Griselbrand, a Twin enabler).
 */
function getProtectedOracleIds(cubeMeta?: AdvisorCubeMeta): ReadonlySet<string> {
  return new Set(cubeMeta?.archetypes?.flatMap((archetype) => archetype.keyCards ?? []) ?? []);
}

function isKeyCard(
  card: MasterCatalogCard,
  cubeKey: string,
  protectedOracleIds: ReadonlySet<string>,
): boolean {
  return protectedOracleIds.has(card.oracleId) || card.cubeAnalyses[cubeKey]?.metaRole === "key";
}

function getSupportOracleIds(cubeMeta?: AdvisorCubeMeta): ReadonlySet<string> {
  return new Set(cubeMeta?.archetypes?.flatMap((archetype) => archetype.supportCards ?? []) ?? []);
}

/**
 * Support pieces of the cube's archetypes (curated Tier 1 data) are cut only for a decisive gain:
 * like key pieces, their power score undervalues what they do for their archetype (a ritual for
 * Storm, a looter for Reanimator), so a gain that would replace a plain filler is not enough.
 */
const MIN_SCORE_DELTA_SUPPORT_TARGET = 15;

function isSupportCard(
  card: MasterCatalogCard,
  cubeKey: string,
  supportOracleIds: ReadonlySet<string>,
): boolean {
  return supportOracleIds.has(card.oracleId) || card.cubeAnalyses[cubeKey]?.metaRole === "support";
}

function isWeakTarget(
  card: MasterCatalogCard,
  cubeKey: string,
  protectedOracleIds: ReadonlySet<string>,
): boolean {
  if (isKeyCard(card, cubeKey, protectedOracleIds)) return false;
  const score = getCardScore(card);
  const tier = getCardTier(card, cubeKey);
  const fit = card.cubeAnalyses[cubeKey]?.fit;

  if (fit === "trap") return true;
  if (["D+", "D", "D-", "F"].includes(tier)) return true;
  if (score <= 20) return true;
  return false;
}

/**
 * A slot-for-slot swap keeps the exact color identity of the slot: a gold card is the
 * cube's reward for playing that color pair, so replacing it with a mono-color card
 * silently removes the pair's signpost (and a mono slot cannot become gold either).
 */
function areColorsCompatible(
  targetColors: readonly string[],
  candidateColors: readonly string[],
): boolean {
  if (targetColors.length !== candidateColors.length) return false;
  return targetColors.every((color) => candidateColors.includes(color));
}

/** Minimum power gain for a same-cost swap. */
const MIN_SCORE_DELTA_SAME_CMC = 5;
/** A cheaper slot shifts the curve: the swap must clearly be worth it. */
const MIN_SCORE_DELTA_CMC_DOWN = 8;
/** A more expensive slot slows the curve: the swap must be worth it even more. */
const MIN_SCORE_DELTA_CMC_UP = 12;
/** Slot-for-slot swaps never move more than one mana away from the replaced card. */
const MAX_CMC_SHIFT = 1;

function getMinimumScoreDelta(cmcDelta: number): number {
  if (cmcDelta > 0) return MIN_SCORE_DELTA_CMC_UP;
  if (cmcDelta < 0) return MIN_SCORE_DELTA_CMC_DOWN;
  return MIN_SCORE_DELTA_SAME_CMC;
}

function areTypesCompatible(target: MasterCatalogCard, candidate: MasterCatalogCard): boolean {
  const targetIsCreature = target.types.includes("Creature");
  const candIsCreature = candidate.types.includes("Creature");
  if (targetIsCreature !== candIsCreature) return false;

  const targetIsLand = target.isLand || target.types.includes("Land");
  const candIsLand = candidate.isLand || candidate.types.includes("Land");
  if (targetIsLand !== candIsLand) return false;

  const targetIsPW = target.types.includes("Planeswalker");
  const candIsPW = candidate.types.includes("Planeswalker");
  if (targetIsPW !== candIsPW) return false;

  for (const preservedType of ["Artifact", "Enchantment", "Battle"] as const) {
    if (target.types.includes(preservedType) && !candidate.types.includes(preservedType)) {
      return false;
    }
  }

  const specializedSubtypes = new Set([
    "Aura",
    "Class",
    "Clue",
    "Equipment",
    "Food",
    "Map",
    "Saga",
    "Treasure",
    "Vehicle",
  ]);
  const targetSpecializations = target.subtypes.filter((subtype) =>
    specializedSubtypes.has(subtype),
  );
  const candidateSpecializations = candidate.subtypes.filter((subtype) =>
    specializedSubtypes.has(subtype),
  );
  if (
    (targetSpecializations.length > 0 || candidateSpecializations.length > 0) &&
    !targetSpecializations.some((subtype) => candidateSpecializations.includes(subtype))
  ) {
    return false;
  }

  const targetIsInstantOrSorcery =
    target.types.includes("Instant") || target.types.includes("Sorcery");
  const candIsInstantOrSorcery =
    candidate.types.includes("Instant") || candidate.types.includes("Sorcery");
  if (targetIsInstantOrSorcery && !candIsInstantOrSorcery) return false;
  if (!targetIsInstantOrSorcery && candIsInstantOrSorcery) return false;

  return true;
}

type RulesFunction =
  | "blink"
  | "card_selection"
  | "counterspell"
  | "discard"
  | "mana"
  | "reanimation"
  | "removal"
  | "tokens";

function getRulesFunctions(card: MasterCatalogCard): ReadonlySet<RulesFunction> {
  // Reminder text explains a keyword, it is not a function of the card (earthbend's reminder
  // mentions exiling and returning a land you control, which is not a blink).
  const text = card.oracleText.toLowerCase().replace(/\([^)]*\)/g, "");
  const functions = new Set<RulesFunction>();

  // Removal targets an opponent's permanent: "exile target creature you control" is a blink.
  const removesOpponentPermanent = text
    .split(/[.\n]/)
    .some(
      (sentence) =>
        (sentence.includes("destroy target") || sentence.includes("exile target")) &&
        !sentence.includes("you control") &&
        !sentence.includes("you own"),
    );
  if (
    removesOpponentPermanent ||
    /deals? [^.]*(?:damage to any target|damage to target)/.test(text) ||
    /target creature[^.]*gets -[\dx]+\/-[\dx]+/.test(text)
  ) {
    functions.add("removal");
  }
  if (text.includes("counter target spell")) functions.add("counterspell");
  if (
    text.includes("draw a card") ||
    text.includes("draw two cards") ||
    text.includes("draw three cards") ||
    text.includes("scry ") ||
    text.includes("surveil ") ||
    text.includes("look at the top")
  ) {
    functions.add("card_selection");
  }
  if (
    /add (?:an additional )?\{/.test(text) ||
    text.includes("add one mana") ||
    text.includes("add two mana") ||
    /search your library for [^.]*land card[^.]*battlefield/.test(text)
  ) {
    functions.add("mana");
  }
  if (/from (?:a|your) graveyard to the battlefield/.test(text)) {
    functions.add("reanimation");
  }
  if (text.includes("exile") && text.includes("you control") && text.includes("return")) {
    functions.add("blink");
  }
  if (/create [^.]* token/.test(text)) functions.add("tokens");
  if (
    text.includes("opponent discards") ||
    text.includes("target player discards") ||
    text.includes("that player discards")
  ) {
    functions.add("discard");
  }

  return functions;
}

function areRulesFunctionsCompatible(
  target: MasterCatalogCard,
  candidate: MasterCatalogCard,
): boolean {
  const targetFunctions = getRulesFunctions(target);
  const candidateFunctions = getRulesFunctions(candidate);
  if (targetFunctions.size === 0 && candidateFunctions.size === 0) return true;
  // Only one side has a recognised Oracle function: the curated roles must still align
  // (a blink spell is not replaced by an unrecognised bounce or a vanilla threat).
  if (targetFunctions.size === 0 || candidateFunctions.size === 0) {
    return getRoleAlignmentBonus(target, candidate) > 0;
  }
  return [...targetFunctions].some((role) => candidateFunctions.has(role));
}

const ALL_MANA_COLORS = ["W", "U", "B", "R", "G"] as const;

function getLandManaColors(card: MasterCatalogCard): readonly string[] {
  if (card.producesColors.length > 0) return card.producesColors;
  const text = card.oracleText.toLowerCase();
  if (text.includes("any color") || text.includes("basic land card")) return ALL_MANA_COLORS;
  return card.colorIdentity;
}

function preservesLandManaAccess(target: MasterCatalogCard, candidate: MasterCatalogCard): boolean {
  if (!target.isLand && !target.types.includes("Land")) return true;
  const targetColors = getLandManaColors(target);
  const candidateColors = getLandManaColors(candidate);
  if (targetColors.length === 0) return candidateColors.length === 0;
  return targetColors.every((color) => candidateColors.includes(color));
}

const FUNCTIONAL_ROLE_FAMILIES = [
  ["premium_removal", "situational_removal"],
  ["engine", "card_advantage"],
  ["mana_ramp", "mana_fixing"],
  ["bomb", "finisher", "beater"],
  ["cantrip"],
  ["synergy_payoff", "synergy_enabler"],
] as const;

function getRoleAlignmentBonus(target: MasterCatalogCard, candidate: MasterCatalogCard): number {
  const targetRoles = new Set(target.objectiveAnalysis.roles);
  const candidateRoles = new Set(candidate.objectiveAnalysis.roles);
  const alignedFamilies = FUNCTIONAL_ROLE_FAMILIES.filter(
    (family) =>
      family.some((role) => targetRoles.has(role)) &&
      family.some((role) => candidateRoles.has(role)),
  ).length;
  return Math.min(12, alignedFamilies * 8);
}

function isPauperLegal(
  card: MasterCatalogCard,
  relInfo?: CardReleaseInfo,
  hasBenchmarkMatch = false,
): boolean {
  if (hasBenchmarkMatch) return true;
  if (card.presentInCubes.includes("hugues_pauper")) return true;
  if (card.types.includes("Planeswalker") || card.types.includes("Battle")) return false;
  if (card.subtypes.includes("Saga")) return false;

  const obj = card as unknown as { legalities?: Record<string, string>; rarity?: string };
  if (obj.legalities?.Pauper === "not_legal") return false;
  if (obj.rarity && obj.rarity !== "common") return false;

  if (relInfo?.rarity && relInfo.rarity !== "common") return false;
  return true;
}

function isPeasantLegal(
  card: MasterCatalogCard,
  relInfo?: CardReleaseInfo,
  hasBenchmarkMatch = false,
): boolean {
  if (hasBenchmarkMatch) return true;
  if (card.presentInCubes.includes("titou_arena_peasant_plus")) return true;
  if (card.isLand || card.types.includes("Land")) return true;
  if (card.types.includes("Planeswalker")) return false;

  const obj = card as unknown as { rarity?: string };
  if (obj.rarity && !["common", "uncommon"].includes(obj.rarity)) return false;
  if (relInfo?.rarity && !["common", "uncommon"].includes(relInfo.rarity)) return false;
  return true;
}

/** Curated synergy tags that mark a card as a piece of a combo kill. */
const COMBO_SYNERGY_TAGS = new Set(["combo", "engine:storm", "alternate-win-condition"]);

/**
 * A combo piece, per the curation of the other cubes: tagged as part of a combo kill, or played
 * there only by combo archetypes ("*_staple" import labels say nothing about how it is used).
 */
function isComboPiece(
  card: MasterCatalogCard,
  cubeKey: string,
  comboArchetypeIds: ReadonlySet<string>,
): boolean {
  const otherAnalyses = Object.entries(card.cubeAnalyses)
    .filter(([key]) => key !== cubeKey)
    .map(([, analysis]) => analysis);
  if (
    otherAnalyses.some((analysis) =>
      analysis.synergyTags.some((tag) => COMBO_SYNERGY_TAGS.has(tag)),
    )
  ) {
    return true;
  }
  const archetypes = otherAnalyses
    .flatMap((analysis) => analysis.archetypes)
    .filter((id) => !id.endsWith("_staple"));
  return archetypes.length > 0 && archetypes.every((id) => comboArchetypeIds.has(id));
}

interface CandidateContext {
  readonly cubeKey: string;
  readonly policy: AdvisorCubePolicy;
  /** The cube has no combo archetype, so a combo piece has nothing to combo with. */
  readonly rejectsComboPieces: boolean;
  readonly comboArchetypeIds: ReadonlySet<string>;
  readonly supportedCreatureTypes: ReadonlySet<string>;
}

function getCandidateContext(cubeKey: string, cubeMeta?: AdvisorCubeMeta): CandidateContext {
  return {
    cubeKey,
    policy: getAdvisorCubePolicy(cubeKey),
    rejectsComboPieces: !(cubeMeta?.archetypes ?? []).some(
      (archetype) => archetype.category === "combo",
    ),
    comboArchetypeIds: new Set(cubeMeta?.peerComboArchetypeIds ?? []),
    supportedCreatureTypes: getSupportedCreatureTypes(cubeMeta),
  };
}

/** In a tribal cube, a card of one of its tribes keeps a role even without its combo. */
function hasTribalRole(card: MasterCatalogCard, context: CandidateContext): boolean {
  return (
    context.policy.preserveCreatureTypes &&
    (isChangelingCard(card) ||
      isUniversalTribalCard(card) ||
      getCardTribes(card, context.supportedCreatureTypes).length > 0)
  );
}

function isCandidateAllowedByPolicy(
  card: MasterCatalogCard,
  context: CandidateContext,
  releaseInfo: CardReleaseInfo | undefined,
  hasBenchmarkMatch: boolean,
): boolean {
  const { policy } = context;
  if (policy.rarity === "pauper" && !isPauperLegal(card, releaseInfo, hasBenchmarkMatch)) {
    return false;
  }
  if (policy.rarity === "peasant" && !isPeasantLegal(card, releaseInfo, hasBenchmarkMatch)) {
    return false;
  }
  // A peer benchmark of this cube playing the card proves it works without its combo here.
  if (
    context.rejectsComboPieces &&
    !hasBenchmarkMatch &&
    !hasTribalRole(card, context) &&
    isComboPiece(card, context.cubeKey, context.comboArchetypeIds)
  ) {
    return false;
  }
  return (
    policy.allowsRestrictedFastMana ||
    !POWER_9_AND_RESTRICTED_FAST_MANA.has(card.name.toLowerCase())
  );
}

export const TITOU_TRIBAL_SPECIFIC_TRIBES = new Set([
  "Dragon",
  "Goblin",
  "Elf",
  "Vampire",
  "Angel",
  "Wizard",
  "Wolf",
  "Werewolf",
  "Shapeshifter",
]);

export const TITOU_TRIBAL_SECONDARY_TRIBES = new Set(["Human", "Cleric"]);

function getSupportedCreatureTypes(cubeMeta?: AdvisorCubeMeta): ReadonlySet<string> {
  const configuredTypes =
    cubeMeta?.archetypes?.flatMap((archetype) => archetype.creatureTypes ?? []) ?? [];
  if (configuredTypes.length > 0) return new Set(configuredTypes);
  return new Set([...TITOU_TRIBAL_SPECIFIC_TRIBES, ...TITOU_TRIBAL_SECONDARY_TRIBES]);
}

export const POWER_9_AND_RESTRICTED_FAST_MANA = new Set([
  "black lotus",
  "ancestral recall",
  "time walk",
  "timetwister",
  "mox pearl",
  "mox sapphire",
  "mox jet",
  "mox ruby",
  "mox emerald",
  "sol ring",
  "mana crypt",
  "mana vault",
  "library of alexandria",
  "bazaar of baghdad",
]);

function isChangelingCard(
  card: MasterCatalogCard | { typeLine?: string; oracleText?: string },
): boolean {
  const text = (card.oracleText ?? "").toLowerCase();
  const typeLine = (card.typeLine ?? "").toLowerCase();
  return (
    typeLine.includes("changeling") ||
    typeLine.includes("changelin") ||
    text.includes("changeling") ||
    text.includes("every creature type") ||
    text.includes("tous les types de créature")
  );
}

function isUniversalTribalCard(card: MasterCatalogCard | { oracleText?: string }): boolean {
  const text = (card.oracleText ?? "").toLowerCase();
  const choosesCreatureType =
    text.includes("choose a creature type") ||
    text.includes("chosen creature type") ||
    text.includes("choisissez un type de créature") ||
    text.includes("du type choisi");
  if (!choosesCreatureType) return false;

  const typeLine = "typeLine" in card ? card.typeLine.toLowerCase() : "";
  if (typeLine.includes("creature") || typeLine.includes("créature")) {
    return (
      text.includes("this creature is the chosen type") ||
      text.includes("cette créature est du type choisi")
    );
  }

  return !text.includes("opponents control") && !text.includes("vos adversaires contrôlent");
}

/** Creature types whose plural is not formed by adding an "s" ("Elves you control"). */
const IRREGULAR_TRIBE_PLURALS: Readonly<Record<string, string>> = {
  Dwarf: "dwarves",
  Elf: "elves",
  Werewolf: "werewolves",
  Wolf: "wolves",
};

function namesTribe(text: string, tribe: string): boolean {
  const singular = tribe.toLowerCase();
  const plural = IRREGULAR_TRIBE_PLURALS[tribe] ?? `${singular}s`;
  return new RegExp(`\\b(?:${singular}|${plural})\\b`, "i").test(text);
}

/**
 * Supported tribes a card belongs to or supports: its own creature types, plus every tribe its
 * rules text names (a Human that makes Wolves serves both the Humans and the Wolves decks).
 */
function getCardTribes(
  card: MasterCatalogCard,
  supportedCreatureTypes: ReadonlySet<string>,
): string[] {
  if (isChangelingCard(card)) {
    return ["*changeling*"];
  }

  // Reminder text, generic party clauses, and anti-tribe protection are not tribal synergy.
  const text = card.oracleText
    .toLowerCase()
    .replace(/\([^)]*\)/g, "")
    .replace(/\bcleric,\s*rogue,\s*warrior,\s*(?:and|or)\s*wizard\b/gi, "")
    .replace(/\bprotection from [a-z,\s]+/gi, "");
  const typeLine = card.typeLine.toLowerCase();
  const tribes = [...supportedCreatureTypes].filter(
    (tribe) =>
      card.subtypes.includes(tribe) || namesTribe(text, tribe) || namesTribe(typeLine, tribe),
  );

  // Wolves and Werewolves are one family: the cube's werewolf deck plays both.
  if (tribes.includes("Wolf") || tribes.includes("Werewolf")) {
    return [...new Set([...tribes, "Wolf", "Werewolf"])];
  }
  return tribes;
}

const TRIBE_FAMILY_MAP: Readonly<Record<string, string>> = {
  Werewolf: "Wolf",
};

const TRIBE_FAMILY_LABELS_FR: Readonly<Record<string, string>> = {
  Wolf: "Loups & Garous",
  Goblin: "Gobelins",
  Vampire: "Vampires",
  Elf: "Elfes",
  Angel: "Anges",
  Cleric: "Clercs",
  Dragon: "Dragons",
  Human: "Humains",
  Wizard: "Sorciers",
  Shapeshifter: "Changelins & Liant",
  Universal: "Changelins & Liant",
};

/**
 * Canonical tribal families a card serves in a tribal cube. Wolves and Werewolves collapse to one
 * family ("Wolf"), and Changelings / "choose a creature type" glue resolve to ["Universal"].
 */
function getCardTribalFamilies(
  card: MasterCatalogCard,
  supportedCreatureTypes: ReadonlySet<string>,
): string[] {
  if (isChangelingCard(card) || isUniversalTribalCard(card)) {
    return ["Universal"];
  }
  const raw = getCardTribes(card, supportedCreatureTypes);
  const families = [
    ...new Set(
      raw
        .filter((tribe) => tribe !== "*changeling*")
        .map((tribe) => TRIBE_FAMILY_MAP[tribe] ?? tribe),
    ),
  ];
  // Non-changeling Shapeshifters with another specific tribe (e.g. Salt Vampire) belong to that
  // tribe rather than universal changeling glue.
  if (families.length > 1 && families.includes("Shapeshifter")) {
    return families.filter((family) => family !== "Shapeshifter");
  }
  return families;
}

function areTribalCardsCompatible(
  target: MasterCatalogCard,
  candidate: MasterCatalogCard,
  supportedCreatureTypes: ReadonlySet<string>,
): boolean {
  const targetIsUniversal = isChangelingCard(target) || isUniversalTribalCard(target);
  const candidateIsUniversal = isChangelingCard(candidate) || isUniversalTribalCard(candidate);
  if (targetIsUniversal) {
    return candidateIsUniversal;
  }
  if (candidateIsUniversal) {
    return true;
  }

  const targetTribes = getCardTribes(target, supportedCreatureTypes);
  // If target is not a tribal card (e.g. generic removal, fetchland, signet), allow standard replacement
  if (targetTribes.length === 0) {
    return true;
  }

  const candTribes = getCardTribes(candidate, supportedCreatureTypes);
  return targetTribes.some((t) => candTribes.includes(t));
}

function generateStrategicRole(cand: MasterCatalogCard): string {
  const roles = cand.objectiveAnalysis.roles;
  if (roles.includes("premium_removal")) return "Interaction & Retrait Premium Inconditionnel";
  if (roles.includes("engine")) return "Moteur de Synergie & Récurrence Continue";
  if (roles.includes("card_advantage")) return "Générateur de Card Advantage Actif";
  if (roles.includes("bomb") || roles.includes("finisher"))
    return "Menace Déterminante de Fin de Partie";
  if (roles.includes("mana_ramp") || roles.includes("mana_fixing"))
    return "Accélération & Fixation de Mana";
  if (roles.includes("beater")) return "Pression Aggro & Présence sur Table Efficace";
  if (roles.includes("cantrip")) return "Filtrage de Bibliothèque & Fluidité";
  if (roles.includes("synergy_payoff")) return "Payoff Clé d'Archétype";
  if (roles.includes("synergy_enabler")) return "Enabler Majeur de Synergies";
  return "Polyvalence Stratégique & Impact Supérieur";
}

type AdvisorArchetype = NonNullable<AdvisorCubeMeta["archetypes"]>[number];

function cardFitsArchetype(
  card: MasterCatalogCard,
  archetype: AdvisorArchetype,
  preserveCreatureTypes: boolean,
  supportedCreatureTypes: ReadonlySet<string>,
  allowColorless: boolean,
): boolean {
  // In a chromatic tribal cube, a card's tribe qualifies it for that tribe's archetype regardless
  // of color (e.g. a White Vampire or Golgari Wolf works with the cube's rainbow fixing).
  const archetypeTypes = archetype.creatureTypes ?? [];
  if (preserveCreatureTypes && archetypeTypes.length > 0) {
    const universalTribal = isChangelingCard(card) || isUniversalTribalCard(card);
    if (
      universalTribal ||
      getCardTribes(card, supportedCreatureTypes).some((tribe) => archetypeTypes.includes(tribe))
    ) {
      return true;
    }
    if (card.types.includes("Creature")) return false;
  }

  const allowedColors = [...(archetype.primaryColors ?? []), ...(archetype.splashColors ?? [])];
  const colorMatch =
    card.colors.length === 0 || card.colors.every((color) => allowedColors.includes(color));
  if (!colorMatch) return false;

  if (!preserveCreatureTypes || !card.types.includes("Creature")) {
    return allowColorless || card.colors.length > 0;
  }

  return false;
}

function findMatchedArchetypeIds(
  card: MasterCatalogCard,
  archetypes: NonNullable<AdvisorCubeMeta["archetypes"]>,
  preserveCreatureTypes: boolean,
  supportedCreatureTypes: ReadonlySet<string>,
): string[] {
  return archetypes
    .filter((archetype) =>
      cardFitsArchetype(card, archetype, preserveCreatureTypes, supportedCreatureTypes, false),
    )
    .map((archetype) => archetype.id);
}

/**
 * The card belongs to, or supports, the creature type of an archetype it fits (a changeling or
 * a "choose a creature type" card fits every tribe).
 */
function isOnTribeForArchetypes(
  card: MasterCatalogCard,
  archetypes: readonly AdvisorArchetype[],
  matchedArchetypeIds: readonly string[],
  supportedCreatureTypes: ReadonlySet<string>,
): boolean {
  const universal = isChangelingCard(card) || isUniversalTribalCard(card);
  const tribes = getCardTribes(card, supportedCreatureTypes);
  return archetypes.some(
    (archetype) =>
      matchedArchetypeIds.includes(archetype.id) &&
      (archetype.creatureTypes ?? []).length > 0 &&
      (universal || tribes.some((tribe) => archetype.creatureTypes?.includes(tribe))),
  );
}

/** Archetypes of the cube that the replaced card currently serves (curated Tier 1 data). */
function getTargetArchetypes(
  target: MasterCatalogCard,
  cubeKey: string,
  cubeMeta?: AdvisorCubeMeta,
): readonly AdvisorArchetype[] {
  const ids = new Set(target.cubeAnalyses[cubeKey]?.archetypes ?? []);
  return (cubeMeta?.archetypes ?? []).filter((archetype) => ids.has(archetype.id));
}

/** Synergy tags of the slot being replaced, in its own cube. */
function getTargetSynergyTags(target: MasterCatalogCard, cubeKey: string): ReadonlySet<string> {
  return new Set(target.cubeAnalyses[cubeKey]?.synergyTags ?? []);
}

/**
 * Synergy tags a candidate carries in any cube where it has been analysed. A card analysed in
 * none of our cubes (e.g. a recent peer-cube import) falls back to its peer-cube oracle tags, the
 * same Scryfall vocabulary, so recent cards are not handicapped on archetype synergy.
 */
function getCandidateSynergyTags(
  card: MasterCatalogCard,
  peerOracleTagsMap?: ReadonlyMap<string, readonly string[]>,
): ReadonlySet<string> {
  const analysedTags = Object.values(card.cubeAnalyses).flatMap((analysis) => analysis.synergyTags);
  if (analysedTags.length > 0) return new Set(analysedTags);
  return new Set(peerOracleTagsMap?.get(card.name.toLowerCase()) ?? []);
}

const SYNERGY_OVERLAP_POINTS_PER_TAG = 3;
const SYNERGY_OVERLAP_MAX_POINTS = 15;
const ARCHETYPE_MATCH_POINTS_PER_ARCHETYPE = 6;
const ARCHETYPE_MATCH_MAX_POINTS = 12;
const MAYBEBOARD_ARCHETYPE_MATCH_POINTS_PER_ARCHETYPE = 4;
/** Outweighs a peer benchmark: a tribal cube needs tribe density more than generic staples. */
const MAYBEBOARD_TRIBAL_COHERENCE_POINTS = 20;
/** Pushes same-cost swaps ahead of a +1 mana swap of comparable value. */
const CMC_UP_RANKING_PENALTY = -4;

function findAffectedArchetypes(
  cand: MasterCatalogCard,
  cubeMeta?: AdvisorCubeMeta,
): readonly string[] {
  if (!cubeMeta?.archetypes) return [];
  const policy = getAdvisorCubePolicy(cubeMeta.cubeKey);
  const supportedCreatureTypes = getSupportedCreatureTypes(cubeMeta);
  return findMatchedArchetypeIds(
    cand,
    cubeMeta.archetypes,
    policy.preserveCreatureTypes,
    supportedCreatureTypes,
  )
    .map((id) => cubeMeta.archetypes?.find((archetype) => archetype.id === id)?.name ?? id)
    .slice(0, 3);
}

function generateMetaAddedValue(
  target: MasterCatalogCard,
  cand: MasterCatalogCard,
  scoreDelta: number,
  cubeMeta?: AdvisorCubeMeta,
  relInfo?: CardReleaseInfo,
  benchmarks: readonly string[] = [],
  recentReferenceYear?: number,
): MetaAddedValueAnalysis {
  const roundedDelta = Math.round(scoreDelta * 10) / 10;
  const strategicRole = generateStrategicRole(cand);
  const affected = findAffectedArchetypes(cand, cubeMeta);
  const yr = relInfo?.firstPrintYear;
  const isRecent = isRecentRelease(relInfo, recentReferenceYear);

  const releaseContext = isRecent
    ? `✨ Nouveauté (${String(yr)}) — Veille active${relInfo?.set ? ` [${relInfo.set}]` : ""}`
    : yr !== undefined
      ? `Référence confirmée (${String(yr)})`
      : "Référence du format";

  const benchmarkPresence =
    benchmarks.length > 0 ? `Vu dans ${benchmarks.slice(0, 2).join(" & ")}` : undefined;

  let summary = "";
  const archText =
    affected.length > 0 ? ` les archétypes ${affected.join(" & ")}` : " la méta du cube";

  if (cand.cmc < target.cmc) {
    summary = `Accélère le tempo de la curve (${String(cand.cmc)} vs ${String(target.cmc)} mana) tout en renforçant${archText} (+${String(roundedDelta)} pts).`;
  } else if (cand.types.includes("Creature")) {
    summary = `Offre un body plus compétitif et un impact immédiat sur le board pour dynamiser${archText} (+${String(roundedDelta)} pts).`;
  } else {
    summary = `Apporte une flexibilité tactique et une efficacité accrue en optimisant${archText} (+${String(roundedDelta)} pts).`;
  }

  return {
    summary,
    affectedArchetypes: affected,
    strategicRole,
    benchmarkPresence,
    releaseContext,
  };
}

function generateSwapReason(
  target: MasterCatalogCard,
  cand: MasterCatalogCard,
  scoreDelta: number,
  isTribalMatch: boolean,
  sharedArchetypeNames: readonly string[] = [],
): string {
  const roundedDelta = Math.round(scoreDelta * 10) / 10;
  const candRoles = cand.objectiveAnalysis.roles;
  const targetRoles = target.objectiveAnalysis.roles;
  const archetypeSuffix =
    sharedArchetypeNames.length > 0
      ? ` Reste au service de ${sharedArchetypeNames.slice(0, 2).join(" & ")}.`
      : "";

  if (cand.cmc > target.cmc) {
    return `Un mana de plus (${String(cand.cmc)} vs ${String(target.cmc)}), compensé par un gain d'impact net (+${String(roundedDelta)} pts) qui justifie le décalage de curve.${archetypeSuffix}`;
  }

  if (isTribalMatch) {
    const sharedSubtype = cand.subtypes.find((s) => target.subtypes.includes(s)) ?? "Tribal";
    return `Maintient la synergie ${sharedSubtype} tout en offrant une présence sur table et un impact considérablement supérieurs (+${String(roundedDelta)} pts).${archetypeSuffix}`;
  }

  if (cand.cmc < target.cmc) {
    return `Coût de mana plus agressif (${String(cand.cmc)} vs ${String(target.cmc)}) permettant d'accélérer le tempo et d'optimiser la curve (+${String(roundedDelta)} pts).${archetypeSuffix}`;
  }

  if (candRoles.includes("premium_removal") || targetRoles.includes("situational_removal")) {
    return `Gestion beaucoup plus polyvalente, inconditionnelle et fiable pour le même coût de mana (+${String(roundedDelta)} pts).${archetypeSuffix}`;
  }

  if (candRoles.includes("engine") || candRoles.includes("card_advantage")) {
    return `Moteur de card advantage et de récurrence moderne, remplaçant un effet ponctuel dépassé (+${String(roundedDelta)} pts).${archetypeSuffix}`;
  }

  return `Même coût de mana (${String(target.cmc)}), mais offre une polyvalence, des statistiques et un impact de jeu nettement supérieurs (+${String(roundedDelta)} pts).${archetypeSuffix}`;
}

function toCardRef(
  card: MasterCatalogCard,
  cubeKey: string,
  relInfo?: CardReleaseInfo,
  thresholds?: readonly CubeTierThreshold[],
  recentReferenceYear?: number,
): UpgradeCardRef {
  const yr = relInfo?.firstPrintYear;
  const isRecent = isRecentRelease(relInfo, recentReferenceYear);
  return {
    oracleId: card.oracleId,
    name: card.name,
    score: getCardScore(card),
    tier: getCardTier(card, cubeKey, thresholds),
    cmc: card.cmc,
    typeLine: card.typeLine,
    imageUrl: card.image?.url ?? card.imageUrl,
    frenchName: card.frenchName,
    frenchImageUrl: card.frenchImageUrl,
    colors: card.colors,
    releaseYear: yr,
    set: relInfo?.set,
    isRecent,
  };
}

interface ScoredSwap {
  readonly target: MasterCatalogCard;
  readonly candidate: MasterCatalogCard;
  readonly scoreDelta: number;
  readonly matchScore: number;
  readonly isTribalMatch: boolean;
  readonly sharedArchetypeNames: readonly string[];
  readonly synergyOverlap: number;
  readonly relInfo: CardReleaseInfo | undefined;
  readonly benchmarks: readonly string[];
  readonly rankingFactors: readonly RankingFactor[];
}

function compareSwaps(a: ScoredSwap, b: ScoredSwap): number {
  return (
    b.matchScore - a.matchScore ||
    b.scoreDelta - a.scoreDelta ||
    a.target.name.localeCompare(b.target.name) ||
    a.candidate.name.localeCompare(b.candidate.name)
  );
}

/**
 * Slot-for-slot ("poste pour poste") upgrades. Every proposal must keep the replaced slot's
 * exact colors, card types, rules function and archetype, stay within one mana of it (a curve
 * shift needs a larger power gain), and each candidate fills at most one slot of the cube.
 */
export function generateCubeUpgradeProposals(
  cubeKey: string,
  catalogCards: readonly MasterCatalogCard[],
  cubeMeta?: AdvisorCubeMeta,
  cubeCobraStatsMap?: ReadonlyMap<string, CubeCobraStats>,
  releaseMetadataMap?: ReadonlyMap<string, CardReleaseInfo>,
  benchmarkCardsMap?: ReadonlyMap<string, readonly string[]>,
  peerOracleTagsMap?: ReadonlyMap<string, readonly string[]>,
): Record<string, UpgradeProposal> {
  const proposals: Record<string, UpgradeProposal> = {};

  // 1. Identify target cards currently in the cube that are candidates for an upgrade
  const cubeCards = catalogCards.filter((c) => c.presentInCubes.includes(cubeKey));
  const thresholds = computeCubeTierThresholds(cubeCards);
  const protectedOracleIds = getProtectedOracleIds(cubeMeta);
  const eligibleTargets = cubeCards.filter((c) => isWeakTarget(c, cubeKey, protectedOracleIds));
  const supportOracleIds = getSupportOracleIds(cubeMeta);

  // 2. Identify candidate pool: cards in catalog NOT in this cube
  const candidatePool = catalogCards.filter((c) => !c.presentInCubes.includes(cubeKey));

  const candidateContext = getCandidateContext(cubeKey, cubeMeta);
  const { policy } = candidateContext;
  const supportedCreatureTypes = getSupportedCreatureTypes(cubeMeta);
  const recentReferenceYear = getRecentReferenceYear(releaseMetadataMap);

  const allowedCandidates = candidatePool.flatMap((cand) => {
    const candLower = cand.name.toLowerCase();
    const relInfo = releaseMetadataMap?.get(candLower);
    const benchmarks = benchmarkCardsMap?.get(candLower) ?? [];
    if (!isCandidateAllowedByPolicy(cand, candidateContext, relInfo, benchmarks.length > 0)) {
      return [];
    }
    if (getCardScore(cand) < MIN_INTERESTING_CARD_SCORE) return [];
    return [
      {
        cand,
        candLower,
        relInfo,
        benchmarks,
        tags: getCandidateSynergyTags(cand, peerOracleTagsMap),
      },
    ];
  });

  const swaps: ScoredSwap[] = [];

  for (const target of eligibleTargets) {
    const targetScore = getCardScore(target);
    const targetArchetypes = getTargetArchetypes(target, cubeKey, cubeMeta);
    const targetTags = getTargetSynergyTags(target, cubeKey);
    const targetTribes = policy.preserveCreatureTypes
      ? getCardTribes(target, supportedCreatureTypes)
      : [];
    const targetMinScoreDelta = isSupportCard(target, cubeKey, supportOracleIds)
      ? MIN_SCORE_DELTA_SUPPORT_TARGET
      : 0;

    for (const { cand, candLower, relInfo, benchmarks, tags } of allowedCandidates) {
      // Strict Tribal Coherence for Titou's Tribal Cube:
      // Tribal cards can ONLY be replaced by cards of the same tribe (or Changelings)
      if (
        policy.preserveCreatureTypes &&
        !areTribalCardsCompatible(target, cand, supportedCreatureTypes)
      )
        continue;

      // Exact color identity of the slot (no gold -> mono, no mono -> gold).
      if (!areColorsCompatible(target.colors, cand.colors)) continue;
      if (!preservesLandManaAccess(target, cand)) continue;

      // Mana curve: at most one mana away from the replaced slot.
      const cmcDelta = cand.cmc - target.cmc;
      if (Math.abs(cmcDelta) > MAX_CMC_SHIFT) continue;

      // Type compatibility
      if (!areTypesCompatible(target, cand)) continue;
      if (!areRulesFunctionsCompatible(target, cand)) continue;

      // The candidate must keep serving at least one archetype the slot belongs to.
      const sharedArchetypes = targetArchetypes.filter((archetype) =>
        cardFitsArchetype(
          cand,
          archetype,
          policy.preserveCreatureTypes,
          supportedCreatureTypes,
          true,
        ),
      );
      if (targetArchetypes.length > 0 && sharedArchetypes.length === 0) continue;

      const candScore = getCardScore(cand);
      const scoreDelta = candScore - targetScore;

      // A curve shift has to be worth it: the required power gain grows with the shift.
      if (scoreDelta < Math.max(getMinimumScoreDelta(cmcDelta), targetMinScoreDelta)) continue;

      // Calculate the auditable composite score.
      const rankingFactors: RankingFactor[] = [{ key: "power", points: candScore }];
      const roleAlignmentBonus = getRoleAlignmentBonus(target, cand);
      if (roleAlignmentBonus > 0) {
        rankingFactors.push({ key: "role_alignment", points: roleAlignmentBonus });
      }

      if (sharedArchetypes.length > 0) {
        rankingFactors.push({
          key: "archetype_match",
          points: Math.min(
            ARCHETYPE_MATCH_MAX_POINTS,
            sharedArchetypes.length * ARCHETYPE_MATCH_POINTS_PER_ARCHETYPE,
          ),
        });
      }

      // Better in the same archetype: shared synergy tags with the replaced slot.
      const synergyOverlap = [...targetTags].filter((tag) => tags.has(tag)).length;
      if (synergyOverlap > 0) {
        rankingFactors.push({
          key: "synergy_overlap",
          points: Math.min(
            SYNERGY_OVERLAP_MAX_POINTS,
            synergyOverlap * SYNERGY_OVERLAP_POINTS_PER_TAG,
          ),
        });
      }

      // Mana efficiency (prefer equal or lower CMC, penalize a slower curve)
      if (cmcDelta < 0) rankingFactors.push({ key: "mana_efficiency", points: 3 });
      else if (cmcDelta === 0) rankingFactors.push({ key: "mana_efficiency", points: 1 });
      else rankingFactors.push({ key: "mana_efficiency", points: CMC_UP_RANKING_PENALTY });

      // Tribal affinity bonus for Titou's Tribal
      let isTribalMatch = false;
      if (policy.preserveCreatureTypes) {
        if (targetTribes.length > 0 || isUniversalTribalCard(target)) {
          rankingFactors.push({ key: "tribal_coherence", points: 30 });
          isTribalMatch = true;
        }
      }

      // Recency only separates otherwise close candidates.
      if (isRecentRelease(relInfo, recentReferenceYear)) {
        rankingFactors.push({ key: "recent_release", points: UPGRADE_RECENCY_BONUS });
      }

      // Peer CubeCobra benchmark bonus: proven staples in popular cubes
      if (benchmarks.length > 0) {
        rankingFactors.push({ key: "peer_benchmark", points: 15 });
      }

      // CubeCobra stats bonus if available
      const stats = cubeCobraStatsMap?.get(candLower);
      if (stats?.popularity) {
        rankingFactors.push({ key: "popularity", points: Math.min(5, stats.popularity) });
      }

      swaps.push({
        target,
        candidate: cand,
        scoreDelta,
        matchScore: sumRankingFactors(rankingFactors),
        isTribalMatch,
        sharedArchetypeNames: sharedArchetypes.map((archetype) => archetype.name),
        synergyOverlap,
        relInfo,
        benchmarks,
        rankingFactors,
      });
    }
  }

  // 3. One-to-one assignment: a candidate fills a single slot, best pairings first.
  swaps.sort(compareSwaps);
  const assignedTargets = new Set<string>();
  const assignedCandidates = new Set<string>();

  for (const swap of swaps) {
    if (assignedTargets.has(swap.target.oracleId)) continue;
    if (assignedCandidates.has(swap.candidate.oracleId)) continue;
    assignedTargets.add(swap.target.oracleId);
    assignedCandidates.add(swap.candidate.oracleId);

    const { target, candidate, scoreDelta: delta, relInfo, benchmarks } = swap;
    const swapType: SwapType =
      candidate.cmc <= target.cmc && delta >= 15
        ? "strict_upgrade"
        : swap.isTribalMatch || swap.synergyOverlap > 0
          ? "archetype_booster"
          : "versatile_alternative";

    proposals[target.name] = {
      targetCard: toCardRef(
        target,
        cubeKey,
        releaseMetadataMap?.get(target.name.toLowerCase()),
        thresholds,
        recentReferenceYear,
      ),
      suggestedCard: toCardRef(candidate, cubeKey, relInfo, thresholds, recentReferenceYear),
      swapType,
      scoreDelta: Math.round(delta * 10) / 10,
      reason: generateSwapReason(
        target,
        candidate,
        delta,
        swap.isTribalMatch,
        swap.sharedArchetypeNames,
      ),
      metaAddedValue: generateMetaAddedValue(
        target,
        candidate,
        delta,
        cubeMeta,
        relInfo,
        benchmarks,
        recentReferenceYear,
      ),
      releaseYear: relInfo?.firstPrintYear,
      isRecent: isRecentRelease(relInfo, recentReferenceYear),
      benchmarkCubes: benchmarks.length > 0 ? benchmarks : undefined,
      cubeCobraStats: cubeCobraStatsMap?.get(candidate.name.toLowerCase()),
      rankingScore: Math.round(swap.matchScore * 100) / 100,
      rankingFactors: swap.rankingFactors,
    };
  }

  // Keep the cube order of the replaced slots for a stable, reviewable report.
  return Object.fromEntries(
    eligibleTargets.flatMap((target) => {
      const proposal = proposals[target.name];
      return proposal ? [[target.name, proposal] as const] : [];
    }),
  );
}

export function generateCubeMaybeboard(
  cubeKey: string,
  catalogCards: readonly MasterCatalogCard[],
  cubeMeta?: AdvisorCubeMeta,
  cubeCobraStatsMap?: ReadonlyMap<string, CubeCobraStats>,
  releaseMetadataMap?: ReadonlyMap<string, CardReleaseInfo>,
  benchmarkCardsMap?: ReadonlyMap<string, readonly string[]>,
  maxSuggestions = MAX_MAYBEBOARD_SUGGESTIONS,
  upgrades?: Readonly<Record<string, UpgradeProposal>>,
  edhrecTribalMap?: ReadonlyMap<string, EdhrecTribalInfo>,
): readonly MaybeboardSuggestion[] {
  const cubeCards = catalogCards.filter((c) => c.presentInCubes.includes(cubeKey));
  const thresholds = computeCubeTierThresholds(cubeCards);
  const candidatePool = catalogCards.filter((c) => !c.presentInCubes.includes(cubeKey));

  const candidateContext = getCandidateContext(cubeKey, cubeMeta);
  const { policy } = candidateContext;
  const archetypes = cubeMeta?.archetypes ?? [];
  const supportedCreatureTypes = getSupportedCreatureTypes(cubeMeta);
  const recentReferenceYear = getRecentReferenceYear(releaseMetadataMap);

  // Map suggested card name -> list of targets it replaces in the cube
  const replacesByCardName = new Map<string, UpgradeTargetSummary[]>();
  const effectiveUpgrades =
    upgrades ??
    generateCubeUpgradeProposals(
      cubeKey,
      catalogCards,
      cubeMeta,
      cubeCobraStatsMap,
      releaseMetadataMap,
      benchmarkCardsMap,
    );

  // Upgrades handed over by the caller are not trusted to spare the cube's key pieces.
  const protectedOracleIds = getProtectedOracleIds(cubeMeta);
  const cubeCardsById = new Map(cubeCards.map((card) => [card.oracleId, card]));
  for (const up of Object.values(effectiveUpgrades)) {
    const target = cubeCardsById.get(up.targetCard.oracleId);
    if (
      target
        ? isKeyCard(target, cubeKey, protectedOracleIds)
        : protectedOracleIds.has(up.targetCard.oracleId)
    )
      continue;
    const suggName = up.suggestedCard.name;
    const list = replacesByCardName.get(suggName) ?? [];
    list.push({
      name: up.targetCard.name,
      frenchName: up.targetCard.frenchName,
      score: up.targetCard.score,
      tier: up.targetCard.tier,
      scoreDelta: up.scoreDelta,
      reason: up.reason,
    });
    replacesByCardName.set(suggName, list);
  }

  const allCandidates: {
    cand: MasterCatalogCard;
    compositeScore: number;
    matchedArchetypes: string[];
    role: MaybeboardSuggestion["role"];
    relInfo?: CardReleaseInfo | undefined;
    benchmarks: readonly string[];
    rankingFactors: readonly RankingFactor[];
    isOnTribe: boolean;
    tribalFamilies: readonly string[];
    edhrecTribal?: EdhrecTribalInfo | undefined;
  }[] = [];

  for (const cand of candidatePool) {
    const candLower = cand.name.toLowerCase();
    const relInfo = releaseMetadataMap?.get(candLower);
    const benchmarks = benchmarkCardsMap?.get(candLower) ?? [];
    const hasBenchmark = benchmarks.length > 0;
    const edhrecTribal = policy.preserveCreatureTypes ? edhrecTribalMap?.get(candLower) : undefined;
    const hasEdhrecTribal = Boolean(
      edhrecTribal && edhrecTribal.synergy >= MIN_EDHREC_TRIBAL_SYNERGY,
    );

    if (!isCandidateAllowedByPolicy(cand, candidateContext, relInfo, hasBenchmark)) continue;

    const score = getCardScore(cand);
    const replacesList = replacesByCardName.get(cand.name);
    const isReplacement = Boolean(replacesList && replacesList.length > 0);
    const tribalFamilies = policy.preserveCreatureTypes
      ? getCardTribalFamilies(cand, supportedCreatureTypes)
      : [];

    // For Titou's Tribal Cube: any creature in Maybeboard must belong to a recognized tribe, be universal tribal or changeling
    if (policy.preserveCreatureTypes && cand.types.includes("Creature") && !isReplacement) {
      if (tribalFamilies.length === 0) continue;
    }

    const matchedArchetypes = findMatchedArchetypeIds(
      cand,
      archetypes,
      policy.preserveCreatureTypes,
      supportedCreatureTypes,
    );
    const isOnTribe =
      policy.preserveCreatureTypes &&
      (tribalFamilies.length > 0 ||
        isOnTribeForArchetypes(cand, archetypes, matchedArchetypes, supportedCreatureTypes));

    // Tribal cards backed by EDHREC synergy have lower generic CubeCobra Elo than Vintage staples,
    // so they use a dedicated tribal floor instead of being censored by the universal score bar.
    const minScore =
      isOnTribe && hasEdhrecTribal ? MIN_TRIBAL_DISCOVERY_SCORE : MIN_INTERESTING_CARD_SCORE;
    if (score < minScore && !isReplacement) continue;

    const rankingFactors: RankingFactor[] = [{ key: "power", points: score }];
    if (isReplacement) {
      rankingFactors.push({ key: "direct_replacement", points: 30 });
    }

    const primaryTribalFamilies = tribalFamilies.filter(
      (family) => !TITOU_TRIBAL_SECONDARY_TRIBES.has(family) && family !== "Universal",
    );

    if (matchedArchetypes.length > 0) {
      // Capped like slot-for-slot swaps: a color shared by many archetypes must not outrank a
      // stronger card of a color that fewer archetypes play. For tribal cards, don't let incidental
      // secondary subtypes (e.g. Human on every Werewolf/Wizard) inflate archetype points over pure
      // tribal payoffs like Wolves or Vampires.
      const effectiveMatches = isOnTribe
        ? Math.max(1, primaryTribalFamilies.length)
        : matchedArchetypes.length;
      rankingFactors.push({
        key: "archetype_match",
        points: Math.min(
          ARCHETYPE_MATCH_MAX_POINTS,
          effectiveMatches * MAYBEBOARD_ARCHETYPE_MATCH_POINTS_PER_ARCHETYPE,
        ),
      });
    }

    // In a tribal cube, a card that grows a tribe's density is worth more than a generic staple.
    if (isOnTribe) {
      rankingFactors.push({ key: "tribal_coherence", points: MAYBEBOARD_TRIBAL_COHERENCE_POINTS });
      if (edhrecTribal && hasEdhrecTribal) {
        const synergyPoints =
          Math.round(
            Math.min(30, edhrecTribal.synergy * 34 + (edhrecTribal.isTopCommander ? 6 : 0)) * 10,
          ) / 10;
        if (synergyPoints > 0) {
          rankingFactors.push({ key: "edhrec_tribal_synergy", points: synergyPoints });
        }
      }
      if (tribalFamilies.includes("Universal")) {
        rankingFactors.push({ key: "tribal_versatility", points: 10 });
      } else if (primaryTribalFamilies.length >= 2) {
        rankingFactors.push({ key: "tribal_versatility", points: 8 });
      }
    }

    const isRecent = isRecentRelease(relInfo, recentReferenceYear);

    // Recency is deliberately bounded so it cannot replace a much stronger card.
    if (isRecent) {
      rankingFactors.push({ key: "recent_release", points: MAYBEBOARD_RECENCY_BONUS });
    }

    // Benchmark bonus: "priorité aux cubes similaires populaires"
    if (benchmarks.length > 0) {
      rankingFactors.push({ key: "peer_benchmark", points: 14 });
    }

    const stats = cubeCobraStatsMap?.get(candLower);
    if (stats?.popularity) {
      rankingFactors.push({ key: "popularity", points: Math.min(10, stats.popularity * 1.5) });
    }
    if (stats?.elo) {
      rankingFactors.push({ key: "elo", points: (stats.elo - 1200) / 100 });
    }

    const compositeScore = sumRankingFactors(rankingFactors);

    const roles = cand.objectiveAnalysis.roles;
    let role: MaybeboardSuggestion["role"] = "staple";
    if (roles.includes("premium_removal")) role = "premium_interaction";
    else if (roles.includes("engine")) role = "engine";
    // Sharing an archetype's colors is not enough to be its payoff.
    else if (
      (matchedArchetypes.length > 0 || isOnTribe) &&
      (isOnTribe || roles.includes("synergy_payoff") || roles.includes("synergy_enabler"))
    ) {
      role = "archetype_payoff";
    }

    allCandidates.push({
      cand,
      compositeScore,
      matchedArchetypes,
      role,
      relInfo,
      benchmarks,
      rankingFactors,
      isOnTribe,
      tribalFamilies,
      edhrecTribal: hasEdhrecTribal ? edhrecTribal : undefined,
    });
  }

  // Real added value only: a clear gain on an identified slot, a high-synergy EDHREC tribal card,
  // or a card without a slot that ranks among this cube's best and has proven itself elsewhere.
  const discoveryMinScore = getDiscoveryMinScore(thresholds);
  const scoredCandidates = allCandidates
    .filter((item) => {
      const replaced = replacesByCardName.get(item.cand.name);
      if (replaced && replaced.length > 0) {
        return replaced.some((target) => target.scoreDelta >= MIN_ADDED_VALUE_REPLACEMENT_DELTA);
      }
      if (item.isOnTribe && item.edhrecTribal) {
        return getCardScore(item.cand) >= MIN_TRIBAL_DISCOVERY_SCORE;
      }
      const isProven =
        item.benchmarks.length > 0 || (item.isOnTribe && item.cand.presentInCubes.length > 0);
      return getCardScore(item.cand) >= discoveryMinScore && isProven;
    })
    .sort((a, b) => b.compositeScore - a.compositeScore);

  const targetCount = Math.min(Math.max(0, maxSuggestions), scoredCandidates.length);
  let selected: (typeof scoredCandidates)[0][];

  if (policy.preserveCreatureTypes) {
    // Separate tribal cards from universal staples: guarantee balanced representation across
    // every tribe family first, and keep universal staples in a bounded separate slice.
    const tribalPool = scoredCandidates.filter((item) => item.isOnTribe);
    const universalPool = scoredCandidates.filter((item) => !item.isOnTribe);
    const maxUniversal = Math.min(
      universalPool.length,
      MAX_UNIVERSAL_IN_TRIBAL_MAYBEBOARD,
      Math.max(1, Math.floor(targetCount / 4)),
    );
    const tribalTarget = Math.min(tribalPool.length, targetCount - maxUniversal);
    const universalTarget = Math.min(
      universalPool.length,
      MAX_UNIVERSAL_IN_TRIBAL_MAYBEBOARD,
      targetCount - tribalTarget,
    );

    const selectedTribal = new Map<string, (typeof scoredCandidates)[0]>();
    const byFamily = new Map<string, (typeof scoredCandidates)[0][]>();
    for (const item of tribalPool) {
      const families = item.tribalFamilies.length > 0 ? item.tribalFamilies : ["Universal"];
      for (const family of families) {
        const list = byFamily.get(family) ?? [];
        list.push(item);
        byFamily.set(family, list);
      }
    }
    const familyOrder = [...byFamily.keys()].sort((a, b) => a.localeCompare(b));
    for (let round = 0; round < MIN_PER_TRIBE_FAMILY_SLOTS; round += 1) {
      if (selectedTribal.size >= tribalTarget) break;
      for (const family of familyOrder) {
        if (selectedTribal.size >= tribalTarget) break;
        const list = byFamily.get(family) ?? [];
        const pick = list.find((item) => !selectedTribal.has(item.cand.name));
        if (pick) selectedTribal.set(pick.cand.name, pick);
      }
    }
    for (const item of tribalPool) {
      if (selectedTribal.size >= tribalTarget) break;
      if (!selectedTribal.has(item.cand.name)) selectedTribal.set(item.cand.name, item);
    }

    const selectedUniversal = universalPool.slice(0, universalTarget);
    selected = [
      ...Array.from(selectedTribal.values()).sort((a, b) => b.compositeScore - a.compositeScore),
      ...selectedUniversal.sort((a, b) => b.compositeScore - a.compositeScore),
    ];
  } else {
    const selectedCards = new Map<string, (typeof scoredCandidates)[0]>();
    const discoverySlots = Math.ceil(targetCount / 3);
    const bestNonReplacementScore = scoredCandidates.find(
      (item) => !replacesByCardName.has(item.cand.name),
    )?.compositeScore;

    // 1. Keep a stable share for recent cards that are not already direct replacements.
    for (const item of scoredCandidates) {
      if (selectedCards.size >= discoverySlots) break;
      const isRecentDiscovery =
        !replacesByCardName.has(item.cand.name) &&
        isRecentRelease(item.relInfo, recentReferenceYear);
      const isCompetitiveDiscovery =
        bestNonReplacementScore === undefined ||
        item.compositeScore >= bestNonReplacementScore - MAX_DISCOVERY_SCORE_GAP;
      if (isRecentDiscovery && isCompetitiveDiscovery) {
        selectedCards.set(item.cand.name, item);
      }
    }

    // 2. Prioritize direct replacements without exceeding the curated list size.
    for (const item of scoredCandidates) {
      if (selectedCards.size >= targetCount) break;
      if (replacesByCardName.has(item.cand.name)) {
        selectedCards.set(item.cand.name, item);
      }
    }

    // 3. Complete with highest compositeScore candidates up to targetCount.
    for (const item of scoredCandidates) {
      if (selectedCards.size >= targetCount) break;
      if (!selectedCards.has(item.cand.name)) {
        selectedCards.set(item.cand.name, item);
      }
    }

    selected = Array.from(selectedCards.values()).sort(
      (a, b) => b.compositeScore - a.compositeScore,
    );
  }

  const results: MaybeboardSuggestion[] = [];

  for (const item of selected) {
    const cand = item.cand;
    const stats = cubeCobraStatsMap?.get(cand.name.toLowerCase());
    const score = getCardScore(cand);
    const replacesCards = replacesByCardName.get(cand.name);

    let rationale = `Carte de calibre compétitif (Score ${String(score)}/55), offrant une régularité et une puissance élevées pour dynamiser le format.`;
    if (replacesCards && replacesCards.length > 0 && replacesCards[0]) {
      const topReplaced = replacesCards[0];
      rationale = `Proposée en remplacement poste pour poste de ${topReplaced.name} (+${String(topReplaced.scoreDelta)} pts). ${topReplaced.reason}`;
    } else if (item.isOnTribe) {
      const familyLabels = item.tribalFamilies
        .map((family) => TRIBE_FAMILY_LABELS_FR[family] ?? family)
        .join(" · ");
      const bridgeNote = item.tribalFamilies.includes("Universal")
        ? " — liant universel compatible avec toutes les tribus"
        : item.tribalFamilies.length >= 2
          ? " — pont multi-tribus très polyvalent"
          : "";
      const edhrecNote = item.edhrecTribal
        ? ` (synergie EDHREC +${String(Math.round(item.edhrecTribal.synergy * 100))} % en Commander)`
        : "";
      rationale = `Carte tribale ${familyLabels || "synergique"}${bridgeNote}${edhrecNote}, jouable même en splash grâce au fixing multicolore du cube.`;
    } else if (item.matchedArchetypes.length > 0) {
      const archNames = item.matchedArchetypes
        .map((id) => archetypes.find((a) => a.id === id)?.name ?? id)
        .slice(0, 2)
        .join(" et ");
      rationale = `Renforce directement les archétypes ${archNames} grâce à une excellente cohérence de tempo et d'impact.`;
    }

    const baseMeta = generateMetaAddedValue(
      cand,
      cand,
      score,
      cubeMeta,
      item.relInfo,
      item.benchmarks,
      recentReferenceYear,
    );
    const metaAddedValue: MetaAddedValueAnalysis =
      !baseMeta.benchmarkPresence && item.edhrecTribal
        ? {
            ...baseMeta,
            benchmarkPresence: `EDHREC Tribal (+${String(Math.round(item.edhrecTribal.synergy * 100))} % synergie)`,
          }
        : baseMeta;

    const yr = item.relInfo?.firstPrintYear;
    const isRecent = isRecentRelease(item.relInfo, recentReferenceYear);

    results.push({
      card: toCardRef(cand, cubeKey, item.relInfo, thresholds, recentReferenceYear),
      archetypes: item.matchedArchetypes,
      role: item.role,
      ...(policy.preserveCreatureTypes && {
        section: item.isOnTribe ? ("tribal" as const) : ("universal" as const),
      }),
      ...(item.isOnTribe && item.tribalFamilies.length > 0 && { tribes: item.tribalFamilies }),
      ...(item.edhrecTribal && { edhrecSynergy: item.edhrecTribal.synergy }),
      rationale,
      metaAddedValue,
      releaseYear: yr,
      isRecent,
      benchmarkCubes: item.benchmarks.length > 0 ? item.benchmarks : undefined,
      cubeCobraStats: stats,
      replacesCards: replacesCards && replacesCards.length > 0 ? replacesCards : undefined,
      rankingScore: Math.round(item.compositeScore * 100) / 100,
      rankingFactors: item.rankingFactors,
    });
  }

  return results;
}

export function generateCubeSuggestionsReport(
  cubeKey: string,
  catalogCards: readonly MasterCatalogCard[],
  cubeMeta?: AdvisorCubeMeta,
  cubeCobraStatsMap?: ReadonlyMap<string, CubeCobraStats>,
  releaseMetadataMap?: ReadonlyMap<string, CardReleaseInfo>,
  benchmarkCardsMap?: ReadonlyMap<string, readonly string[]>,
  runContext?: AdvisorRunContext,
  peerOracleTagsMap?: ReadonlyMap<string, readonly string[]>,
  edhrecTribalMap?: ReadonlyMap<string, EdhrecTribalInfo>,
): CubeSuggestionsReport {
  if (!cubeMeta?.activeSnapshotId) {
    throw new Error(`Missing active snapshot ID for cube suggestion report ${cubeKey}`);
  }
  if (!runContext) {
    throw new Error(`Missing source provenance for cube suggestion report ${cubeKey}`);
  }
  const policy = getAdvisorCubePolicy(cubeKey);
  const upgrades = generateCubeUpgradeProposals(
    cubeKey,
    catalogCards,
    cubeMeta,
    cubeCobraStatsMap,
    releaseMetadataMap,
    benchmarkCardsMap,
    peerOracleTagsMap,
  );
  const maybeboard = generateCubeMaybeboard(
    cubeKey,
    catalogCards,
    cubeMeta,
    cubeCobraStatsMap,
    releaseMetadataMap,
    benchmarkCardsMap,
    policy.preserveCreatureTypes ? MAX_TRIBAL_MAYBEBOARD_SUGGESTIONS : MAX_MAYBEBOARD_SUGGESTIONS,
    upgrades,
    edhrecTribalMap,
  );

  const upgradeValues = Object.values(upgrades);
  const recentUpgradesCount = upgradeValues.filter((u) => u.isRecent).length;
  const benchmarkMatchesCount = upgradeValues.filter(
    (u) => (u.benchmarkCubes?.length ?? 0) > 0,
  ).length;
  const catalogCardNames = new Set(catalogCards.map((card) => card.name.toLowerCase()));
  const benchmarkCards = benchmarkCardsMap?.size ?? 0;
  const benchmarkCardsInCatalog = benchmarkCardsMap
    ? [...benchmarkCardsMap.keys()].filter((cardName) =>
        catalogCardNames.has(cardName.toLowerCase()),
      ).length
    : 0;
  const missingBenchmarkCards = benchmarkCards - benchmarkCardsInCatalog;
  const recentReferenceYear = getRecentReferenceYear(releaseMetadataMap);
  const tribalMaybeboardCount = maybeboard.filter(
    (suggestion) => suggestion.section === "tribal",
  ).length;
  const universalMaybeboardCount = maybeboard.filter(
    (suggestion) => suggestion.section === "universal",
  ).length;

  return {
    schemaVersion: 2,
    engineVersion: "cube-upgrade-advisor@9",
    cubeKey,
    snapshotId: cubeMeta.activeSnapshotId,
    generatedAt: runContext.generatedAt,
    sourceProvenance: {
      ...runContext,
      recentWindow: {
        years: RECENT_WINDOW_YEARS,
        referenceYear: recentReferenceYear ?? null,
        earliestYear:
          recentReferenceYear === undefined
            ? null
            : recentReferenceYear - (RECENT_WINDOW_YEARS - 1),
      },
    },
    sourceCoverage: {
      catalogCards: catalogCards.length,
      availableCandidates: catalogCards.filter((card) => !card.presentInCubes.includes(cubeKey))
        .length,
      benchmarkCards,
      benchmarkCardsInCatalog,
      missingBenchmarkCards,
      benchmarkCoveragePercentage:
        benchmarkCards === 0 ? 100 : Math.round((benchmarkCardsInCatalog / benchmarkCards) * 100),
    },
    stats: {
      totalUpgrades: upgradeValues.length,
      totalMaybeboard: maybeboard.length,
      ...(policy.preserveCreatureTypes && {
        tribalMaybeboardCount,
        universalMaybeboardCount,
      }),
      recentUpgradesCount,
      benchmarkMatchesCount,
      recentMaybeboardCount: maybeboard.filter((suggestion) => suggestion.isRecent).length,
      directReplacementMaybeboardCount: maybeboard.filter(
        (suggestion) => (suggestion.replacesCards?.length ?? 0) > 0,
      ).length,
    },
    upgrades,
    maybeboard,
  };
}

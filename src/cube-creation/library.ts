import { readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";

import { CardCatalog } from "../cards/card-catalog.ts";
import type { MasterCatalogCard } from "../cards/types.ts";
import { classifyInteraction } from "../domain/coaching/interaction-classifier.ts";
import type { MtGColor } from "../domain/coaching/types.ts";
import { toCardEvaluationInput } from "../cards/evaluation-input.ts";
import { CreationError, type CubeCobraRow, type LibraryCard, type PowerLevel } from "./types.ts";

export const COLORS: readonly MtGColor[] = ["W", "U", "B", "R", "G"];
const BASIC_TYPES: Readonly<Record<string, MtGColor>> = {
  Plains: "W",
  Island: "U",
  Swamp: "B",
  Mountain: "R",
  Forest: "G",
};

/** Every known card with all the printings the guild's published cubes identify. */
export interface CardLibrary {
  cardsFor(power: PowerLevel): readonly LibraryCard[];
}

interface KnownCard {
  readonly card: MasterCatalogCard;
  readonly rows: readonly CubeCobraRow[];
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function hasExactPrinting({ details }: CubeCobraRow): boolean {
  return Boolean(
    text(details.oracle_id) &&
    text(details.name) &&
    text(details.scryfall_id) &&
    /^[a-z0-9]+$/u.test(text(details.set)) &&
    text(details.collector_number),
  );
}

function legality(row: CubeCobraRow, format: string): string {
  const legalities = row.details.legalities as Readonly<Record<string, unknown>> | undefined;
  return text(legalities?.[format]);
}

function isAllowed(row: CubeCobraRow, power: PowerLevel): boolean {
  const rarity = text(row.details.rarity);
  if (power === "pauper") return rarity === "common" || legality(row, "Pauper") === "legal";
  if (power === "peasant") return rarity === "common" || rarity === "uncommon";
  if (power === "synergy") return legality(row, "Legacy") === "legal";
  return true;
}

/** A paper printing in English first: it is the one a print shop and the scans know best. */
function printingRank({ details }: CubeCobraRow): number {
  return Number(details.digital === true) * 2 + Number(text(details.language) !== "en");
}

function uniqueColors(values: readonly string[]): readonly MtGColor[] {
  return COLORS.filter((color) => values.includes(color));
}

function landFixing(card: MasterCatalogCard): readonly MtGColor[] {
  const produced = uniqueColors(card.producesColors);
  if (produced.length > 1) return produced;
  const oracleText = card.oracleText;
  if (!/search your library/iu.test(oracleText)) return [];
  if (/basic land card/iu.test(oracleText)) return COLORS;
  const named = Object.entries(BASIC_TYPES)
    .filter(([name]) => new RegExp(`\\b${name}\\b`, "u").test(oracleText))
    .map(([, color]) => color);
  return named.length > 1 ? uniqueColors(named) : [];
}

function toLibraryCard({ card, rows }: KnownCard, power: PowerLevel): LibraryCard | null {
  const source = rows
    .filter((row) => isAllowed(row, power))
    .sort((left, right) => printingRank(left) - printingRank(right))[0];
  if (!source) return null;
  const tags = Array.isArray(source.details.oracle_tags) ? source.details.oracle_tags : [];
  return {
    oracleId: card.oracleId,
    name: card.name,
    score: card.powerScore.score,
    cmc: card.cmc,
    typeLine: card.typeLine,
    subtypes: card.subtypes,
    oracleText: card.oracleText,
    isLand: card.isLand,
    isCreature: /\bCreature\b/u.test(card.typeLine),
    isInteraction: classifyInteraction(toCardEvaluationInput(card, card.oracleId)).length > 0,
    colors: uniqueColors(card.colors.length > 0 ? card.colors : card.colorIdentity),
    fixes: card.isLand ? landFixing(card) : [],
    tags: new Set(tags.filter((tag): tag is string => typeof tag === "string")),
    source,
  };
}

export function createCardLibrary(known: readonly KnownCard[]): CardLibrary {
  const levels = new Map<PowerLevel, readonly LibraryCard[]>();
  return {
    cardsFor(power) {
      const cached = levels.get(power);
      if (cached) return cached;
      const cards = known
        .flatMap((entry) => toLibraryCard(entry, power) ?? [])
        .sort((left, right) => left.oracleId.localeCompare(right.oracleId));
      levels.set(power, cards);
      return cards;
    },
  };
}

export async function loadCardLibrary(projectRoot: string): Promise<CardLibrary> {
  const cubesDirectory = resolve(projectRoot, "data", "cubes");
  const catalog = await CardCatalog.fromFileCached(
    resolve(projectRoot, "data", "cards", "master-cards.json"),
  );
  if (!catalog.ok) throw new CreationError("La bibliothèque de cartes est illisible.", 503);
  const rows = new Map<string, CubeCobraRow[]>();
  for (const cubeKey of (await readdir(cubesDirectory)).sort()) {
    const raw = JSON.parse(
      await readFile(join(cubesDirectory, cubeKey, "cubecobra-raw.json"), "utf8"),
    ) as { readonly cards: { readonly mainboard: readonly CubeCobraRow[] } };
    for (const row of raw.cards.mainboard) {
      if (!hasExactPrinting(row)) continue;
      const oracleId = text(row.details.oracle_id);
      rows.set(oracleId, [...(rows.get(oracleId) ?? []), row]);
    }
  }
  return createCardLibrary(
    [...rows].flatMap(([oracleId, printings]) => {
      const card = catalog.value.getCardByOracleId(oracleId);
      return card && Number.isFinite(card.cmc) && card.cmc <= 25 ? [{ card, rows: printings }] : [];
    }),
  );
}

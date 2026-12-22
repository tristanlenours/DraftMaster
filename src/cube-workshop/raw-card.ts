import type { WorkshopCard } from "./workshop.ts";

/** One card of a CubeCobra export, with the fields the physical list keeps. */
export interface RawCubeRow {
  readonly cmc?: number;
  readonly tags?: readonly string[];
  readonly finish?: string;
  readonly status?: string;
  readonly notes?: string;
  readonly colors?: readonly string[];
  readonly colorCategory?: string;
  readonly type_line?: string;
  readonly details: {
    readonly cmc: number;
    readonly colors: readonly string[];
    readonly set: string;
    readonly collector_number: string;
    readonly layout: string;
    readonly language: string;
    readonly rarity: string;
    readonly artist: string;
    readonly mtgo_id?: number;
    readonly oracle_id: string;
    readonly name: string;
    readonly scryfall_id: string;
    readonly image_normal: string;
    readonly oracle_text?: string;
    readonly type?: string;
  };
}

const DOUBLE_FACED = ["transform", "modal_dfc", "double_faced_token", "reversible_card"];

export function workshopCardFromRaw({ details: d, ...row }: RawCubeRow): WorkshopCard {
  if (!d.oracle_id || !d.name) throw new Error("Missing identity");
  return {
    oracleId: d.oracle_id,
    name: d.name,
    scryfallId: d.scryfall_id,
    setCode: d.set,
    collectorNumber: d.collector_number,
    lang: d.language,
    doubleFaced: DOUBLE_FACED.includes(d.layout),
    cmc: row.cmc ?? d.cmc,
    colors: row.colors ?? d.colors,
    metadata: {
      tags: row.tags?.join(", ") ?? "",
      status: row.status ?? "Not Owned",
      Finish: row.finish ?? "Non-foil",
      Notes: row.notes ?? "",
      Rarity: d.rarity,
      Artist: d.artist,
      "MTGO ID": String(d.mtgo_id ?? ""),
      "Color Category": row.colorCategory ?? "",
    },
    imageUrl: d.image_normal,
    typeLine: row.type_line ?? d.type ?? "",
    oracleText: d.oracle_text ?? "",
  };
}

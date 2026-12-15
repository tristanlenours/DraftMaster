import { InvalidChange, type WorkshopCard } from "./workshop.ts";
import type { ScryfallPrint } from "../proxy-scans/types.ts";
import { setTimeout as delay } from "node:timers/promises";

const header =
  "name,CMC,Type,Color,Set,Collector Number,Rarity,Color Category,status,Finish,board,maybeboard,image URL,image Back URL,tags,Notes,MTGO ID,Custom,Voucher,Artist,Voucher Cards,Scryfall ID";
const columns = header.split(",");
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iu;
const quote = (v: string) => '"' + v.replaceAll('"', '""') + '"';

export function exportCsv(cards: readonly WorkshopCard[]) {
  const lines = cards.map((c) => {
    if (!c.setCode || !c.collectorNumber || !c.scryfallId)
      throw new InvalidChange("Choisissez une édition pour " + c.name + " avant d’exporter.");
    const fields: Record<string, string> = {
      status: "Not Owned",
      Finish: "Non-foil",
      ...c.metadata,
      name: c.name,
      CMC: String(c.cmc ?? ""),
      Type: c.typeLine ?? "",
      Color: c.colors?.join("") ?? "",
      Set: c.setCode,
      "Collector Number": c.collectorNumber,
      board: "mainboard",
      maybeboard: "false",
      Custom: "false",
      "Scryfall ID": c.scryfallId,
    };
    return columns.map((k) => quote(fields[k] ?? "")).join(",");
  });
  return [header, ...lines, ""].join("\r\n");
}

function readRows(csv: string) {
  const rows: string[][] = [];
  let row: string[] = [],
    value = "",
    quoted = false,
    closed = false;
  for (let i = 0; i < csv.length; i++) {
    const ch = csv.charAt(i);
    if (quoted) {
      if (ch !== '"') value += ch;
      else if (csv[i + 1] === '"') {
        value += '"';
        i++;
      } else {
        quoted = false;
        closed = true;
      }
    } else if (ch === "," || ch === "\n" || ch === "\r") {
      row.push(value);
      value = "";
      closed = false;
      if (ch !== ",") {
        if (row.some(Boolean)) rows.push(row);
        row = [];
        if (ch === "\r" && csv[i + 1] === "\n") i++;
      }
    } else if (closed || (ch === '"' && value))
      throw new InvalidChange("Guillemets CSV invalides.");
    else if (ch === '"') quoted = true;
    else value += ch;
  }
  if (quoted) throw new InvalidChange("Champ CSV non terminé.");
  return rows;
}

type Print = ScryfallPrint & { cmc?: number; colors?: string[]; rarity?: string; mtgo_id?: number };
export function fromPrint(p: Print): WorkshopCard {
  if (
    !p.oracle_id ||
    !uuid.test(p.oracle_id) ||
    !uuid.test(p.id) ||
    !p.name ||
    !p.set ||
    !p.collector_number
  )
    throw new InvalidChange("Impression Scryfall incomplète.");
  const front = p.card_faces?.[0];
  return {
    oracleId: p.oracle_id,
    name: p.name,
    scryfallId: p.id,
    setCode: p.set,
    collectorNumber: p.collector_number,
    lang: p.lang,
    cmc: p.cmc ?? 0,
    colors: p.colors ?? front?.colors ?? [],
    typeLine: p.type_line ?? front?.type_line ?? "",
    oracleText: p.oracle_text ?? front?.oracle_text ?? "",
    manaCost: p.mana_cost ?? front?.mana_cost ?? "",
    doubleFaced: !!p.card_faces?.[1]?.image_uris,
    imageUrl: p.image_uris?.normal ?? front?.image_uris?.normal ?? "",
    metadata: {
      Artist: p.artist ?? "",
      Rarity: p.rarity ?? "",
      "MTGO ID": String(p.mtgo_id ?? ""),
    },
  };
}

export async function importCsv(
  csv: string,
  known: readonly WorkshopCard[],
  fetchImpl: typeof fetch,
) {
  const rows = readRows(csv.replace(/^\uFEFF/u, "") + "\n");
  const names = rows.shift()?.map((s) => s.trim().toLowerCase()) ?? [];
  if (
    !["name", "set", "collector number"].every((k) => names.includes(k)) ||
    new Set(names).size !== names.length
  )
    throw new InvalidChange("Utilisez l’export CSV CubeCobra avec Name, Set et Collector Number.");
  const index = new Map<string, WorkshopCard>();
  function register(c: WorkshopCard) {
    if (!c.setCode || !c.collectorNumber || !c.scryfallId) return;
    index.set(c.scryfallId, c);
    const key = c.setCode.toLowerCase() + "#" + c.collectorNumber;
    if (c.lang === "en" || !index.has(key)) index.set(key, c);
  }
  known.forEach(register);
  const missing = new Map<string, { id: string } | { set: string; collector_number: string }>();
  let skipped = 0;
  const main = rows.flatMap((row, i) => {
    const get = (k: string) => row[names.indexOf(k.toLowerCase())] ?? "";
    const line = "Ligne " + String(i + 2) + " · ";
    if (row.length !== names.length) throw new InvalidChange(line + "colonnes CSV incohérentes.");
    if (
      (get("board") && get("board").toLowerCase() !== "mainboard") ||
      get("maybeboard").toLowerCase() === "true"
    ) {
      skipped++;
      return [];
    }
    const name = get("name").trim(),
      set = get("Set").toLowerCase().trim(),
      number = get("Collector Number").trim(),
      id = get("Scryfall ID").toLowerCase().trim();
    if (get("image URL") || get("image Back URL") || get("Custom").toLowerCase() === "true")
      throw new InvalidChange(line + name + " · visuel personnalisé non pris en charge.");
    if (!name || !set || !number || (id && !uuid.test(id)))
      throw new InvalidChange(line + "identité ou édition manquante.");
    const key = id || set + "#" + number;
    if (!index.has(key)) missing.set(key, id ? { id } : { set, collector_number: number });
    return [{ key, name, set, number, get, line }];
  });
  if (!main.length || main.length > 2000)
    throw new InvalidChange("La liste principale doit contenir de 1 à 2 000 cartes.");
  const identifiers = [...missing.values()];
  for (let i = 0; i < identifiers.length; i += 75) {
    if (i) await delay(125);
    const response = await fetchImpl("https://api.scryfall.com/cards/collection", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "User-Agent": "DraftMaster/1.0 (github.com/tristanlenours/DraftMaster)",
      },
      body: JSON.stringify({ identifiers: identifiers.slice(i, i + 75) }),
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok)
      throw new InvalidChange("Vérification Scryfall indisponible. Liste inchangée.");
    const result = (await response.json()) as { data: Print[] };
    for (const p of result.data) register(fromPrint(p));
  }
  const cards = main.map(({ key, name, set, number, get, line }) => {
    const c = index.get(key);
    if (
      c?.name.toLowerCase() !== name.toLowerCase() ||
      c.setCode?.toLowerCase() !== set ||
      c.collectorNumber !== number
    )
      throw new InvalidChange(
        line + name + " · édition inconnue ou incohérente (" + set + " #" + number + ").",
      );
    const metadata = { ...c.metadata };
    for (const k of [
      "Rarity",
      "Color Category",
      "status",
      "Finish",
      "tags",
      "Notes",
      "MTGO ID",
      "Artist",
      "Voucher",
      "Voucher Cards",
    ])
      if (names.includes(k.toLowerCase())) metadata[k] = get(k);
    const cmc = get("CMC").trim();
    if (cmc && (!Number.isFinite(Number(cmc)) || Number(cmc) < 0))
      throw new InvalidChange(line + "valeur de mana invalide.");
    return {
      ...c,
      metadata,
      ...(cmc ? { cmc: Number(cmc) } : {}),
      ...(get("Type") ? { typeLine: get("Type") } : {}),
      ...(/^[WUBRG]+$/u.test(get("Color")) ? { colors: Array.from(get("Color")) } : {}),
    };
  });
  return { cards, skipped };
}

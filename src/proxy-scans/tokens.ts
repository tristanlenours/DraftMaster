import type { ScryfallPrint } from "./types.ts";
import { InvalidChange } from "../cube-workshop/workshop.ts";
import { setTimeout as delay } from "node:timers/promises";
type Linked = ScryfallPrint & { all_parts?: { component: string; id: string }[] };
export async function linkedTokens(
  input: unknown,
  fetchImpl: typeof fetch,
  headers: Record<string, string>,
) {
  const ids = (input as { ids?: unknown } | null)?.ids;
  const valid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/iu;
  if (
    !Array.isArray(ids) ||
    ids.length > 1200 ||
    !ids.length ||
    ids.some((id) => typeof id !== "string" || !valid.test(id))
  )
    throw new InvalidChange("Liste de cartes invalide.");
  let requests = 0;
  async function collect(keys: string[], field: string) {
    const rows: Linked[] = [];
    for (let i = 0; i < keys.length; i += 75) {
      if (requests++) await delay(120);
      const res = await fetchImpl("https://api.scryfall.com/cards/collection", {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({
          identifiers: keys.slice(i, i + 75).map((key) => ({ [field]: key })),
        }),
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) throw Error();
      rows.push(...((await res.json()) as { data: Linked[] }).data);
    }
    return rows;
  }
  const keys = [...new Set(ids as string[])];
  const parents = await collect(keys, "oracle_id");
  const linked = [
    ...new Set(
      parents.flatMap((p) =>
        (p.all_parts ?? [])
          .filter((v) => v.component === "token" && valid.test(v.id))
          .map((v) => v.id),
      ),
    ),
  ];
  const tokens = await collect(linked, "id");
  const cards = tokens.flatMap((t) => {
    const face = t.card_faces?.[0] ?? t;
    const imageUrl = face.image_uris?.png ?? face.image_uris?.large;
    return imageUrl
      ? [
          {
            oracleId: t.oracle_id ?? t.id,
            scryfallId: t.id,
            name: t.name,
            imageUrl,
            typeLine: face.type_line,
            oracleText: face.oracle_text,
            isToken: true,
          },
        ]
      : [];
  });
  return { ok: true, missing: keys.length - parents.length + linked.length - cards.length, cards };
}

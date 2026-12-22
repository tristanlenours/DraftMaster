import type { CardEvaluationInput } from "../domain/coaching/types.ts";

export interface LandEntry {
  rule: "landEntry";
  mode: "tapped" | "fast" | "manland" | "types" | "life" | "conditional";
  condition: string;
}

// Only recognize entry clauses of the land itself, never a fetched permanent.
export function landEntry(
  land: Pick<CardEvaluationInput, "oracleText" | "name">,
): LandEntry | undefined {
  const text = land.oracleText ?? "";
  const fact = (mode: LandEntry["mode"], condition: string): LandEntry => ({
    rule: "landEntry",
    mode,
    condition: land.name + " " + condition,
  });
  if (/^(?:This land|CARDNAME) enters tapped(?:\.| with two charge counters on it\.)/im.test(text))
    return fact(
      "tapped",
      "arrive engagé. Sans effet de dégagement, il ne fournit pas de mana le tour où tu le poses." +
        (land.name === "Vivid Crag"
          ? " Une fois dégagé, il fournit du rouge ou, en retirant un de ses deux marqueurs, un mana de la couleur de ton choix."
          : ""),
    );
  if (/If you control two or more other lands, this land enters tapped/i.test(text))
    return fact("manland", "arrive engagé si tu contrôles déjà au moins deux autres terrains.");
  if (/enters tapped unless you control two or fewer other lands/i.test(text))
    return fact(
      "fast",
      "arrive engagé sauf si tu contrôles au plus deux autres terrains. Compte les terrains, pas les tours.",
    );
  const life = /you may pay ([23]) life\. If you don't, it enters tapped/i.exec(text)?.[1];
  if (life) return fact("life", "arrive engagé sauf si tu paies " + life + " PV à son arrivée.");
  const types = /enters tapped unless you control (?:an? )?([^.]+)\./i.exec(text)?.[1];
  const names: Record<string, string> = {
    Plains: "une plaine",
    Island: "une île",
    Mountain: "une montagne",
    Swamp: "un marais",
    Forest: "une forêt",
    "basic land": "un terrain de base",
  };
  if (types) {
    const required = types.split(/ or an? /).map((t) => names[t]);
    if (required.every(Boolean))
      return fact(
        "types",
        "arrive engagé sauf si tu contrôles déjà " + required.join(" ou ") + ".",
      );
  }
  if (/enters tapped unless/i.test(text))
    return fact("conditional", "arrive engagé sauf si la condition imprimée est satisfaite.");
  return undefined;
}

export function landEntryConflict(text: string, fact: LandEntry): boolean {
  return text.split(/[.!?\n]/).some((s) => {
    if (/(?:arrive|entre) toujours dégagé/i.test(s)) return true;
    if (fact.mode === "fast" && /donc (?:il|elle) est dégagée? dans la fenêtre/i.test(s))
      return true;
    if (
      (fact.mode === "fast" || fact.mode === "manland") &&
      /(?:arrive|entre) (?:engagé|dégagé) (?:dès |au |dans les ).*(?:T\d|tour)/i.test(s) &&
      !/\bsi |autres terrains/i.test(s)
    )
      return true;
    if (fact.mode !== "tapped") return false;
    if (
      /(?:ne |n’|n').{0,32}(?:pas|jamais)|sans (?:le )?dégager|une fois dégagé|après (?:son )?dégagement/i.test(
        s,
      )
    )
      return false;
    return /(?:arriv(?:e|era|ant)|entre) (?:en jeu )?dégagé|(?:produit|donne|fournit|ajoute) (?:immédiatement|.{0,42}(?:immédiatement|dès son arrivée|le tour où))|(?:mana|source) (?:disponible |utilisable )?immédiatement|sans (?:retarder|ralentir) (?:ta |votre |la )?courbe/i.test(
      s,
    );
  });
}

export function basicFetchTiming(name: string): string | undefined {
  if (!["Fabled Passage", "Terramorphic Expanse", "Evolving Wilds"].includes(name)) return;
  return (
    name +
    " arrive dégagé. Sacrifie-le pour chercher un terrain de base. Ce terrain de base arrive engagé." +
    (name === "Fabled Passage"
      ? " Si tu contrôles alors au moins quatre terrains, dégage cette base."
      : " Prévois de le chercher avant le tour où tu auras besoin de son mana.") +
    " La base remplace le terrain sacrifié."
  );
}

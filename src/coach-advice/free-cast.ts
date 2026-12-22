import type { CardEvaluationInput as Card } from "../domain/coaching/types.ts";

export interface FreeX {
  rule: "freeX";
  spell: string;
  candidate: boolean;
  x: 0;
  symbols: number;
  manaValue?: number;
  condition: string;
}

// CR 107.3b. A conditional restriction, never proof that a spell is a legal target.
export function freeCastLimits(pick: Card, pool: readonly Card[]): FreeX[] {
  const grantsFreeCast = /without paying (?:its|their|that spell's) mana cost/i.test(
    pick.oracleText ?? "",
  );
  const spells = grantsFreeCast ? [pick, ...pool] : [pick];
  return spells.flatMap((spell) => {
    const symbols = spell.manaCost?.split(" // ")[0]?.match(/\{X\}|oX/g)?.length ?? 0;
    if (
      !symbols ||
      /\b(?:where X is|X is (?:equal to|the number|your|twice)|X can't be 0)\b/i.test(
        spell.oracleText ?? "",
      )
    )
      return [];
    const value = spell.cmc;
    const known = value !== undefined && Number.isFinite(value) && value >= 0;
    const result: Record<string, string> = {
      "Bonfire of the Damned":
        "Le sort n’inflige alors aucune blessure. Le miracle est un autre coût, {X}{R}, où tu peux choisir et payer X.",
      "Martial Coup": "Le sort ne crée alors aucun jeton et ne détruit aucune créature.",
      "Primal Might": "Le bonus est nul, mais le combat facultatif reste possible.",
    };
    return [
      {
        rule: "freeX",
        spell: spell.name,
        candidate: spell === pick,
        x: 0,
        symbols,
        ...(known ? { manaValue: value } : {}),
        condition:
          "Si tu lances " +
          spell.name +
          " sans payer son coût de mana, X = 0. " +
          (known && value < 5 && pool.some((c) => c.name === "Up the Beanstalk")
            ? "Sa valeur de mana est alors de " +
              String(value) +
              ", sans pioche pour Up the Beanstalk. "
            : "") +
          (result[spell.name] ?? "Les effets indépendants de X restent possibles."),
      },
    ];
  });
}

export function correctFreeCast(text: string, facts: readonly FreeX[]): string | undefined {
  const checked = text.replace(/[^.!?\n]+[.!?]?/g, (s) => {
    if (/réduction|réduit le coût/i.test(s) && !/sans payer/i.test(s)) return s;
    if (
      !/gratuit|sans (?:en )?payer (?:son |leur |le |de )?(?:coût|mana)|sans (?:dépenser|payer) (?:de |du )?mana/i.test(
        s,
      )
    )
      return s;
    if (
      /\bX\s*(?:=|vaut|est (?:égal à |de )?|reste|sera |à)\s*(?:0|zéro)\b|(?:aucun dégât|aucune blessure|évite de lancer|ne lance pas)/i.test(
        s,
      ) &&
      !/\bX\s*=\s*[1-9]|inflige [1-9]|crée [1-9]/i.test(s)
    )
      return s;
    const implicit =
      /(?:lanc[ée]e?s?|jou[ée]e?s?|lance-le|lance-la|le lancer|la lancer|le jouer|la jouer) (?:gratuit|sans )|\bX\s*[=≥]|\bce sort\b/i.test(
        s,
      );
    const affected = facts.filter(
      (f) =>
        (f.candidate && implicit) ||
        s.toLowerCase().includes(f.spell.toLowerCase()) ||
        (f.spell === "Bonfire of the Damned" && /\bBonfire\b/i.test(s)),
    );
    if (!affected.length) return s;
    return (s.startsWith(" ") ? " " : "") + affected.map((f) => f.condition).join(" ");
  });
  return checked === text ? undefined : checked;
}

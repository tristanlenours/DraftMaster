import type { CardEvaluationInput as Card } from "../domain/coaching/types.ts";
import { basicFetchTiming, landEntry } from "./land-entry.ts";
import { getDraftManaSources } from "./draft-facts.ts";

export function forcedPickReason(card: Card, pool: readonly Card[]): string {
  const intro = "Choix imposé. ";
  if (card.isLand) {
    const basic = basicFetchTiming(card.name);
    if (basic) return intro + basic;
    const source = getDraftManaSources([...pool, card]).sources.find((s) => s.land === card);
    const target = source?.targets[0];
    const timing = landEntry(card)?.condition;
    if (source?.fetched.length)
      return (
        intro +
        (target
          ? "Tu peux chercher " +
            target.name +
            " avec " +
            card.name +
            ". " +
            (landEntry(target)?.condition ?? "Vérifie que cette cible reste dans ton deck.")
          : "Vérifie que ton deck contient un terrain du type indiqué avant de jouer " +
            card.name +
            ".")
      );
    const mana =
      source && !source.restricted && source.available.length
        ? "Ce terrain peut donner accès à " +
          source.available.map((c) => "{" + c + "}").join(" ou ") +
          ". "
        : "";
    return (
      intro +
      mana +
      (timing ??
        "Garde ce terrain si ses capacités ou ses couleurs justifient de remplacer un terrain de base.")
    );
  }
  const mana = card.manaCost?.replace(/o\(([^)]+)\)|o([0-9]+|[WUBRGX])/g, "{$1$2}");
  const cost = mana ? card.name + " coûte " + mana + ". " : "";
  if (card.name === "Trelasarra, Moon Dancer")
    return (
      intro +
      cost +
      "Garde-la si tu peux produire vert et blanc tôt et gagner régulièrement des points de vie. Chaque gain de vie lui donne un marqueur +1/+1 et te permet de faire regard 1."
    );
  if (card.name === "Dimir Doppelganger")
    return (
      intro +
      cost +
      "Prévois encore {1}{U}{B} pour exiler une carte de créature d’un cimetière et la copier. Laisse-la en réserve si le bleu ou le noir est trop incertain."
    );
  if (card.manaCost?.includes("X"))
    return (
      intro +
      cost +
      "Évalue le mana nécessaire pour obtenir un effet utile en choisissant X. Si tu le lances sans payer son coût de mana, X vaut normalement zéro."
    );
  const value = card.cmc;
  if (value === undefined || !Number.isInteger(value) || value < 1)
    return (
      intro +
      cost +
      "Évalue sa place dans le deck en fonction de son rôle et de tes sources de mana."
    );
  const peers = pool.filter(
    (c) => !c.isLand && c.cmc === value && !c.manaCost?.includes("X"),
  ).length;
  const count =
    peers === 0
      ? "aucun autre sort"
      : peers === 1
        ? "1 autre sort"
        : String(peers) + " autres sorts";
  const curve =
    (peers === 0 ? "Avant ce choix, tu n’as " : "Avant ce choix, tu as ") +
    count +
    " à " +
    String(value) +
    (value === 1 ? " mana" : " manas") +
    " dans ton pool. ";
  const double = mana?.match(/(\{[WUBRG]\})\1/);
  const advice = double?.[1]
    ? "Pour la jouer dans la courbe, vérifie que tu peux produire deux fois " +
      double[1] +
      " le même tour."
    : peers >= 4
      ? "Compare-la aux autres cartes de ce coût avant de lui réserver une place."
      : "Garde-la si elle complète ta courbe sans fragiliser ta base de mana.";
  return intro + cost + curve + advice;
}

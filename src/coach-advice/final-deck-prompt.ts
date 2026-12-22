import type { CardEvaluationInput } from "../domain/coaching/types.ts";

export interface FinalDeckCoachPromptInput {
  readonly cubeKey: string;
  readonly snapshotId: string;
  readonly pool: readonly CardEvaluationInput[];
}

/** Short ids keep the answer small: a full list of instance ids gets cut off. */
export function shortCardIds(pool: readonly CardEvaluationInput[]): ReadonlyMap<string, string> {
  const ids = [...new Set(pool.map((card) => card.id))];
  return new Map(ids.map((id, index) => [id, `c${String(index + 1)}`]));
}

export function buildFinalDeckCoachPrompt(input: FinalDeckCoachPromptInput): {
  readonly system: string;
  readonly user: string;
} {
  const system = `Mission final-deck-coach@2.
Tu es le Coach de construction finale de DraftMaster. Construis la liste la plus jouable possible a partir du seul pool fourni.

Methode :
1. Choisis deux couleurs principales, trois au plus, selon la puissance, les synergies et la courbe.
2. Retiens 22 a 24 cartes du pool qui ne sont pas des terrains, jouables dans ces couleurs. Laisse toutes les autres en reserve : ne recopie jamais le pool entier.
3. Complete avec 16 a 18 terrains au total : terrains du pool utiles, puis terrains basiques. Le deck contient exactement 40 cartes, donc terrains basiques = 40 - nombre d'identifiants retenus.

Contraintes absolues :
- Rends uniquement un objet JSON valide, sans Markdown ni commentaire autour, dans l'ordre du schema.
- N'invente aucun identifiant et n'en repete aucun.
- Une carte citee dans includedReasons est dans le deck ; une carte citee dans excludedReasons n'y est pas.
- Explique avec des cartes concretes deux inclusions et deux exclusions structurantes, une phrase chacune.
- Les cinq axes et la legalite seront recalcules localement : ne fournis aucun score opaque.

Schema JSON exact :
{
  "strategy": "plan de jeu concret",
  "primaryColors": ["W", "U"],
  "splashColors": [],
  "maindeckCardInstanceIds": ["c1"],
  "basicLands": { "Plains": 0, "Island": 0, "Swamp": 0, "Mountain": 0, "Forest": 0 },
  "includedReasons": [{ "cardInstanceIds": ["c1"], "reason": "cause et effet" }],
  "excludedReasons": [{ "cardInstanceIds": ["c2"], "reason": "cause et effet" }],
  "manaRationale": "sources, fixeurs et contraintes de couleurs, sans nombre total de terrains",
  "landCountRationale": "raison du nombre total de terrains"
}`;

  const shortIds = shortCardIds(input.pool);
  const payload = {
    promptVersion: "final-deck-coach@2",
    cubeKey: input.cubeKey,
    snapshotId: input.snapshotId,
    pool: input.pool.map((card) => ({
      cardInstanceId: shortIds.get(card.id) ?? card.id,
      name: card.name,
      manaCost: card.manaCost ?? "",
      cmc: card.cmc ?? 0,
      typeLine: card.typeLine ?? "",
      oracleText: card.oracleText ?? "",
      colors: card.colors,
      producesColors: card.producesColors ?? [],
      staticScore: card.staticScore,
      roles: card.roles ?? [],
      isLand: card.isLand ?? false,
    })),
  };

  return { system, user: JSON.stringify(payload) };
}

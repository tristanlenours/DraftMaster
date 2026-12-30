# Contrat du moteur de draft local

Une ligne JSON par demande sur l’entrée standard, une ligne JSON par réponse sur la sortie standard, en UTF-8. Les erreurs de diagnostic vont sur la sortie d’erreur.

Le mode `--pinned` attend d’abord une ligne contenant le paquet signé de la session. Cette ligne est vérifiée avant toute notation. Sans ce mode, le processus sélectionne la version locale au démarrage.

## Demande

```json
{
  "v": 1,
  "id": "42",
  "calibration": "arena-powered@1",
  "guide": "arena_powered",
  "items": [
    {
      "pack": 1,
      "pick": 5,
      "offered": [
        {
          "id": 75276,
          "name": "Brazen Borrower",
          "note": 6.8,
          "cmc": 3,
          "manaCost": "{1}{U}{U}",
          "colors": ["U"],
          "land": false,
          "produces": []
        }
      ],
      "pool": []
    }
  ]
}
```

- `note` : note brute de Lumen, de 0 à 10.
- `manaCost` : un symbole par accolade, hybrides et phyrexians compris (`{R/G}`, `{U/P}`).
- `produces` : couleurs de mana d’un terrain. Liste vide pour les autres cartes.
- `calibration` : `community-cubes@1` (réglages du site) ou `arena-powered@1`.
- `guide` : facultatif. Seules les fiches connues sont acceptées, jamais un chemin de fichier.
- `pack` et `pick` : numérotés à partir de 1. `null` hors draft, pour trier un pool déjà complet.
- `items` : plusieurs situations par demande, pour la construction du deck. `offered` peut être vide pour lire seulement l’état du pool.

## Réponse

```json
{
  "v": 1,
  "id": "42",
  "engine": "pack-evaluation@1",
  "calibration": "arena-powered@1",
  "items": [
    {
      "deck": { "colors": ["U", "G"], "playable": [75276] },
      "ranked": [
        {
          "id": 75276,
          "raw": 6.8,
          "score": 7.1,
          "missing": [],
          "why": "Carte clé du plan Réanimation",
          "reasons": [{ "code": "plan", "value": 0.3, "role": "key", "label": "Carte clé du plan Réanimation" }]
        }
      ]
    }
  ]
}
```

- `score` et `value` sont sur l’échelle de Lumen. `raw` plus la somme des `value` égale `score`, à 0,03 près.
- Codes : `color`, `fixing`, `curve`, `plan` (avec `role` : `key` ou `support`) et `other` (borne d’échelle ou autre réglage). MTGCoachDraft fournit les libellés, les explications et les éventuelles interactions pédagogiques dans `detail`.
- `missing` : couleurs que la carte demande et que le deck n’a pas.
- Ordre stable : note pour le deck, puis note brute, puis position dans le booster.

## Erreur

```json
{ "v": 1, "id": "42", "error": { "code": "INVALID_REQUEST", "message": "note hors de 0 à 10" } }
```

Codes : `INVALID_REQUEST`, `UNKNOWN_CALIBRATION`, `UNKNOWN_GUIDE`, `UNSUPPORTED_VERSION`, et `FAILED` pour une erreur imprévue. `id` vaut `null` quand la ligne est illisible. Une demande refusée n’arrête pas le moteur. La fin de l’entrée standard l’arrête.

## Compléments de la revue 142

La réponse réussie du processus inclut `revision` et `data` (empreinte SHA-256 des entrées et du guide), en plus de `engine` et `calibration`. Chaque situation peut porter le plan retenu `plan` (identité, nom, clés et soutiens possédés), chaque carte porte `why` et chaque raison son `label`. La puissance brute inclut les relevés statiques du format, même hors cube. Elle reste identique au score sans pool pour Arena. Aucun client ne reconstitue un plan ou la justification d'un score.

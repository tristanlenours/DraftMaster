# Contrat du moteur de draft local

Une ligne JSON par demande sur l’entrée standard, une ligne JSON par réponse sur la sortie standard, en UTF-8. Les erreurs de diagnostic vont sur la sortie d’erreur.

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
          "typeLine": "Creature",
          "text": "Flash",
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
          "reasons": [{ "code": "plan", "value": 0.3, "role": "key" }]
        }
      ]
    }
  ]
}
```

- `score` et `value` sont sur l’échelle de Lumen. `raw` plus la somme des `value` égale `score`, à 0,03 près.
- Codes : `color`, `fixing`, `curve`, `plan`, `limit` (borne d’échelle). Lumen écrit les phrases françaises.
- Ordre stable : note pour le deck, puis note brute, puis position dans le booster.

## Erreur

```json
{ "v": 1, "id": "42", "error": { "code": "INVALID_REQUEST", "message": "note hors de 0 à 10" } }
```

Codes : `INVALID_REQUEST`, `UNKNOWN_CALIBRATION`, `UNKNOWN_GUIDE`, `UNSUPPORTED_VERSION`. Une demande refusée n’arrête pas le moteur. La fin de l’entrée standard l’arrête.

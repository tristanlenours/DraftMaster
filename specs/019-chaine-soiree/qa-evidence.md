# Preuves

## Automatisées

- `tests/integration/draft-evening-http.test.ts` : par le vrai serveur, liste physique de 400 cartes, draft à deux de 45 choix, liste modifiée en cours de draft, decks, tournoi.
- `tests/browser/draft-evening.spec.ts` : même parcours à l’écran, jusqu’à l’impression des decks en éditions exactes.
- `tests/unit/cube-workshop/playable-cube.test.ts`, `tests/unit/tournaments/from-draft.test.ts`, `tests/unit/web/tournament-print.test.ts`, `tests/unit/web/proxy-editions.test.ts` : replis, création unique, exemplaires, cadres acceptés ou refusés.
- `tests/unit/web/proxy-retext-core.test.ts` : cartes à deux moitiés.

## Avec les scans réels de Scryfall, 22 décembre 2026

Liste Titou Tribal, 545 exemplaires envoyés depuis Cartes : 289 en français dans leur édition exacte, 256 conservés en scan (dont 200 cadres antérieurs à 2015 et 16 planeswalkers). Planches de contrôle relues à l’écran. Ce contrôle a révélé des restes de texte anglais sur les cartes sans bordure et la perte de la moitié Aventure, deux défauts corrigés ensuite.

## Non vérifié

Impression sur papier. Création de tournoi sur la base Supabase réelle : les tests utilisent un stockage en mémoire.

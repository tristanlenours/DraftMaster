---
name: draftmaster-site
description: "DraftMaster · Vérifier la vitrine des cubes, la lisibilité et la navigation des fiches sur mobile et ordinateur."
---

# Présentation du site

Explorer un cube et comprendre son rythme jusque sur mobile.

1. Tracer la présentation depuis `data/cubes` et `src/cubes` jusqu’à `src/web` et `scripts/serve-web.mjs`. Conserver le filtrage des cubes Arena et les contrats de lecture de `factory/cube-draft.mjs`.
2. Exercer `npm run test:mobile` et les parcours pertinents de `tests/browser/` dont `cube-card-navigation.spec.ts`. Vérifier clavier, retour, illustration et conservation du contexte, y compris avec une image indisponible.
3. Distinguer tests automatisés, captures et observations de tâches réalisées. Relever les abandons ou gestes inutiles. Ne pas introduire de décision de draft dans la vitrine.

## Décision

Les contrats HTTP et de navigation ne valent pas une visite visuelle. Conserver le périmètre, la version, le résultat avant/après et la prochaine expérience. Lancer le tableau depuis MTGClient en pointant `DRAFTMASTER` sur cette copie.

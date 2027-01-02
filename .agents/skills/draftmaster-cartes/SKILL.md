---
name: draftmaster-cartes
description: "DraftMaster · Contrôler et enrichir les études par carte et par cube, les synergies et les fiches périmées."
---

# Analyse des cartes

Donner à chaque carte un rôle contextualisé et des partenaires encore présents.

1. Lire `docs/cubes/base-de-connaissance.md`. Lancer `npm run cards:knowledge -- --stale`, puis `npm run cards:knowledge -- --next <cube>`. Distinguer la fiche générale de l’étude par cube et du verdict de maybeboard.
2. Comparer les identités Oracle, faces et partenaires au snapshot actif. Vérifier la courbe, une situation favorable, un mauvais usage et un coût d’opportunité. Corriger la source dans `data/cards/items/`. Garder la puissance inchangée sauf demande explicite.
3. Rebâtir avec `npm run cards:build`, comparer le rapport et exécuter `npm run cards:facts:verify`. Contrôler la restitution sur le site et dans un export de Veillée. Ne versionner aucun contenu de carte côté client.

## Décision

La complétude et les partenaires présents ne garantissent pas la justesse pédagogique. Conserver le périmètre, la version, le résultat avant/après et la prochaine expérience. Lancer le tableau depuis MTGClient en pointant `DRAFTMASTER` sur cette copie.

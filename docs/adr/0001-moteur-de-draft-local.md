# ADR 0001 : Lumen utilise le moteur de draft du site dans un processus local

Date : 28 décembre 2026. Statut : remplacé par l’ADR 0003. Le moteur vit dans Veillée.

## Contexte

Le site (TypeScript) et Lumen (Python) calculaient chacun une note pour le deck. Les deux formules avaient divergé et chaque correction devait être faite deux fois.

## Décision

`evaluatePack` est le seul calcul. Ses réglages sont des calibrations nommées et versionnées : `community-cubes@1` pour le site, `arena-powered@1` pour Lumen. Lumen lance `src/cli/draft-engine.ts` une fois et lui parle par lignes JSON sur l’entrée et la sortie standard.

## Autres voies écartées

- **Appeler le site par HTTP** : il peut mettre 25 secondes à démarrer et demande un port.
- **Garder un portage Python** : deux moteurs à maintenir, le problème de départ.
- **Une seule calibration** : les réglages de Lumen n’améliorent pas les cubes du site (`specs/027-moteur-draft-commun/research.md`).

## Conséquences

- Lumen a besoin de Node pour la note du deck. Sans lui, il montre la note brute et le dit. Il n’a pas de calcul de secours.
- Une calibration contient des nombres et des modes. Une règle propre à un cube n’y a pas sa place.
- Changer un réglage crée une nouvelle version de la calibration.

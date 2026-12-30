# Plan

**Spec** : [spec.md](spec.md) | **Mesures** : [research.md](research.md) | **Contrat** : [contracts/draft-engine.md](contracts/draft-engine.md)

## Principe

Le domaine calcule, Lumen observe et affiche. Entre les deux, un adaptateur mince traduit.

```
Arena → companion/ (journaux, cartes, notes brutes, écran)
           │  JSON, entrée et sortie standard
           ▼
        src/cli/draft-engine.ts        lit et écrit les lignes
           ▼
        src/mtgcoachdraft/arena.ts      convertit échelle, cartes, fiche et raisons
           ▼
        src/domain/coaching            evaluatePack + calibration   ◄── site, bots, solo, multijoueur
```

## Ce qui change

| Fichier                                                                                           | Changement                                                                      |
| ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `src/domain/coaching/pack-calibration.ts` (nouveau)                                               | Type `PackCalibration`, `community-cubes@1` et `arena-powered@1`                |
| `src/domain/coaching/dynamic-score.ts`                                                            | Lit la calibration au lieu de constantes. Ajoute l’affinité de couleurs graduée |
| `src/domain/coaching/graded-colors.ts` (nouveau)                                                  | Couleurs graduées, terrains, couleurs manquantes et cartes jouables             |
| `src/domain/coaching/types.ts`                                                                    | `PackEvaluationContext.calibration`, facultatif                                 |
| `src/mtgcoachdraft/arena.ts` (nouveau)                                                             | Adaptateur pur : demande vers réponse, sans entrée ni sortie                    |
| `src/cli/draft-engine.ts` (nouveau)                                                               | Boucle de lecture, chargement de la fiche                                       |
| `companion/moteur.py` (nouveau)                                                                   | Lance le moteur, envoie, attend, relance, passe en note brute                   |
| `companion/serveur.py`                                                                            | `node()` réutilisé tel quel                                                     |
| `companion/commentaire.py`, `construction.py`, `overlay.py`, `nuage.py`, `parcours.py`, `banc.py` | Appellent `moteur.py`                                                           |
| `companion/coach.py`                                                                              | Ne garde que les faits des cartes et `lookup`                                   |
| `companion/archetypes.py`                                                                         | Garde les textes de la fiche, perd `compass`                                    |

## Choix techniques

- **Calibration, pas second algorithme.** Elle contient l’engagement, le mode de couleurs, le plancher de valeur, les décotes, le poids de la courbe et le plafond du plan. Le chemin de calcul reste unique.
- **Processus gardé ouvert** pendant que Lumen tourne, lancé en avance hors de la boucle de suivi. Si un draft est déjà ouvert, afficher la note brute immédiatement et rafraîchir le même booster après la première réponse. Aucun paquet ajouté : Node exécute déjà le TypeScript du dépôt.
- **Attente maximale de 500 ms à chaud, écriture comprise.** Au-delà, note brute pour ce choix, puis relance au suivant. Une réponse dont l’`id` ne correspond plus est jetée.
- **Extensions classiques.** Lumen ajoute l’effet 17Lands à la note brute avant l’envoi et affiche cette même puissance non contextualisée même en panne. Leur calibration est `arena-powered@1`, la plus proche du comportement actuel, sans preuve de qualité mesurée.
- **Envoi des drafts au site.** Si le moteur manque, les drafts attendent au lieu de partir sans leurs couleurs. Les parties partent quand même.
- **Banc d’essai dans la CI.** La fixture v2 conserve les cartes et l’ordre des 1 076 boosters. La CI lit les pools et les notes contextuelles dans le relevé existant, sans les réexporter.

## Contrôle de la constitution

- I : spec, plan et tâches avant le code. Issue #141.
- II : le test du banc et celui de non-régression sont écrits en premier.
- III : version et calibration dans chaque réponse, calcul déterministe, anciens résultats intacts.
- IV : branche dédiée, PR, relecture humaine de SC-003.
- V : pas de réseau, aspect inchangé.

## Risques

| Risque                                                                             | Réponse                                                                                                |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Certaines raisons disparaissent (« Début de partie, 3 sur 6 », « Synergie avec… ») | Elles pesaient moins de 0,01 point sur 55 selon l’audit du 27 décembre. Les compteurs restent affichés |
| Une calibration devient un moteur caché                                            | Uniquement des nombres et un mode de couleurs, sans fonction propre à un cube                          |
| Node absent chez un ami                                                            | Note brute annoncée, puis installateur dans une spec à part                                            |
| Le site change sans qu’on le voie                                                  | Comparaison avant et après sur tous les cubes, pas seulement la graine 42                              |

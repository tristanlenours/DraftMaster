# Audit du conseil de draft de Lumen, 27 décembre 2026

## Question

Les conseils donnés pendant le draft Powered Cube du 26 décembre (bleu-vert, 3 victoires et 3 défaites) étaient-ils pertinents ?

## Réponse

Partiellement. Les bonnes cartes évidentes étaient bien repérées, mais le contexte du deck était mal pesé. Sur 1 076 choix comparables, tenir compte du pool rendait le conseil légèrement moins bon que la note brute seule.

## Méthode

1. Rejeu des 45 choix avec le moteur du jour (`coach.py`, modifié pour la dernière fois 49 minutes avant le draft).
2. Comparaison avec un repère indépendant : 30 drafts Powered Cube entièrement notés par Draftsmith, dans `data/untapped_history/drafts_backup.json`. Mesure : Lumen place-t-il en tête la carte que Draftsmith note le mieux pour ce deck ?
3. Recherche des facteurs qui portent un signal, réglés sur les deux tiers les plus anciens des drafts et vérifiés sur le dernier tiers (356 choix).

Draftsmith est un repère, pas la vérité.

## Défauts constatés

| Défaut                             | Mesure                                                                                                                 | Exemple du 26 décembre                                                    |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Bonus de contexte trop forts       | 5,9 points d’écart moyen entre la carte la plus aidée et la plus pénalisée d’un booster, pour des notes de 3 à 7       | Choix 2.5 : Cankerbloom, note brute 3,6, montait à 6,7 et passait premier |
| Cartes récentes estimées au texte  | 145 des 540 cartes sans mesure. Le premier conseil reposait sur une estimation 12 fois sur 36                          | Choix 1.8 : Thassa’s Oracle, estimée à 3,8, première à 5,6                |
| Pénalité hors couleurs fixe        | Jusqu’à −5,4 points quelle que soit la carte. Chez Draftsmith, la perte est proportionnelle : un tiers, puis la moitié | Glorybringer passait de 5,7 à 0,7                                         |
| Contresorts ignorés comme réponses | Une seule réponse comptée dans le pool                                                                                 | Force of Will, Memory Lapse et Cryptic Command ne comptaient pas          |
| Coûts hybrides mal lus             | Symbole R/G traité comme rouge et vert dans les couleurs jouables                                                      | Vibrance                                                                  |

Les conseils sur Smuggler’s Copter, Green Sun’s Zenith, Birds of Paradise, Badgermole Cub et Tamiyo tiennent toujours avec le nouveau moteur ou restent à moins de 0,4 point du premier.

## Ce qui porte un signal

Les couleurs et les terrains expliquent presque tout l’effet mesurable du deck. Retirer du modèle les créatures rapides, les réponses, la courbe ou les synergies change l’erreur de moins de 0,01 point sur 55. Le rôle dans un plan d’archétype a un effet positif mais faible.

## Corrections et résultats

| Version                               | Même premier choix que Draftsmith | Points perdus sur 55 |
| ------------------------------------- | --------------------------------: | -------------------: |
| Ancien moteur, avec le deck           |                            29,3 % |                10,19 |
| Ancienne note brute                   |                            30,6 % |                 9,20 |
| Ancienne note brute, nouveau contexte |                            34,8 % |                 8,52 |
| Nouvelle note brute                   |                            45,1 % |                 5,56 |
| Nouvelle note brute, nouveau contexte |                            57,2 % |                 3,50 |

Reproduction : `python banc.py` depuis `companion/`.

## Limites

- La nouvelle note brute contient pour moitié les notes statiques d’Untapped. Une partie du gain des deux dernières lignes est donc mécanique. La ligne « ancienne note brute, nouveau contexte » est la seule sans ce lien pour la note.
- Les coefficients finaux ont été arrondis à la main, après lecture de tous les drafts. Sur le dernier tiers seul, l’accord est de 56 %.
- Le contrôle précédent sur 6 104 choix de bons joueurs 17Lands (34 %) n’a pas été refait : l’archive d’environ 93 Mo n’est plus sur ce PC.
- 84 cartes du cube n’ont toujours ni résultat ni note Untapped : 58 reposent sur l’Elo CubeCobra et 26 sur leur texte. Elles portent le signe ≈.
- Six parties ne permettent pas de juger un draft. Le bilan 3-3 ne prouve rien sur les conseils.

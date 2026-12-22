# Séquences de jeu et lecture de la roue

Sur Titou Tribal, graine 42, sièges fixes et bots déterministes, le joueur a suivi les 45 conseils jusqu'à la construction du deck. Les 44 appels Helium ont pris 2,003 secondes en médiane et 2,900 secondes au maximum, précalcul compris côté routeur. Le moteur local a pris le relais sans appel au P2P15, où seule Trelasarra restait. Ces durées excluent l'interface.

Le [journal](artifacts/coach-sequences-2026-12-20.json) sépare trois mesures.

- La série live enregistre les réponses affichées pendant le draft et les textes originaux modifiés. Cinq explications principales ont changé, dont une à tort au P2P3. Le coach citait deux fetchlands sans proposer de chercher Jungle Hollow.
- La série verified conserve les différences au rejeu des réponses brutes du même draft avec les règles affinées. Les 45 choix sont identiques. Huit explications principales et une alternative changent. La fausse alerte sur Jungle Hollow a disparu.
- La série previous rejoue les réponses du [draft précédent](coach-facts-2026-12-20.md). Les 45 cartes choisies sont conservées. Les cas Fabled Passage, Lazav et Dismember sont corrigés. Pour Lazav, une seule carte passait le filtre tribal mais trois restaient physiquement dans le booster. Pour Dismember et Black Market Connections, quatre manas sont nécessaires même en payant quatre points de vie.

## Changements au rejeu du nouveau draft

| Pick  | Explication retenue                                                                                  |
| ----- | ---------------------------------------------------------------------------------------------------- |
| P1P4  | Sans accélération, Black Market Connections posé au tour 3 ne fournit pas de Trésor avant le tour 4. |
| P1P6  | Crux of Fate touche les deux camps selon le mode choisi.                                             |
| P1P13 | Le terrain de base de Fabled Passage arrive engagé puis se dégage sous condition.                    |
| P1P14 | Ophiomancer vérifie l'absence de Serpent.                                                            |
| P2P8  | Heirloom Blade met une carte en main sans la piocher.                                                |
| P3P1  | Verdant Catacombs peut chercher Bayou. Fabled Passage exige un terrain de base.                      |
| P3P9  | Le retour de Rona reste un indice à vérifier.                                                        |
| P3P15 | Baleful Mastery ne fournit pas de créature à copier depuis le cimetière.                             |

## Limites

Les huit interventions incluent des précisions et une reformulation. Ce nombre ne mesure pas un taux d'erreur. Le contrôle vérifie certaines tournures françaises et les coûts imprimés reconnus. Il ignore les séquences ambiguës, les coûts variables et les accélérations explicites. Il ne prouve pas que toutes les couleurs sont disponibles le tour voulu. Le contrôle peut remplacer une justification entière et perdre un conseil utile.

Au P2P10, le coach suggère encore que Primal Might peut nettoyer le plateau alors qu'une seule créature adverse peut combattre. Au P2P2, Jadar est décrit comme un flux de jetons sans rappeler la condition d'absence de créature avec la décomposition. Les règles ajoutées après observation sont vérifiées par rejeu et ne constituent pas une validation indépendante.

# Contrôle des explications du coach de draft

Deux nouveaux drafts solo de 45 picks sur Titou Tribal, graine 42, sièges fixes, bots déterministes. Le joueur suit les choix du coach. Les pools divergent. Le [journal](artifacts/coach-facts-2026-12-20.json) sépare les appels réels des rejeux locaux. Les temps mesurent le routeur pendant le précalcul, sans l'interface ni le contrôle local.

| Série en direct | Helium | DeepSeek Flash | Moteur | Médiane | Maximum |
| --------------- | -----: | -------------: | -----: | ------: | ------: |
| intermediate    |     30 |             13 |      2 |  1,97 s | 12,02 s |
| final           |     45 |              0 |      0 |  2,00 s |  3,73 s |

Les deux sessions ont atteint la construction du deck. Toutes les cartes conseillées et leurs alternatives étaient dans le booster. Le premier essai isolait Helium et DeepSeek, avec JEV désactivé dans le banc de test. Le dernier utilisait le routage normal.

## Effet à réponses constantes

Le rejeu du [draft précédent](coach-45-2026-12-20.md) a conservé les 45 choix. Les neuf justifications principales identifiées comme fautives ont été remplacées, les 36 autres sont restées inchangées. Ce sont des cas de régression connus, pas une mesure de précision sur des situations inédites.

Sur le dernier draft, deux explications principales ont été rectifiées en direct. La relecture a motivé trois règles supplémentaires. Le rejeu final des mêmes 45 réponses corrige les cinq explications suivantes sans modifier le choix.

| Pick  | Conseil corrigé                                                                         |
| ----- | --------------------------------------------------------------------------------------- |
| P1P14 | Ophiomancer ne crée un jeton que si on ne contrôle aucun Serpent.                       |
| P2P2  | Jadar vérifie l'absence de créature avec la décomposition à notre étape de fin.         |
| P2P5  | Jadar ne permet pas de sacrifier Thraben Inspector.                                     |
| P2P7  | Phyrexian Metamorph ne peut pas copier Black Market Connections sous sa forme imprimée. |
| P2P8  | Heirloom Blade met une carte en main sans la piocher.                                   |

Les deux premières corrections sont communes au direct et au rejeu. Deux alternatives ont également été rectifiées au rejeu. Deux interventions sur des alternatives en direct étaient mal ciblées, aux P1P5 et P3P5. Le contrôle final distingue une indication de couleur d'un coût et évite de confondre la capacité du copieur avec celle du permanent copié. Le champ finalReplay conserve les différences par rapport aux réponses brutes. Le champ replay concerne l'ancien draft.

## Limites

Le contrôle s'appuie sur les données du catalogue, des règles ciblées et des formulations françaises. Il ne simule pas la partie. Il remplace la justification concernée en entier, ce qui peut supprimer un contexte stratégique utile. Les totaux portent sur les terrains draftés, avec accès potentiel aux terrains de base et aux bilands typés disponibles. Ils ne mesurent ni la probabilité de lancer un sort à temps, ni toutes les restrictions de mana.

La relecture relève encore des erreurs. Au P1P13, le terrain de base cherché par Fabled Passage arrive engagé puis se dégage sous condition. Au P2P13, le coach affirme que Lazav est seul alors que trois cartes restent dans le booster avant filtrage. Au P3P3, Dismember et un sort à trois manas demandent ensemble au moins quatre manas, même en payant de la vie. Les retours de booster sont encore interprétés avec trop de certitude. La correction des erreurs connues ne garantit donc pas toutes les séquences proposées.

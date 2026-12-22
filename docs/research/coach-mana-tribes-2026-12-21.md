# Coach de draft — mana et tribus, 21 décembre 2026

## Résultat

Les deux erreurs d’origine disparaissent avec Helium en rejouant les mêmes boosters et les mêmes choix antérieurs. Les cartes recommandées restent identiques. Une seule nouvelle réponse par situation suffit à constater ces corrections sur les cas testés, sans établir de taux de réussite général.

| Situation                                                                                     | Conseil initial                                           | Nouveau conseil brut                                               |
| --------------------------------------------------------------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------ |
| Dimir Doppelganger, P3P15 du [pool de référence](artifacts/coach-sequences-2026-12-20.json)   | Verdant Catacombs cité pour le bleu sans cible compatible | Fabled Passage ou Terramorphic Expanse avec une base bleue         |
| Maelstrom Archangel, P3P10 du [draft précédent](artifacts/coach-interactions-2026-12-21.json) | Compatibilité globale Humains/Sorciers                    | Alliance stratégique avec les Humains, sans lien avec les Sorciers |
| Thraben Inspector, P2P5 du premier draft ci-dessous                                           | Fabled Passage envisagé pour le lancer T1                 | Le terrain cherché ne donne pas de blanc au premier tour           |

Dans le premier nouveau draft, Verdant Catacombs peut effectivement fournir du bleu après Zagoth Triome au P2P7. La validation tient compte des cibles déjà prises et des terrains de base à ajouter. Elle distingue aussi types imprimés sur la première face, changelin et alliances directes du cube. Aucun appel de modèle supplémentaire par pick.

## Deux drafts complets

Titou Tribal, graine 42, sièges fixes. Le joueur suit les conseils jusqu’à la construction du deck. Chaque choix et chaque alternative appartiennent au booster. Le temps correspond à la requête du routeur, attente de bascule comprise, hors décision purement déterministe.

| Session  | Helium | DeepSeek V4.1 Flash sans raisonnement | Moteur | Médiane | Maximum | Moins de 5 s |
| -------- | -----: | ------------------------------------: | -----: | ------: | ------: | -----------: |
| Première |     36 |                                     8 |      1 |  2,10 s |  9,39 s |        42/44 |
| Seconde  |      2 |                                    43 |      0 |  2,47 s |  8,07 s |        41/45 |

Des délais dépassés sur Gemini ont déclenché le secours. Les pools divergent et la répartition des modèles change fortement. Ces sessions ne permettent pas de comparer directement les modèles, ni de conclure à une amélioration du classement. Aucun coût Gemini calculé.

## Vérification après corrections

Le rejeu hors ligne des sorties originales avec les derniers contrôles a atteint la construction du deck deux fois, en conservant les 90 cartes choisies. Huit explications principales ont changé par rapport aux textes affichés en direct.

- Première session, P2P5 et P3P15. Le terrain cherché par Fabled Passage arrive engagé au premier tour. Métamorphe ne donne pas automatiquement le changelin à Dimir Doppelganger.
- Seconde session, P2P3, P2P12, P2P15 et P3P7. Wind-Scarred Crag fournit aussi du rouge. Verdant Catacombs ne trouve alors aucune source bleue. Savai Triome ne produit pas de vert. C’est la base cherchée par Terramorphic Expanse qui arrive engagée.
- Seconde session, P3P9 et P3P10. Verdant Catacombs peut chercher Bayou et Savai Triome. Seul Savai fournit le rouge pour Abrade, seul Bayou fournit le vert pour Mayor of Avabruck parmi ces deux terrains.

Les contrôles de texte ciblent des formulations précises. Des erreurs de règles subsistent dans la seconde session, notamment les jetons proposés comme cartes à exiler pour Masked Vandal (P2P6), le paiement de Dismember annoncé à un mana et deux points de vie au lieu de quatre pour un seul mana (P3P3) et Boseiju présenté comme un sacrifice au lieu d’une défausse (P3P14). Certains correctifs remplacent le conseil entier et perdent une partie de sa justification stratégique.

Le [journal](artifacts/coach-mana-tribes-2026-12-21.json) contient les sessions live et final, les trois cas appariés blue, angel et inspector, puis les écarts replayLive et replayFinal. Dans chaque session, raw conserve la sortie du modèle et reason le texte présenté pendant la partie.

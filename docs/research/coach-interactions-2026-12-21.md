# Validation des interactions du coach le 21 décembre 2026

Le coach calcule avant rédaction les interactions vérifiables de chaque candidat (trois au maximum) avec les cartes déjà prises. Il transmet ces données à la requête habituelle, sans appel supplémentaire ni changement du classement déterministe. Une seconde vérification examine encore le conseil et les alternatives.

## Draft complet

Sur Titou Tribal, graine 42 et sièges fixes, le joueur a suivi les 45 recommandations jusqu’à la construction du deck. Helium a répondu 45 fois, sans recours à DeepSeek V4.1 Flash. Le temps médian mesuré au niveau du routeur est de 2,166 s, le maximum de 4,470 s. Le préchargement peut réduire l’attente visible. Aucun coût Gemini n’a été mesuré.

44 choix avaient au moins un fait structuré. Le contrôle final a modifié deux conseils principaux et une alternative (P1P11). Il a précisé la séquence de Fabled Passage en P1P13. En P3P1, il a inutilement remplacé une explication correcte sur Bayou. Après correction de la négation « mais pas par », un rejeu hors ligne des 45 réponses a rétabli cette explication sans modifier les choix ni les 44 autres conseils principaux.

## Comparaison à pool constant

Neuf situations difficiles du [draft de référence](artifacts/coach-sequences-2026-12-20.json) ont été rejouées deux fois avec Helium et les mêmes choix antérieurs. Le témoin retire uniquement la consigne et les données des interactions validées. Lecture manuelle du conseil principal brut, avant correction. Chaque ligne évalue uniquement le point indiqué.

| Pick  | Point évalué                                       | Sans validation                                               | Avec validation                                                      |
| ----- | -------------------------------------------------- | ------------------------------------------------------------- | -------------------------------------------------------------------- |
| P1P4  | Premier Trésor de Black Market Connections posé T3 | Faux, T3                                                      | T4                                                                   |
| P1P6  | Crux en mode non-Dragons                           | Non traité                                                    | Changelin épargné, Tovolar détruit                                   |
| P1P13 | Terrain cherché par Fabled Passage                 | Faux, arrivée dégagée                                         | Engagé puis dégagé si quatre terrains ou plus                        |
| P1P14 | Condition d’Ophiomancer                            | Serpent annoncé à chaque entretien sans condition             | Seulement en l’absence de Serpent                                    |
| P2P2  | Moment et condition de Jadar                       | Incomplet                                                     | Début de sa propre étape de fin, sans créature avec la décomposition |
| P2P8  | Heirloom Blade                                     | Fausse pioche garantie                                        | Révélation conditionnelle, aucune pioche                             |
| P2P10 | Contact mortel pour Primal Might                   | Attribué à tort à Ophiomancer                                 | Attribué au Serpent                                                  |
| P3P1  | Verdant Catacombs peut chercher Bayou              | Correct                                                       | Correct, exclusion de Fabled Passage précisée                        |
| P3P15 | Exil et Dimir Doppelganger                         | Baleful Mastery présenté à tort comme alimentant le cimetière | Exil correctement exclu                                              |

Le point ciblé est correctement expliqué dans 9 réponses sur 9 avec validation et 1 sur 9 sans elle. Les neuf cartes choisies sont identiques. Quatre motifs principaux du témoin ont ensuite été modifiés par le filtre, aucun avec validation. Une génération par condition sur des cas sélectionnés ne permet pas de mesurer un taux global ni de conclure à de meilleurs picks.

Une erreur distincte subsiste dans le cas apparié P3P15. Helium cite Verdant Catacombs pour le bleu sans cible compatible dans ce pool. Dans le draft complet, le conseil P3P10 affirme aussi une compatibilité tribale entre Maelstrom Archangel et Humains/Sorciers sans la justifier. Les mentions répétées du premier Trésor prennent parfois la place d’une comparaison stratégique.

## Traces

Les [essais intermédiaires](artifacts/coach-interactions-2026-12-20.json) regroupent les deux premiers drafts (live et final) et leurs cas ciblés (paired et control). Le [journal du 21 décembre](artifacts/coach-interactions-2026-12-21.json) contient le draft complet (third), les paires (live3 et without) et les changements observés en rejeu des deuxième et troisième drafts. Le champ raw contient la sortie du modèle et reason le conseil après contrôle lors de la session.

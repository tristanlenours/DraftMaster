# Coach de draft — coûts et zones, 21 décembre 2026

Les trois erreurs du [draft précédent](artifacts/coach-mana-tribes-2026-12-21.json) sont corrigées en rejouant ses 45 sorties enregistrées sans changer de pick. Le coach transmet les contraintes avant rédaction, puis vérifie les formulations du conseil et des alternatives sans appel supplémentaire.

## Trois nouvelles réponses à pool identique

Helium a reçu les mêmes boosters et les mêmes choix antérieurs. Une génération par cas ne suffit pas pour mesurer un taux général de fiabilité.

| Cas                | Observation sur la réponse brute                                                                                                    |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| P2P6 Masked Vandal | Exige une carte de créature au cimetière et exclut explicitement les jetons.                                                        |
| P3P3 Dismember     | Donne les trois paiements corrects, notamment un mana et 4 PV.                                                                      |
| P3P14 Boseiju      | Préfère Zacama. Donne le bon coût en alternative, y compris la réduction, mais omet la défausse. La vérification finale la précise. |

## Nouveau draft complet

Titou Tribal, graine 42, sièges fixes. Le joueur suit les 45 conseils jusqu’à la construction du deck. Helium répond 9 fois, DeepSeek V4.1 Flash sans raisonnement 35 fois et le moteur déterministe une fois. Sur les 44 appels chronométrés au routeur, la médiane est de 2,492 s et le maximum de 8,057 s, bascule comprise. 37 appels durent moins de 5 s. Aucun coût Gemini mesuré.

Dans cette partie, Helium explique correctement Masked Vandal et DeepSeek donne deux paiements valides de Dismember. Boseiju apparaît dans deux boosters et en alternative au P3P14. DeepSeek affirme à tort qu’il est hors couleurs dans une base noir-vert. Le contrôle final rétablit sa production verte et le coût de défausse.

## Rejeu après les dernières corrections

Les 45 choix sont inchangés. Huit explications principales et une alternative diffèrent de la partie en direct.

- P1P5 retire une annotation technique du texte. P1P13 corrige le nombre de terrains déjà pris.
- P2P5 distingue Fabled Passage de la base cherchée. P2P12 distingue l’entretien d’Ophiomancer de l’arrivée en jeu de Thraben Inspector.
- P3P2 écarte Mana Vault pour payer un coût entièrement coloré. P3P5 distingue les créatures légendaires des planeswalkers pour Relic of Legends.
- P3P11 rappelle que le kick ne change pas la valeur de mana. P3P14 précise que les Soldats de Martial Coup ne sont pas Humains par défaut et corrige aussi l’alternative Boseiju.

Les corrections ciblent certaines formulations et remplacent parfois tout le raisonnement. Des erreurs persistent, notamment au P3P12 où le conseil présente le mana de Vivid Crag comme immédiatement disponible malgré son arrivée engagée. Les observations portent sur les explications, sans preuve de gain sur la qualité des choix.

Le [journal](artifacts/coach-costs-zones-2026-12-21.json) conserve les réponses en direct (live), les cas appariés (paired), les trois corrections du draft précédent (replay), la précision sur Boseiju (amendedAlternative) et les conseils du nouveau draft après rejeu (after).

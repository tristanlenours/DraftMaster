# Terrains engagés et disponibilité d’Helium — 21 décembre 2026

## Diagnostic du routage

Sur les six premières positions du [draft précédent](artifacts/coach-costs-zones-2026-12-21.json), avec le routeur initial, Helium répond en 1,945 s, dépasse les 5 s à la deuxième demande, puis renvoie HTTP 503 à la troisième. Le routeur suspend alors les quatre clés pendant 120 s. Les trois demandes suivantes passent directement chez DeepSeek. Aucun HTTP 429 observé. Les journaux du précédent draft ne permettent pas d’attribuer rétrospectivement chaque bascule à une cause précise.

Avec le secours DeepSeek configuré, les erreurs 502, 503 ou 504 suspendent désormais les tentatives de draft pendant 10 s, puis 20, 40, 80 et 120 s maximum sur échecs successifs. Une consigne Retry-After plus longue est respectée. Une réussite réinitialise la progression. Le prochain essai se fait sur une demande ultérieure sans nouvelle tentative sur le même pick. Les pauses de quota plus longues restent acquises. Les délais de réponse et l’ordre des modèles sont inchangés.

## Draft complet

Titou Tribal, graine 42, sièges fixes. Les 45 recommandations ont été suivies jusqu’à la construction du deck. Les choix et alternatives appartiennent aux boosters.

| Indicateur                            | Draft précédent | Nouveau draft |
| ------------------------------------- | --------------: | ------------: |
| Helium                                |               9 |            39 |
| DeepSeek V4.1 Flash sans raisonnement |              35 |             6 |
| Moteur déterministe                   |               1 |             0 |
| Médiane du routeur                    |         2,492 s |       2,187 s |
| Maximum                               |         8,057 s |       6,728 s |
| Appels sous 5 s                       |           37/44 |         44/45 |

Helium a répondu à 39 des 41 tentatives. Au P3P6, un dépassement de 5 s sur une clé est suivi d’un succès au pick suivant. Au P3P9, un HTTP 503 entraîne quatre picks de pause. Helium répond de nouveau aux P3P14 et P3P15. Avec l’ancienne pause de deux minutes, ces deux demandes seraient encore passées au secours au même rythme. La disponibilité externe a varié entre les sessions, ce qui empêche d’attribuer tout le gain à la modification. Les durées incluent les bascules du routeur en préchargement, sans mesurer l’attente visible dans l’interface.

## Vérification des terrains

Le coach distingue les terrains toujours engagés, ceux dont l’arrivée dépend du nombre ou du type des autres terrains, les paiements en points de vie et le terrain trouvé par un fetch. Les cibles qui arrivent engagées restent signalées quand le candidat est un sort.

- Au rejeu du draft précédent, quatre conseils principaux et trois alternatives changent. Vivid Crag doit être dégagé avant de fournir du mana. Copperline Gorge dépend du nombre de terrains contrôlés. Les fetchs et leurs cibles sont distingués.
- Sur quatre nouveaux appels à Helium aux mêmes positions et pools, le modèle explique correctement les marqueurs de Vivid Crag et son arrivée engagée. Au P2P5, il attribue encore l’arrivée engagée à Fabled Passage. La formulation au féminin est désormais interceptée par le contrôle final.
- Dans le nouveau draft, Savai Triome reste engagé via Verdant Catacombs, Razorverge Thicket dépend bien des deux autres terrains au maximum, et Multiversal Passage demande 2 PV pour arriver dégagé.
- Le contrôle associait à tort des terrains cités dans des propositions distinctes. Après correction, le rejeu du nouveau draft rétablit cinq conseils et une alternative sans changer les 45 choix.

Les contrôles textuels couvrent des formulations identifiées. Ils ne constituent pas une vérification exhaustive des règles. Au P3P10, le conseil cite encore Bonfire of the Damned parmi les sorts à lancer gratuitement avec Maelstrom Archangel sans préciser que X vaudrait zéro.

Le [journal](artifacts/coach-land-entry-2026-12-21.json) distingue le diagnostic initial (before), la session en direct (live), les cas appariés (paired), les écarts sur le draft précédent (replay) et la session après vérification (verified). Les événements contiennent les durées, le nombre de clés disponibles et les issues des requêtes, sans identifiant de clé.

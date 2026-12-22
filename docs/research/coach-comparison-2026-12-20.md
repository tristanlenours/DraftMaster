# Comparatif des coachs de draft du 20 décembre 2026

Je recommande Gemini 4 Helium avec un budget de raisonnement nul pour le conseil en direct. DeepSeek V4.1 Flash sans raisonnement est une option économique. La clé Mistral fonctionne mais le budget du coach ne convient pas à ce modèle.

## Protocole

Draft solo Titou Tribal, graine 42, sièges fixes. Le moteur joue ses propres choix pour conserver le même pool à chaque essai. Les sept situations sont P1P1, P1P5, P1P9, P2P1, P2P7, P3P1 et P3P8. Les prompts proviennent du service réel. Chaque série comporte un appel direct par situation, température 0,1, sans bascule entre fournisseurs. Le temps va du départ de la requête à la lecture complète du JSON. Le cache et le rendu de l'interface sont exclus. Les requêtes des différentes séries ont parfois tourné en parallèle.

Les réponses ont été réinjectées dans le service local. Un choix compte si le service a conservé la carte principale et la réponse du modèle. La conformité ne garantit pas la justesse des explications. Le moteur indique déjà ses trois favoris et limite les choix acceptés. Cette expérience mesure surtout la qualité du commentaire, sur un seul draft.

## Même prompt initial pour tous

| Modèle et réglage                                | Médiane | Acceptés en 5 s | En 12 s | Sans délai | USD pour 45 appels |
| ------------------------------------------------ | ------: | --------------: | ------: | ---------: | -----------------: |
| Helium, budget 0                                 |  2,16 s |               7 |       7 |          7 |            inconnu |
| DeepSeek V4.1 Flash 1214, raisonnement désactivé |  2,80 s |               6 |       7 |          7 |             0,0163 |
| Gemini 3.1 Pro Preview, raisonnement faible      |  4,26 s |               4 |       6 |          6 |            inconnu |
| Mistral 5 Flash, effort minimal                  |  7,53 s |               0 |       0 |          0 |             0,0278 |
| Mistral 5 Flash, effort minimal, 4 096 jetons    | 11,15 s |               0 |       4 |          7 |             0,0260 |

Plafond de 1 024 jetons sauf mention contraire. Les médianes incluent les sorties tronquées. Les prix proviennent du champ usage.cost des appels OpenRouter, extrapolés sans relances. Le coût total observé de tous les essais OpenRouter est de 0,01415 USD. Google fournit les jetons sans coût monétaire dans ces réponses. Le coût réel dépend du compte. Aucun prix nul présumé.

Dans les [données initiales](artifacts/coach-comparison-2026-12-20.json), results désigne les sondes initiales, default le contrôle DeepSeek sans réglage de raisonnement (2/7 acceptés), fast les trois séries réglées, long Mistral à 4 096, helium le contrôle sans réglage (0/7) et helium0 le réglage de DraftMaster. G désigne Google, M Mistral, D DeepSeek. Les erreurs 404 et 400 sont exclues des séries mesurées. La clé DeepSeek permet la version 1214. Mistral impose le raisonnement. Google a résolu gemini-pro-latest en gemini-3.1-pro-preview et gemini-4-helium en gemini-helium.

## Pertinence et corrections

- Au P1P5, Gemini Pro propose Callous Bloodmage, raisonnable en noir et vert mais hors du trio autorisé. Le moteur écarte le conseil. Mistral attribue à Up the Beanstalk la capacité de mettre Tovolar en jeu. DeepSeek attribue une pioche à Collected Company sans dégâts de combat.
- Au P2P1, Pro annonce quatre manas supplémentaires pour Mana Vault qui en produit trois. Au P2P7, DeepSeek décrit le contre de Glen Elendra comme gratuit alors qu'il coûte un mana bleu et le sacrifice de la créature.
- Le prompt initial poussait à annoncer une couleur libre dès le septième pick. Désormais le coach reçoit une consigne de prudence et doit s'appuyer sur un retour observé. Il reçoit aussi les règles complètes des trois premiers candidats et les restrictions des terrains du pool.
- Au [premier nouvel essai](artifacts/coach-retest-2026-12-20.json), Helium a pris 2,58 s en médiane avec 7/7 sous 5 s, mais proposait de chercher Bayou avec Fabled Passage. Après ajout des textes des terrains, le [dernier essai](artifacts/coach-final-2026-12-20.json) cite Verdant Catacombs à juste titre. La médiane est de 2,37 s, avec 6/7 sous 5 s et 7/7 sous 12 s. P3P1 prend 5,49 s. En solo le client peut attendre seulement 2,5 s une réponse précalculée avant un nouvel appel.
- Helium final explique l'intérêt du mana phyrexian de Metamorph au P2P7 malgré une base multicolore, mais suggère de copier Chevill sans avertir du risque lié à la règle des légendes. Les corrections de prompt restent des aides et ne valident pas les séquences de jeu.

Le réglage Gemini local et la valeur par défaut du routeur utilisent désormais gemini-4-helium. La priorité entre fournisseurs reste inchangée. Les réglages spécifiques à DeepSeek et Mistral sont réservés au comparatif.

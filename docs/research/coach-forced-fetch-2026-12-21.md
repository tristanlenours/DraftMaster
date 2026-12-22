# Picks imposés et fetchlands — 21 décembre 2026

Le coach détecte un choix imposé à partir du nombre réel de cartes dans le booster. Une seule carte admissible au classement ne suffit pas. Avec une seule carte dans le booster, le moteur donne un conseil de construction de deck, sans appel de modèle ni alternative. Il conserve le bilan de booster et les signaux de roue.

## Contrôle à pool identique

Au rejeu des 45 réponses du [draft précédent](artifacts/coach-free-x-2026-12-21.json), les trois derniers picks et le conseil sur Terramorphic Expanse changent. Les cartes choisies restent identiques. Deux nouveaux appels à Helium aux P1P13 et P3P7 décrivent correctement le terrain cherché avant toute correction. Fabled Passage dégage la base si au moins quatre terrains sont contrôlés après la recherche. Terramorphic Expanse laisse la base engagée. Dans les deux cas, la base remplace le terrain sacrifié.

## Draft complet

Titou Tribal, graine 42, sièges fixes. Le joueur suit les 45 conseils jusqu’à la construction du deck. Les choix et les alternatives sont présents dans leurs boosters respectifs. Aucun choix avec plusieurs cartes restantes n’a été annoncé comme imposé.

| Dernière carte                | Conseil local                                                             |
| ----------------------------- | ------------------------------------------------------------------------- |
| P1P15 Ruinous Path            | Quatre autres sorts à trois manas, besoin de deux manas noirs.            |
| P2P15 Trelasarra, Moon Dancer | Vérifier les sources vertes et blanches et la fréquence des gains de vie. |
| P3P15 Dimir Doppelganger      | Prévoir aussi le coût de l’activation et une cible au cimetière.          |

Helium répond 13 fois et DeepSeek V4.1 Flash sans raisonnement 29 fois. Un dépassement de délai et trois indisponibilités du service ont été observés sur 17 tentatives Helium. Le routeur a suspendu les tentatives sur 25 autres picks. Les trois picks imposés sont locaux. Sur 42 appels au routeur, la médiane est de 2,335 s, le maximum de 7,062 s et 38 appels restent sous 5 s. Ces temps de préchargement ne mesurent pas l’attente dans l’interface.

## Relecture et rejeu

Le rejeu final des 45 sorties enregistrées conserve toutes les cartes choisies. Onze explications principales et deux alternatives changent. Ces écarts incluent des précisions et la suppression de faux positifs.

- P1P7 et P1P9 précisent le mal d’invocation et la condition de morbidité.
- P2P4, P2P13 et P2P14 précisent la sélection d’Icon of Ancestry, le lancement de la carte exilée par Hostage Taker et le choix du sacrifice par le joueur ciblé.
- P2P5 et P3P1 rétablissent deux explications remplacées à tort sur Mana Vault et Bayou.
- P3P4 et P3P7 distinguent les conditions d’arrivée de Razorverge Thicket et le remplacement du terrain sacrifié pour Terramorphic Expanse.
- P3P9 et P3P11 précisent le délai avant d’engager Rona et les caractéristiques reprises par Duplicant.
- Les alternatives P2P1 et P2P2 clarifient le terrain cherché par Fabled Passage et le seuil d’endurance de Valorous Stance.

Une coupure au milieu d’un caractère UTF-8 est reproductible en test sur les deux fournisseurs. Les réponses JSON sont désormais décodées après assemblage des fragments. Le journal conserve le texte reçu pendant la session, y compris un accent endommagé au P1P5.

Il reste des erreurs hors des cas contrôlés. Au P3P5, le conseil cite Up the Beanstalk parmi les sorts à cinq manas ou plus alors que sa valeur de mana est deux. Au P2P11, le terme Mercenaire manque de précision pour le jeton de Black Market Connections, qui possède tous les types de créature. Les vérifications de texte ne sont pas exhaustives.

Le [journal](artifacts/coach-forced-fetch-2026-12-21.json) distingue les réponses directes (live), les deux nouveaux appels à pool constant (paired) et les écarts des rejeux précédent (replay) et actuel (after).

# Soirées complètes : plusieurs Salons, invitation, chrono et bot remplaçant

Cette spécification remplace, dans `specs/006-multiplayer-draft/spec.md`, les règles FR-002, FR-013, FR-031, FR-032 et SC-005. Les autres restent valables, en particulier le secret des boosters, des choix et des pools, l’Accès de reprise et l’absence d’Homologation.

## Plusieurs Salons et invitation

1. Le Salon commun reste ouvert à `/multi`. Un joueur peut aussi ouvrir un Salon privé en donnant son nom, un cube et un chrono ; il y prend le premier siège.
2. Un Salon privé a une adresse `/multi?salon=<identifiant>`, tirée au hasard par le serveur. Elle n’est listée nulle part : on y entre par le lien d’invitation. Un lien inconnu le dit clairement et n’ouvre rien.
3. Les Salons sont indépendants : plusieurs drafts se jouent en même temps, chacun avec son cube, son chrono et son journal. Un Salon privé vide peut resservir avec le même lien.
4. Le lien d’invitation ne contient jamais d’Accès de reprise. Un Accès de reprise suffit, seul, à retrouver son Salon. Les accès déjà distribués restent valables.

## Chrono

5. Le premier joueur choisit le temps par choix avec le cube : sans chrono (par défaut), 45, 60, 90 ou 120 secondes. Il peut le changer tant qu’il est seul.
6. Le serveur fait foi. Le temps repart à chaque Tour et chaque joueur voit le sien s’écouler. À zéro, la carte sélectionnée est confirmée ; sans sélection, le bot remplaçant choisit d’après le pool du joueur. Un choix déjà confirmé n’est jamais modifié.
7. Si plus personne n’a la page ouverte, le draft attend : au retour, un seul Tour est réglé, puis le temps repart.
8. Sans chrono, rien n’est jamais choisi à la place d’un joueur présent.

## Bot remplaçant

9. Un joueur est absent quand son écran ne donne plus signe de vie depuis 60 secondes. Si la table l’attend, un autre joueur peut confier son siège au bot remplaçant.
10. Avec un chrono, deux Tours de suite sans réponse confient le siège au bot, sauf si personne d’autre n’a joué ce Tour.
11. Le bot remplaçant suit les conseils du Coach local, sans personnalité ni appel à une IA externe. La table n’attend plus ce siège.
12. Le joueur garde son siège, son pool et son Accès de reprise. Il reprend la main quand il veut, pour les Tours suivants, puis construit son deck comme les autres.
13. Il reste toujours au moins un joueur actif. Une table ne se joue jamais toute seule.
14. Le journal garde chaque remplacement, chaque reprise et chaque choix automatique.

## Redéploiement

15. Un redéploiement n’efface pas une soirée en cours. Quand `CUBE_WORKSHOP_DIR` est défini, les Salons et les sessions Solo sont enregistrés sous ce dossier, donc sur le même volume durable que les cubes de guilde. Sans cette variable, ils restent sous `data/`. Chacun reprend avec le même Accès de reprise.

## Hors périmètre

Notification hors du site, liste publique des Salons, exclusion d’un joueur avant le départ et stockage partagé entre plusieurs serveurs. Créer un cube avec l’IA fera l’objet d’une autre spécification.

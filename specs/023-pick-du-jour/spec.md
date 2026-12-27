# Pick du jour

Jouer le premier choix d’un draft en une minute, sans s’engager dans un draft entier, et se comparer aux autres.

1. Chaque jour (heure de Paris), toute la guilde reçoit le même Booster du jour : 15 cartes distinctes de la liste active d’un cube publié. Les cubes se relaient dans un ordre fixe. Le tirage est repris jusqu’à offrir au moins deux Premiers choix : un booster sans hésitation n’apprend rien.
2. Le joueur choisit une carte, confirme, puis voit le verdict, les choix et les Takes des autres. Rien de tout cela n’est envoyé au navigateur avant son choix.
3. Le verdict accepte plusieurs bons choix. Chaque carte est comparée à la mieux classée du booster d’après l’Elo CubeCobra, tiré des drafts de tous les cubes :
   - **Premier choix** : prise au moins 4 fois sur 10 face à la mieux classée (elle comprise) ;
   - **Défendable** : au moins 2 fois sur 10 ;
   - **Pari** : en dessous.
   - **Peu de recul** : moins de 500 choix enregistrés. Aucun verdict, et la carte ne sert jamais de référence.
4. Un Pari n’est pas une faute. Le texte ne dit jamais « mauvais choix ».
5. Un membre peut accompagner son choix d’un Take de 280 caractères, modifiable ou effaçable ensuite. Le choix, lui, est définitif.
6. Les six jours précédents restent jouables.
7. L’Entraînement ouvre des boosters de 15 cartes à volonté, dans le cube voulu. Il n’enregistre rien.
8. Enregistrer un choix demande la connexion à la guilde. Sans elle, le verdict s’affiche mais n’est pas compté.

## Stockage

Un fichier par jour, `daily-picks/<date>.json`, sous le dossier de l’atelier (`CUBE_WORKSHOP_DIR`), donc sur le volume durable. Le premier choix fige le booster : une mise à jour du cube ne change plus un jour déjà joué. Le navigateur est identifié par un numéro aléatoire, dont seule l’empreinte est conservée.

## Limites connues

- L’Elo mélange tous les cubes de CubeCobra. Il ignore les archétypes propres au cube du jour ; la page le dit.
- Le nom affiché est déclaratif, comme ailleurs dans la guilde.
- Le site n’explique pas encore pourquoi une carte est forte : les conseils par carte du catalogue sont des phrases types. Les Takes portent cette explication.

## Suite prévue

- **Voix de joueurs reconnus** : seulement des propos réels, courts, datés et liés à leur source, ou recueillis avec leur accord. Jamais de phrase inventée ni de voix imitée.
- **Quiz** de connaissance des cartes.

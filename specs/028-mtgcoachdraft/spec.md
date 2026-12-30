# MTGCoachDraft · #145

## Extension Cube de [#145](https://github.com/tristanlenours/DraftMaster/issues/145) après rebase

- C1. Le joueur voit le même classement, le même plan de draft et les mêmes justifications avec ou sans les signaux facultatifs. Les neuf principes documentés dans [le guide tactique](../../docs/mtgcoachdraft-mindset.md) éclairent les choix. Une extension Arena ordinaire ne reçoit pas les conseils propres au Cube.
- C2. Un effet qui permet de lancer une autre carte gratuitement ne rend pas gratuite la carte qui le porte. Le bilan et le conseil distinguent zéro, un et au moins deux accélérateurs précoces dans les couleurs jouées.
- C3. Le panneau Solo affiche le signal s’il existe, sur ordinateur et à 360 px. Veillée affiche le titre du signal dans son panneau compact et conserve les notes, les alternatives et l’explication de chaque carte. Un paquet sans signal reste utilisable.

Suite de #141. Le site et Veillée doivent donner les mêmes scores brut et contextualisé, priorité et deux alternatives pour les mêmes entrées. Lumen garde la calibration Arena et les raisons de 027. Le calcul reste local. Une version publiée devient disponible sans réinstaller les deux clients. Un draft en cours garde son moteur. Une panne, une signature invalide ou un retour arrière laissent fonctionner la dernière version validée.

Le joueur de Lumen ou de Veillée peut demander en draft et en partie un second avis à DeepSeek par défaut ou choisir Claude, Codex ou Antigravity via sa CLI. Aucun appel IA automatique, aucun changement implicite de fournisseur. Le site garde son comportement. Aucune modification du calcul de jeu, du journal de parties ou des notes brutes.

## Clarifications
Le paquet porte uniquement le code et les calibrations. Les données des cubes et les choix ne circulent pas lors de la mise à jour. La vérification se fait au lancement, l'activation au lancement suivant. La publication suit la revue du projet.

## Précision demandée après la revue 142

MTGCoachDraft détermine aussi le plan de draft et rédige les explications des scores, y compris les motifs courts de Veillée. Le plan du panneau et celui transmis au second avis viennent du même calcul. Les statistiques 17Lands propres au format font partie de la puissance brute affichée dès le premier choix et en mode dégradé. Les profils et les poids existants sont conservés. Les observations sur la circulation des cartes et la construction du deck après le draft gardent leur périmètre de 027.

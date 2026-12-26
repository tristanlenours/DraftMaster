# Voix des pros

Donner au joueur l’avis réel de grands joueurs de cube, au moment où il en a besoin.

1. Quatre joueurs au départ : Luis Scott-Vargas, Andrea Mengucci, Gabriel Nassif, Jean-Emmanuel Depraz.
2. Une **Voix** relie un joueur, une ou plusieurs cartes (ou un principe de draft), un avis et une source publique signée de ce joueur : sa vidéo ou son article.
3. L’avis est un résumé en français, rédigé par la guilde et présenté comme tel. Jamais de guillemets, de phrase inventée, de voix imitée ni de photo.
4. Chaque Voix affiche son année. Une vidéo s’ouvre sur place, à la seconde où le joueur parle ; un article s’ouvre chez son éditeur.
5. Rien n’est chargé depuis YouTube avant que le visiteur ne demande à écouter.
6. Dans le Pick, les Voix n’apparaissent qu’après le choix : d’abord la carte prise, puis les cartes les mieux classées. Trois au plus, les autres sur demande. Sans Voix sur le booster, un principe de draft prend la place.
7. La fiche d’une carte montre toutes les Voix qui la concernent, y compris quand elles se contredisent.
8. La page précise que ces joueurs ne sont pas associés au site.

## Stockage

`src/web/pro-voices.js`, relu à la main. Un test refuse une carte inconnue du catalogue, une source sans date ou une vidéo sans minutage.

## Ajouter une Voix

Écouter ou lire l’original, noter la seconde, résumer sans citer, dater, puis lancer les tests.

## Limites connues

- Les avis portent surtout sur des cubes Vintage : beaucoup de cartes chez Nico, Papayou et Cédric, peu en Pauper et en Peasant.
- Les minutages viennent des sous-titres automatiques de YouTube.
- Les vidéos récentes de Nassif interdisent la lecture hors de YouTube ; ses Voix viennent de 2020 et 2021.

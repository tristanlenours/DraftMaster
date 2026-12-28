# Cartes · [#124](https://github.com/tristanlenours/DraftMaster/issues/124)

1. Cartes ouvre la liste compacte par couleur, avec des colonnes distinctes pour le multicolore, l’incolore et les terrains. Regrouper les sorts par type ou guilde, puis les trier par valeur de mana et nom. Compter chaque exemplaire. Combiner recherche, type, valeurs de mana et raretés des tirages. Garder le classement et la maybeboard accessibles.
2. Un membre de la guilde peut ajouter une impression Scryfall par recherche avec suggestions, en changer et retirer un exemplaire précis depuis sa ligne. Le survol montre le tirage et le nom ouvre la fiche. La liste physique est partagée et versionnée. Aucun Snapshot de cube de draft ne change.
3. Importer le CSV CubeCobra après vérification et confirmation du remplacement de la liste principale. Exporter le cube complet malgré les filtres. Garder les doublons, éditions, numéros et métadonnées. Une ligne ambiguë bloque tout le remplacement.
4. Le visuel choisi doit suivre la carte jusque dans le panier et le rendu brut, verso compris. Afficher depuis Scryfall avec une copie de secours actualisable manuellement.
5. Rejoindre le Draft solo avec le cube choisi. Distinguer sa liste publiée et la liste physique. Préserver l’Homologation, la relecture et les résultats existants.
6. Proposer un entraînement non publiable sur une révision physique éligible. La session conserve cette liste, même après modification. Un cube bloqué, incomplet ou hors catalogue reste consultable et imprimable.
7. Conserver le thème sombre et les accents dorés, réduire la hauteur des filtres à 360 px et garder le cube actif visible.
8. La maybeboard utilise le même affichage et les mêmes filtres. Un membre peut ajouter, retirer et choisir l’édition d’une carte de la maybeboard commune. Retirer une suggestion IA doit la masquer après rechargement. Un ajout personnel reste dans le navigateur. Les changements de maybeboard préservent les exemplaires du cube.

## Clarifications

Un filtre de rareté s’applique à l’édition retenue. Distinguer les raretés commune, peu commune, rare, mythique et spéciale des valeurs inconnues. Associer les choix d’un même groupe par « ou » et les groupes entre eux par « et ».

Les cinq cubes de l’atelier possèdent chacun une liste principale et une maybeboard. La liste principale accepte plusieurs exemplaires. La maybeboard reste unique par identité Oracle et exclut les cartes déjà présentes dans le cube. L’échange avec CubeCobra passe par fichier et concerne la liste principale. Les autres plateaux sont signalés et ignorés. Les visuels personnalisés externes ne peuvent être remplacés silencieusement. La langue d’interface ne change pas le tirage choisi. Les anciennes révisions restent consultables sur disque.

## Lecture de la liste

1. Dans chaque section, les cartes d’une même valeur de mana restent serrées et une ligne les sépare du coût suivant. Aucun chiffre ne prend de largeur ; le lecteur d’écran annonce le coût du groupe. Le groupement par tribu de la maybeboard garde son ordre d’impact et le coût sur chaque ligne.
2. Une barre reste visible pendant le défilement et filtre sur une seule couleur, le multicolore, l’incolore ou les terrains. Un second appui, « Toutes » ou la réinitialisation rendent le cube entier. Le Classement montre toujours toutes les couleurs.
3. Avec une seule couleur, les types deviennent les colonnes et se partagent la largeur. Un type fourni s’étale sur plusieurs colonnes. Si la place manque, les types les moins fournis s’empilent. Pour les terrains, les guildes remplacent les types.
4. Sur téléphone, tout s’empile en une colonne, avec le coût affiché une seule fois à gauche de son groupe. Les terrains n’ont pas de coût.
5. Chaque ligne porte un dégradé à la couleur de la carte, dans la liste comme dans le Classement. Le nom garde un contraste d’au moins 4,5 avec ce fond.

## Peasant : liste active

La liste de Titou Arena Peasant Plus est son export CubeCobra, moins 32 cartes remplacées : douze terrains lents, dix ponts et dix cartes incolores. `data/cubes/titou_arena_peasant_plus/list-replacements.json` donne chaque carte remplacée et le tirage qui prend sa place. La page Cartes, l’export CSV, les proxies et le Pick du jour utilisent donc les cartes de `cube.json`. L’export d’origine et son empreinte restent inchangés, pour que les listes déjà modifiées par la guilde s’ouvrent toujours. Une fois le cube mis à jour sur CubeCobra et réimporté, supprimer ce fichier.

## Papayou Cube

Application du [contrat des exemplaires #124](https://github.com/tristanlenours/DraftMaster/issues/124) au [mainboard 1itq2](https://cubecobra.com/cube/list/1itq2?view=mainboard). Les 817 lignes du CSV définissent les exemplaires. Aucun ajout depuis la maybeboard ni multiplication du champ quantity. Conserver édition, numéro, langue, finition déclarée et illustration de chaque ligne, même sous un nom alternatif. Rendre la liste accessible dans Cartes, le comparatif, les drafts et les proxies, sans modifier les snapshots existants.

Le contrôle compare les identifiants Scryfall au JSON et les finitions au CSV, puis vérifie hors ligne le snapshot, le catalogue Oracle, le profil du coach et le trajet de l’exemplaire jusqu’au booster. Contrôler le sélecteur au clavier et à 360 px.

Après validation des [19 correspondances papier](papayou-finitions.md), la révision locale suivante remplace uniquement les 19 tirages PRM. Conserver pour chacun l’identité Oracle, l’illustration Scryfall, la langue et la finition choisie par Papayou. Les 798 autres tirages et l’ordre du mainboard restent identiques. Garder le snapshot original pour la relecture.

La révision `2026-12-12.3` corrige les 76 écarts restants. Modifier uniquement la finition pour 75 cartes, dont Thoughtseize SLD 1117 en Etched. Pour Nicol Bolas, the Ravager, remplacer SLD 1211 par SLD 1158 foil avec les mêmes illustrations sur les deux faces. Conserver l’ordre, la langue et les identités Oracle des 817 cartes.

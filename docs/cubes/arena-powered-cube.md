# Arena Powered Cube, édition de décembre 2026

Fichier généré par `node scripts/build-arena-cube.mjs` à partir de `data/arena-cubes/arena_powered/`. Modifier `guide.json`, pas cette page.

Ce cube sert de base au coach de Lumen. Il n'est pas présenté sur le site, réservé aux cubes de la communauté.

Cube singleton de 540 cartes avec le Power Nine. Les départs à deux ou trois manas dès le deuxième tour sont courants. Un deck gagne par un plan cohérent et peu cher, pas par une pile de cartes fortes.

## Principes

- Le mana rapide et incolore (Black Lotus, Mox, Sol Ring, Mana Crypt) va dans tous les decks et se prend avant presque tout le reste.
- S'engager vite dans un plan cohérent paie plus que de rester ouvert trop longtemps : courir deux plans à la fois dilue le deck et laisse à l'adversaire le temps de revenir.
- Les cartes gratuites ou sans coût d'opportunité (artefacts à 0 mana, sorts alternatifs gratuits, terrains utilitaires) fluidifient le deck, nourrissent les synergies et facilitent le double sort.
- L'interaction à un mana surclasse souvent un tour trois ou quatre ordinaire : commencer à jouer seulement au tour trois coûte cher en cube.
- Respecte la courbe pour faire double sort : n'empile pas les cartes à quatre manas ou plus sans accélération, et ne paie pas cher des tours trois facilement remplaçables.
- Un plan agressif vise quatre à six menaces à un mana et 16 terrains. Un plan lent a besoin de réponses à un ou deux manas pour survivre.
- Assure les fetchlands et les bilands non engagés de tes deux couleurs principales avant tout splash.
- Une combo demande trois fonctions : les pièces, un moyen de les trouver et un plan de secours. Évite les combos étroites et les cartes faibles qui ne servent qu'une seule autre carte.
- En début de booster, sécurise ce que toute la table convoite (mana rapide, fetchlands, cartes gratuites, interactions à un mana) et laisse tourner les cartes lourdes ou de niche.
- Les cartes ajoutées en décembre 2026 n'ont pas de statistiques : leur valeur est un jugement, pas une mesure.

## Archétypes

Les pourcentages sont des taux de victoire observés quand la carte est en main de départ ou piochée (17Lands, Premier, 2025-10-30 au 2025-11-19). Ils ne prouvent pas qu'une carte fait gagner. Les plans et les rôles sont un travail d'analyse, pas une mesure.

### Boros agressif

Couleurs : rouge, blanc.

Poser une menace aux deux premiers tours, dégager le passage avec des réponses à un mana et finir aux blessures directes.

**Il te faut** : 4 à 6 menaces à un mana ; 5 à 7 réponses à deux manas ou moins ; 4 cartes à quatre manas au maximum.

**Piège** : Trop de cartes à quatre manas : la prochaine créature à un mana vaut souvent mieux qu'une bombe de plus.

| Carte clé | Rôle | Victoires |
| --- | --- | --- |
| Ajani, Nacatl Pariah | Deux corps pour deux manas, puis un planeswalker. | 64,4 % |
| Ocelot Pride | Menace à un mana qui produit des jetons. | 63,5 % |
| Ragavan, Nimble Pilferer | Menace à un mana qui accélère. | 61,0 % |
| Phlage, Titan of Fire's Fury | Réponse au tour trois, puis menace qui revient du cimetière. | 62,3 % |
| Broadside Bombardiers | Transforme chaque permanent sacrifiable en dégâts. | 61,3 % |
| Umezawa's Jitte | Contrôle les combats dès qu'une créature touche. | 54,6 % |
| Stoneforge Mystic | Cherche Umezawa's Jitte, Batterskull ou Kaldra Compleat. | 58,5 % |

**En soutien** : Figure of Destiny, Figure of Fable, Kellan, Planar Trailblazer, Inti, Seneschal of the Sun, Laelia, the Blade Reforged, Generous Plunderer, Captain James T. Kirk, Samut, Hazoret's Champion, Adeline, Resplendent Cathar, Phelia, Exuberant Shepherd, Showdown of the Skalds, Screaming Nemesis, Lightning Bolt, Chain Lightning, Burst Lightning, Lightning Helix, Swords to Plowshares, Smuggler's Copter, Sunbaked Canyon, Sacred Foundry, Plateau.

### Blanc-vert marqueurs

Couleurs : vert, blanc.

Développer de petites créatures avec les elfes de mana, puis les faire grossir toutes ensemble dès le troisième tour.

**Il te faut** : 14 à 17 créatures ; 3 à 5 créatures qui produisent du mana ; 2 cartes qui font grossir toute l'équipe.

**Piège** : Un balayage remet à zéro. Garde une menace en main quand tu mènes déjà.

| Carte clé | Rôle | Victoires |
| --- | --- | --- |
| Ouroboroid | Fait grossir toute l'équipe à chaque tour, gagne seul s'il survit. | 54,5 % |
| Badgermole Cub | Double le mana des créatures. | pas de statistiques |
| Agent Bishop, Man in Black | Deux marqueurs par tour dès le troisième tour. | pas de statistiques |
| Deanna Troi, Psychic Counsel | Chaque créature suivante arrive plus grosse. | pas de statistiques |
| Scythecat Cub | Menace à deux manas qui double avec les terrains. | 55,4 % |
| Bristly Bill, Spine Sower | Transforme chaque terrain en marqueur. | 54,4 % |

**En soutien** : Noble Hierarch, Delighted Halfling, Birds of Paradise, Ignoble Hierarch, Llanowar Elves, Elvish Mystic, Captain Jean-Luc Picard, Adeline, Resplendent Cathar, Okoye, Mighty and Adored, Brightglass Gearhulk, Jacked Rabbit, Mother of Runes, Hexdrinker, Sylvan Safekeeper, Elspeth, Storm Slayer, Swords to Plowshares, Temple Garden, Savannah.

### Bleu-noir tempo

Couleurs : bleu, noir.

Poser une menace peu chère et garder du mana, ou aucun, pour contrer ce qui compte.

**Il te faut** : 5 à 8 menaces à deux ou trois manas ; 4 à 6 contresorts ; 4 à 6 réponses peu chères.

**Piège** : Des contresorts sans pression laissent à l'adversaire le temps de trouver une réponse.

| Carte clé | Rôle | Victoires |
| --- | --- | --- |
| Orcish Bowmasters | Deux corps, une blessure et une punition de la pioche. | pas de statistiques |
| Psychic Frog | Menace qui pioche et grossit. | 57,1 % |
| Force of Will | Protège sans mana dégagé. | 57,5 % |
| Mana Drain | Contre et donne un tour d'avance en mana. | 58,3 % |
| Barrowgoyf | Grosse menace qui refait la main. | 58,6 % |
| Tishana's Tidebinder | Contre une capacité et reste en jeu. | 54,7 % |

**En soutien** : Brazen Borrower, Baleful Strix, Tamiyo, Inquisitive Student, Subtlety, Quantum Riddler, Floodpits Drowner, Loch Mare, Kaito, Bane of Nightmares, Moonshadow, Black Widow, Super Spy, Dauthi Voidwalker, Daze, Counterspell, Remand, Memory Lapse, Thoughtseize, Fatal Push, Snuff Out, Theorix Charm, Underground Sea, Watery Grave, Creeping Tar Pit.

### Bleu-blanc contrôle

Couleurs : bleu, blanc.

Répondre un pour un, balayer la table, puis gagner avec un planeswalker ou une carte à fort avantage.

**Il te faut** : 6 à 8 réponses à deux manas ou moins ; 2 balayages ; 3 à 4 moteurs de cartes ; 17 terrains.

**Piège** : Sans réponse avant le troisième tour, un départ rapide gagne avant que les planeswalkers comptent.

| Carte clé | Rôle | Victoires |
| --- | --- | --- |
| Teferi, Time Raveler | Coupe les réponses adverses et renvoie un permanent. | 57,7 % |
| Swords to Plowshares | La meilleure réponse à un mana. | 59,8 % |
| Solitude | Réponse gratuite dans les débuts difficiles. | 59,6 % |
| The Wandering Emperor | Réponse et menace au tour adverse. | 56,6 % |
| Mystic Confluence | Contre, pioche ou renvoie selon le besoin. | 57,1 % |
| Fractured Identity | Prend la meilleure menace adverse. | 57,6 % |

**En soutien** : Mana Drain, Counterspell, Force of Will, No More Lies, Memory Lapse, Prophesied End, Path to Exile, Oust, Portable Hole, Sunfall, Day of Judgment, Jace, the Mind Sculptor, Teferi, Hero of Dominaria, Stock Up, Lórien Revealed, Snapcaster Mage, Celestial Colonnade, Tundra, Hallowed Fountain.

### Réanimation

Couleurs : noir, bleu, rouge.

Mettre une très grosse créature au cimetière, la ramener dès le deuxième ou troisième tour et gagner grâce à son arrivée.

**Il te faut** : 5 sorts de réanimation ou plus ; 4 moyens de mettre au cimetière ; 4 à 5 cibles.

**Piège** : Avec moins de trois sorts de réanimation à la fin du deuxième booster, reviens à un deck noir normal.

| Carte clé | Rôle | Victoires |
| --- | --- | --- |
| Reanimate | Un mana, le sort le plus efficace du plan. | 57,2 % |
| Animate Dead | Deux manas, prend aussi au cimetière adverse. | 56,9 % |
| Entomb | Cherche exactement la bonne cible. | 55,8 % |
| Archon of Cruelty | Cible qui gagne à l'arrivée comme à l'attaque. | 56,4 % |
| Atraxa, Grand Unifier | Cible qui remplit la main. | 54,7 % |
| Necromancy | Réanimation possible au tour adverse. | 55,5 % |
| Exhume | Réanimation à deux manas, attention à la créature adverse. | pas de statistiques |

**En soutien** : Persist, Life // Death, Recurring Nightmare, Chthonian Nightmare, Unmarked Grave, Faithless Looting, Griselbrand, Avacyn, Angel of Horror, Woodfall Primus, Troll of Khazad-dûm, Emperor of Bones, Superior Spider-Man, Collective Brutality, Seasoned Cryomancer, Psychic Frog, Occult Epiphany, Dark Ritual, Thoughtseize.

### Géants depuis la main

Couleurs : bleu, rouge, vert.

Poser une créature énorme depuis la main sans payer son coût, puis gagner en une ou deux attaques.

**Il te faut** : 4 effets qui mettent en jeu ; 4 à 5 géants ; 5 sorts de sélection ou de recherche.

**Piège** : Show and Tell sert aussi l'adversaire. Mettre Emrakul en jeu sans le lancer ne donne pas de tour supplémentaire.

| Carte clé | Rôle | Victoires |
| --- | --- | --- |
| Sneak Attack | Répète l'effet pour un mana rouge à chaque fois. | 54,5 % |
| Show and Tell | Trois manas pour n'importe quel géant. | 50,8 % |
| Through the Breach | Attaque surprise en éphémère. | pas de statistiques |
| Flash | Deux manas : déclenche l'arrivée et la mort du géant. | 57,6 % |
| Natural Order | Va chercher un géant vert, demande une créature verte à sacrifier. | 53,3 % |
| Emrakul, the Aeons Torn | La meilleure cible pour attaquer une fois. | 52,4 % |
| Atraxa, Grand Unifier | Bonne cible pour tous les effets, verte pour Natural Order. | 54,7 % |

**En soutien** : Archon of Cruelty, Griselbrand, Worldspine Wurm, Woodfall Primus, Blightsteel Colossus, Vaultborn Tyrant, Titan of Industry, Brainstorm, Ponder, Preordain, Mystical Tutor, Formidable Speaker, Force of Will, Flame Slash, Volcanic Island.

### Accélération verte

Couleurs : vert.

Jouer une créature à mana au premier tour, puis des menaces avec un ou deux tours d'avance.

**Il te faut** : 6 à 8 accélérateurs à un ou deux manas ; 5 à 7 menaces à quatre manas ou plus ; 8 forêts avec Rofellos.

**Piège** : Les gros sorts seuls ne font pas un plan : compte d'abord les accélérateurs.

| Carte clé | Rôle | Victoires |
| --- | --- | --- |
| Gaea's Cradle | Avec trois créatures, produit plus que tout autre terrain. | 54,2 % |
| Badgermole Cub | Ajoute un mana par créature engagée. | pas de statistiques |
| Rofellos, Llanowar Emissary | Un mana vert par forêt. | 51,6 % |
| Channel | Convertit la vie en mana incolore pour un Eldrazi ou Ugin. | 52,6 % |
| Natural Order | Transforme un elfe en géant vert. | 53,3 % |
| Green Sun's Zenith | Elfe en début de partie, menace ensuite. | 56,1 % |
| Nissa, Who Shakes the World | Double les forêts et attaque. | 54,2 % |

**En soutien** : Llanowar Elves, Elvish Mystic, Birds of Paradise, Delighted Halfling, Noble Hierarch, Ignoble Hierarch, Utopia Sprawl, Jadzia Dax, Living Legacy, Nature's Lore, Elder Gargaroth, Questing Beast, Primeval Titan, Garruk, Curse Breaker, Titan of Industry, Kogla, the Titan Ape, Ugin, Eye of the Storms, Minsc & Boo, Timeless Heroes, Oko, Thief of Crowns, Once Upon a Time.

### Artefacts

Couleurs : bleu, rouge.

Accumuler des artefacts bon marché utiles seuls, puis exploiter leur nombre avec un moteur de mana ou Tinker.

**Il te faut** : 10 artefacts ou plus ; 5 artefacts à un mana ou moins ; 3 récompenses.

**Piège** : Tolarian Academy sans artefacts ne produit rien. Les récompenses viennent après la masse critique.

| Carte clé | Rôle | Victoires |
| --- | --- | --- |
| Tolarian Academy | Un mana bleu par artefact. | 59,4 % |
| Tinker | Trois manas pour Blightsteel Colossus, Bolas's Citadel ou Portal to Phyrexia. | 58,1 % |
| Urza, Lord High Artificer | Chaque artefact devient un Mox. | 55,4 % |
| Urza's Saga | Deux créatures et une recherche de Sol Ring. | 58,4 % |
| Mishra's Workshop | Trois manas pour les artefacts dès le premier tour. | 54,3 % |
| Tezzeret, Cruel Captain | Incolore, cherche les petits artefacts et accélère. | 53,6 % |

**En soutien** : Mox Opal, Mana Vault, Grim Monolith, Chrome Mox, Lotus Petal, Mishra's Bauble, Urza's Bauble, Retrofitter Foundry, Pinnacle Emissary, Saheeli, Sublime Artificer, Trinket Mage, Legion Extruder, Nettlecyst, Skullclamp, Bolas's Citadel, Blightsteel Colossus, Portal to Phyrexia, Coveted Jewel, Galvanic Blast, Crabomination, Memnarch, the Warden.

### Terrains récurrents

Couleurs : vert, rouge.

Rejouer des terrains depuis le cimetière pour bloquer le mana adverse ou nourrir des menaces.

**Il te faut** : 3 moyens de rejouer un terrain ; Strip Mine ou Wasteland ; 3 fetchlands ou plus ; 4 menaces pour finir.

**Piège** : Détruire des terrains sans menace en jeu donne du temps sans gagner la partie.

| Carte clé | Rôle | Victoires |
| --- | --- | --- |
| Strip Mine | Détruit n'importe quel terrain à chaque tour avec un moteur. | 58,7 % |
| Wrenn and Six | Reprend un terrain chaque tour dès le deuxième. | 54,8 % |
| Icetill Explorer | Rejoue les terrains du cimetière et en pose un de plus. | 52,5 % |
| Crucible of Worlds | Le même moteur en incolore. | 48,3 % |
| Mole Man, Moloid Master | Rejoue les terrains et crée une créature à chaque fois. | pas de statistiques |
| Titania, Protector of Argoth | Chaque terrain sacrifié devient un 5/3. | 54,1 % |

**En soutien** : Wasteland, Crop Rotation, Elvish Reclaimer, Sylvan Scrying, Fastbond, Zuran Orb, Baloth Prime, Springheart Nantuko, Captain Pike, Fullness of Time, Courser of Kruphix, Scythecat Cub, Bristly Bill, Spine Sower, Tireless Tracker, Six, Primeval Titan, Gaea's Cradle, Wooded Foothills, Taiga.

### Brèche et sorts en chaîne

Couleurs : bleu, rouge.

Remplir le cimetière, lancer Underworld Breach et rejouer Lion's Eye Diamond et Brain Freeze jusqu'à vider la bibliothèque adverse.

**Il te faut** : Underworld Breach ; Lion's Eye Diamond et Brain Freeze, ou un autre plan de victoire ; 6 sorts de sélection ; 4 sources de mana rapide.

**Piège** : Les pièces circulent une par une dans un cube singleton : garde un plan de tempo jusqu'à les avoir.

| Carte clé | Rôle | Victoires |
| --- | --- | --- |
| Underworld Breach | Le moteur : chaque sort revient depuis le cimetière. | 55,1 % |
| Lion's Eye Diamond | Trois manas à chaque passage avec la Brèche. | 50,2 % |
| Brain Freeze | Remplit ton cimetière puis vide la bibliothèque adverse. | 55,6 % |
| Wheel of Fortune | Sept cartes neuves et du carburant. | 52,1 % |
| Timetwister | Refait la main pour trois manas. | 53,6 % |
| Black Lotus | Trois manas, rejouable avec la Brèche. | 63,5 % |

**En soutien** : Lotus Petal, Mox Sapphire, Mox Ruby, Manamorphose, Gitaxian Probe, Ponder, Preordain, Brainstorm, Consider, Mystical Tutor, Faithless Looting, Time Spiral, Echo of Eons, Memory Jar, Vivi Ornitier, Stormchaser's Talent, Third Path Iconoclast, Flashback.

### Roues asymétriques

Couleurs : bleu, noir, rouge.

Poser une carte qui punit la pioche, puis faire repiocher sept cartes à tout le monde.

**Il te faut** : 2 cartes qui punissent la pioche ; 3 roues ; Des réponses pour tenir jusque-là.

**Piège** : Une roue sans punition donne aussi sept cartes à l'adversaire.

| Carte clé | Rôle | Victoires |
| --- | --- | --- |
| Hullbreacher | Transforme la pioche adverse en trésors. | 56,5 % |
| Narset, Parter of Veils | Limite l'adversaire à une carte par tour. | 53,8 % |
| Orcish Bowmasters | Une blessure par carte piochée en plus. | pas de statistiques |
| Sheoldred, the Apocalypse | Deux points de vie perdus par carte piochée. | 55,1 % |
| Wheel of Fortune | Roue à trois manas. | 52,1 % |
| Echo of Eons | Roue rejouable depuis le cimetière. | 52,5 % |

**En soutien** : Timetwister, Time Spiral, Memory Jar, Dack Fayden, Leovold, Emissary of Trest, Faerie Mastermind, Mana Drain, Kolaghan's Command, Fire Covenant, Baleful Strix, Bloodtithe Harvester.

### Combos à deux cartes

Couleurs : noir, vert, bleu.

Glisser une combo compacte dans un deck qui gagne aussi normalement.

**Il te faut** : Les deux pièces d'une même combo ; 3 tuteurs ou plus ; De quoi protéger le tour décisif.

**Piège** : Splinter Twin et Kiki-Jiki ont quitté le cube en décembre 2026. Avec Chain of Smog, une réponse adverse peut te laisser sans main.

| Carte clé | Rôle | Victoires |
| --- | --- | --- |
| Witherbloom Apprentice | Avec Chain of Smog ciblée sur toi, vide l'adversaire de ses points de vie. | pas de statistiques |
| Chain of Smog | Se recopie sans mana, n'a pas d'autre usage solide. | pas de statistiques |
| Painter's Servant | Avec Grindstone, vide la bibliothèque adverse. | pas de statistiques |
| Grindstone | Inutile sans Painter's Servant. | pas de statistiques |
| Thassa's Oracle | Gagne avec Doomsday quand la bibliothèque est vide. | pas de statistiques |
| Oath of Druids | Met une grosse créature en jeu si l'adversaire a plus de créatures. | pas de statistiques |

**En soutien** : Doomsday, Tainted Pact, Demonic Tutor, Vampiric Tutor, Mystical Tutor, Enlightened Tutor, Urza's Saga, Trinket Mage, Emrakul, the Aeons Torn, Atraxa, Grand Unifier, Thoughtseize, Duress, Force of Will.

## Sources

- Liste : [Wizards of the Coast, décembre 2026](https://magic.wizards.com/en/news/mtg-arena/arena-powered-cube-draft), relevée le 2026-12-26.
- Statistiques : [17Lands](https://www.17lands.com/public_datasets), licence [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), 266 117 parties. 394 cartes sur 540 ont assez d'observations.

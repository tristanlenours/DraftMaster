// What well-known cube players really said, summed up in French and tied to its source.
// Rules (specs/024-voix-des-pros): signed public sources only, never quote marks, never invented.

export const PRO_PLAYERS = {
  lsv: { name: "Luis Scott-Vargas", alias: "LSV" },
  mengucci: { name: "Andrea Mengucci", alias: "Mengu" },
  nassif: { name: "Gabriel Nassif", alias: "Yellowhat" },
  depraz: { name: "Jean-Emmanuel Depraz", alias: "JiRock" },
};

export const PRO_SOURCES = {
  lsvTop50: {
    player: "lsv",
    title: "Top 50 du Vintage Cube",
    video: "5ts1pMuTf7Y",
    date: "2026-07-09",
  },
  lsvWashed: {
    player: "lsv",
    title: "Les cartes les plus dépassées du cube",
    video: "EvqL9Z7nSpw",
    date: "2026-10-11",
  },
  lsvList: {
    player: "lsv",
    title: "Cartes surcotées et sous-cotées",
    url: "https://ultimateguard.com/en/blog/mtg-lsv-vintage-cube-overrated-underrated-list-magic-the-gathering/",
    date: "2025-07-13",
  },
  menguTour: {
    player: "mengucci",
    title: "Visite de son cube",
    video: "w0w1flhQMSQ",
    date: "2025-01-06",
  },
  menguAggro: {
    player: "mengucci",
    title: "Drafter aggro en cube",
    url: "https://www.tcgplayer.com/content/article/How-to-Draft-Aggro-Decks-in-Cube/7c8e1b66-24d9-46af-821d-91c42a1b02f0/",
    date: "2020-09-26",
  },
  menguRamp: {
    player: "mengucci",
    title: "Drafter la rampe verte en cube",
    url: "https://www.tcgplayer.com/content/article/How-to-draft-Green-Ramp-Decks-in-Cube/e1692553-fd0d-437b-97f4-525ceffc5cb9/",
    date: "2020-10-07",
  },
  menguUpdate: {
    player: "mengucci",
    title: "Mise à jour du MenguCube",
    url: "https://www.tcgplayer.com/content/article/MenguCube-Update-Vintage-and-Pauper-Cubes-Deep-Dive/4740864b-35a2-434a-9356-c68210215668/",
    date: "2021-07-29",
  },
  nassifGreen: {
    player: "nassif",
    title: "Un draft vert, choix par choix",
    video: "T1-GNVyCLig",
    date: "2021-07-31",
  },
  nassifWhite: {
    player: "nassif",
    title: "Un draft blanc-bleu sans Power",
    video: "6skaJuqwvJE",
    date: "2021-04-03",
  },
  nassifElves: {
    player: "nassif",
    title: "Un draft Elfes, choix par choix",
    video: "NnwCZpg_k0E",
    date: "2020-12-29",
  },
  deprazPowered: {
    player: "depraz",
    title: "Draft commenté du Powered Cube",
    video: "fdaYytkeTB0",
    date: "2026-02-16",
  },
};

const FETCH_LANDS = [
  "Arid Mesa",
  "Bloodstained Mire",
  "Flooded Strand",
  "Marsh Flats",
  "Misty Rainforest",
  "Polluted Delta",
  "Prismatic Vista",
  "Scalding Tarn",
  "Verdant Catacombs",
  "Windswept Heath",
  "Wooded Foothills",
];
const DUAL_LANDS = [
  "Badlands",
  "Bayou",
  "Plateau",
  "Savannah",
  "Scrubland",
  "Taiga",
  "Tropical Island",
  "Tundra",
  "Underground Sea",
  "Volcanic Island",
  "Blood Crypt",
  "Breeding Pool",
  "Godless Shrine",
  "Hallowed Fountain",
  "Overgrown Tomb",
  "Sacred Foundry",
  "Steam Vents",
  "Stomping Ground",
  "Temple Garden",
  "Watery Grave",
];
const SURVEIL_LANDS = [
  "Commercial District",
  "Elegant Parlor",
  "Hedge Maze",
  "Lush Portico",
  "Meticulous Archive",
  "Raucous Theater",
  "Shadowy Backstreet",
  "Thundering Falls",
  "Undercity Sewers",
  "Underground Mortuary",
];
const TRIOMES = [
  "Indatha Triome",
  "Jetmir's Garden",
  "Savai Triome",
  "Xander's Lounge",
  "Zagoth Triome",
  "Ziatora's Proving Ground",
];
const COUNTERSPELLS = [
  "Mana Leak",
  "Counterspell",
  "Remand",
  "Memory Lapse",
  "Miscalculation",
  "Daze",
  "Lose Focus",
];

/** `stance`: "for", "against" or "depends". `at`: second at which the player starts talking about it. */
export const PRO_VOICES = [
  // Luis Scott-Vargas
  {
    source: "lsvTop50",
    at: 62,
    stance: "for",
    cards: ["Black Lotus"],
    say: "Toujours numéro un. Il l’accompagne de menaces à trois, quatre ou cinq manas, ou d’un combo, et la trouve moins bonne en contrôle.",
  },
  {
    source: "lsvTop50",
    at: 230,
    stance: "for",
    cards: ["Time Walk"],
    say: "Il la place devant les Mox, parce qu’on peut bâtir autour et la rejouer. Il admet qu’un Mox laisse plus de portes ouvertes.",
  },
  {
    source: "lsvTop50",
    at: 288,
    stance: "for",
    cards: ["Sol Ring", "Mana Crypt"],
    say: "En premier choix, il prend Sol Ring avant Mana Crypt : les points de vie perdus finissent par compter.",
  },
  {
    source: "lsvTop50",
    at: 353,
    stance: "for",
    cards: ["Mox Sapphire", "Mox Pearl", "Mox Jet", "Mox Ruby", "Mox Emerald"],
    say: "Il classe les Mox selon leur couleur : bleu et blanc devant, noir et rouge ensuite, vert en dernier. N’importe lequel reste un très bon départ.",
  },
  {
    source: "lsvTop50",
    at: 386,
    stance: "for",
    cards: ["Ancestral Recall"],
    say: "Très forte si le deck sait transformer des cartes en présence sur la table. Son défaut en premier choix : elle impose déjà une couleur.",
  },
  {
    source: "lsvTop50",
    at: 482,
    stance: "for",
    cards: ["Karakas"],
    say: "Pour lui, la meilleure carte hors Power : un terrain qui ne coûte rien, dans un jeu où les légendes se multiplient. Il songe même à la sortir de son cube.",
  },
  {
    source: "lsvTop50",
    at: 695,
    stance: "for",
    cards: ["Flash"],
    say: "Un premier choix qu’il aime : personne d’autre ne veut les grosses créatures à tricher, qui arrivent donc très tard.",
  },
  {
    source: "lsvTop50",
    at: 816,
    stance: "for",
    cards: ["White Plume Adventurer"],
    say: "La meilleure créature à initiative à ses yeux. Accélérée au deuxième tour, elle met certains adversaires dans une position impossible.",
  },
  {
    source: "lsvTop50",
    at: 917,
    stance: "for",
    cards: ["Tolarian Academy"],
    say: "La prendre d’entrée change tout : on construit le deck autour dès le premier choix, et chaque nouvel artefact la renforce.",
  },
  {
    source: "lsvTop50",
    at: 949,
    stance: "for",
    cards: ["The One Ring"],
    say: "Elle entre dans n’importe quel deck et ne ferme aucune porte. Il faut juste gagner vite, ou savoir s’en débarrasser.",
  },
  {
    source: "lsvTop50",
    at: 981,
    stance: "for",
    cards: ["Psychic Frog"],
    say: "Deux couleurs, mais il la prend tôt quand même. Ouverte au deuxième booster, elle mérite souvent un petit effort sur le mana.",
  },
  {
    source: "lsvTop50",
    at: 1027,
    stance: "for",
    cards: ["Orcish Bowmasters"],
    say: "Il la prend pour sa valeur immédiate, pas pour les combos : une petite créature tuée, deux corps sur la table.",
  },
  {
    source: "lsvTop50",
    at: 1056,
    stance: "for",
    cards: ["Forth Eorlingas!"],
    say: "Bonne au troisième tour, bonne au huitième. Si souple qu’il la splashe volontiers.",
  },
  {
    source: "lsvTop50",
    at: 1104,
    stance: "for",
    cards: ["Broadside Bombardiers"],
    say: "Encore plus forte qu’elle n’en a l’air. Il lui a fallu des dizaines de parties pour en mesurer le niveau.",
  },
  {
    source: "lsvTop50",
    at: 1182,
    stance: "for",
    cards: ["Force of Will"],
    say: "Il s’engage tôt dessus sans regret, et la joue même avec seulement quelques autres cartes bleues.",
  },
  {
    source: "lsvTop50",
    at: 1240,
    stance: "for",
    cards: ["Mana Vault"],
    say: "Nettement derrière le Power, mais très bonne en artefacts et en aggro. Il l’évite en contrôle.",
  },
  {
    source: "lsvTop50",
    at: 1267,
    stance: "depends",
    cards: ["Mana Drain"],
    say: "Dévastatrice quand elle passe. Son double bleu la rend pourtant difficile à lancer et assez facile à contourner.",
  },
  {
    source: "lsvTop50",
    at: 1294,
    stance: "for",
    cards: ["Thoughtseize"],
    say: "Un choix solide très tôt : elle a sa place en aggro, en contrôle, en combo et contre les combos.",
  },
  {
    source: "lsvTop50",
    at: 1302,
    stance: "depends",
    cards: ["Duress", "Inquisition of Kozilek"],
    say: "Le même rôle que Thoughtseize, un bon cran en dessous.",
  },
  {
    source: "lsvTop50",
    at: 1334,
    stance: "for",
    cards: ["Seasoned Dungeoneer"],
    say: "De loin la meilleure des créatures à initiative à quatre manas, parce que son attaque est très difficile à bloquer.",
  },
  {
    source: "lsvTop50",
    at: 1380,
    stance: "for",
    cards: ["Swords to Plowshares", "Dismember"],
    say: "Un cran au-dessus des autres removals, sans trop engager. Il compte tout de même les descendre un peu dans son prochain classement.",
  },
  {
    source: "lsvTop50",
    at: 1414,
    stance: "for",
    cards: ["Balance"],
    say: "Il l’adore, surtout en artefacts, et trouve qu’on la joue trop peu. Il la garde même dans un deck blanc plein de créatures.",
  },
  {
    source: "lsvTop50",
    at: 1477,
    stance: "for",
    cards: ["Reanimate"],
    say: "Le deck Reanimator ne l’emballe plus vraiment, mais la carte va partout : ramener une petite créature utile suffit.",
  },
  {
    source: "lsvTop50",
    at: 1514,
    stance: "depends",
    cards: ["Demonic Tutor"],
    say: "Meilleure au deuxième ou au troisième booster, quand on sait quoi chercher. Dans un deck noir de milieu de partie, elle l’impressionne peu.",
  },
  {
    source: "lsvTop50",
    at: 1694,
    stance: "for",
    cards: ["Skullclamp"],
    say: "Elle grimpe dans son classement. Deux ou trois cartes qui créent des jetons suffisent, le reste du deck peut être ordinaire.",
  },
  {
    source: "lsvTop50",
    at: 1772,
    stance: "for",
    cards: ["Tamiyo, Inquisitive Student"],
    say: "Posée au premier tour, il faut la tuer tout de suite. Elle demande surtout un deck très bleu.",
  },
  {
    source: "lsvTop50",
    at: 1829,
    stance: "for",
    cards: COUNTERSPELLS,
    say: "Pas le premier choix le plus excitant, mais il est ravi d’en voir un vers le cinquième : les contresorts répondent à tous les decks.",
  },
  {
    source: "lsvTop50",
    at: 1867,
    stance: "for",
    cards: FETCH_LANDS,
    say: "Il compare un fetchland en premier choix à une bonne commune en draft classique : personne n’en rêve, mais le deck y gagne à coup sûr.",
  },
  {
    source: "lsvTop50",
    at: 1931,
    stance: "for",
    cards: ["Lutri, the Spellchaser"],
    say: "Une carte de plus en main, presque gratuite, que le bleu et le rouge peuvent aussi exiler pour leurs sorts gratuits. Il la prend plus haut qu’avant.",
  },
  {
    source: "lsvTop50",
    at: 1962,
    stance: "for",
    cards: ["Force of Negation"],
    say: "Bien en dessous de Force of Will, mais stopper un combo pour zéro mana peut renverser tout un match.",
  },
  {
    source: "lsvTop50",
    at: 1987,
    stance: "for",
    cards: ["Parallax Wave"],
    say: "Une grande carte blanche, meilleure encore dans un deck agressif. Il préfère juste ne pas empiler trop tôt les cartes à quatre manas.",
  },
  {
    source: "lsvTop50",
    at: 2034,
    stance: "depends",
    cards: ["Caves of Chaos Adventurer", "Undermountain Adventurer"],
    say: "Posée quand on mène, elle gagne la partie. Posée quand on subit, elle peut se retourner contre vous.",
  },
  {
    source: "lsvTop50",
    at: 2050,
    stance: "for",
    cards: ["Animate Dead"],
    say: "Nettement derrière Reanimate : plus chère, et vulnérable aux effets qui détruisent les enchantements. Il la joue quand même volontiers partout.",
  },
  {
    source: "lsvTop50",
    at: 2074,
    stance: "for",
    cards: ["Pyrogoyf"],
    say: "Aucun effort à fournir : elle entre dans tous les decks rouges, tue quelque chose et garde un gros corps.",
  },
  {
    source: "lsvTop50",
    at: 2098,
    stance: "for",
    cards: ["Phlage, Titan of Fire's Fury"],
    say: "Il la monte à chaque classement. Certains decks n’ont tout simplement pas de réponse à son retour.",
  },
  {
    source: "lsvTop50",
    at: 2125,
    stance: "depends",
    cards: ["Strip Mine"],
    say: "Au bord de son top 50. La clé : ne pas la gâcher au premier tour, mais l’utiliser le tour où l’on pose aussi une menace.",
  },
  {
    source: "lsvTop50",
    at: 2205,
    stance: "for",
    cards: ["Minsc & Boo, Timeless Heroes"],
    say: "Très forte, dans une paire de couleurs où il n’aime pas s’enfermer. Il la splashe donc souvent.",
  },
  {
    source: "lsvTop50",
    at: 2221,
    stance: "for",
    cards: ["Ajani, Nacatl Pariah"],
    say: "Bonne dans n’importe quel deck blanc, encore meilleure avec du rouge et de quoi sacrifier le chat.",
  },
  {
    source: "lsvTop50",
    at: 2240,
    stance: "for",
    cards: ["Solitude"],
    say: "Il suffit d’avoir assez de cartes blanches. Elle répond à une menace sans mana, et reste excellente à plein tarif.",
  },
  {
    source: "lsvTop50",
    at: 2257,
    stance: "for",
    cards: ["Phelia, Exuberant Shepherd"],
    say: "Elle a encore de la marge pour monter. Elle gêne les jetons et réutilise vos effets d’arrivée : il se sent toujours obligé d’y répondre.",
  },
  {
    source: "lsvTop50",
    at: 2281,
    stance: "depends",
    cards: ["Entomb"],
    say: "La meilleure carte du deck Reanimator, et un choix perdu si vous n’y arrivez pas.",
  },
  {
    source: "lsvWashed",
    at: 37,
    stance: "against",
    cards: ["Jace, the Mind Sculptor"],
    say: "L’ancienne star ne fait plus assez pour quatre manas. Il la voit passer dans les tout derniers choix.",
  },
  {
    source: "lsvWashed",
    at: 104,
    stance: "against",
    cards: ["Upheaval"],
    say: "Elle gagne surtout des parties déjà gagnées. Sans énormément de mana, il la laisse.",
  },
  {
    source: "lsvWashed",
    at: 290,
    stance: "against",
    cards: ["Fastbond"],
    say: "Amusante, mais il pense qu’elle fait perdre plus de parties qu’elle n’en gagne, et qu’elle n’a peut-être jamais été bonne.",
  },
  {
    source: "lsvWashed",
    at: 450,
    stance: "against",
    cards: ["Underworld Breach", "Brain Freeze"],
    say: "Son combo fétiche, et pourtant sa numéro un des cartes dépassées : trop de pièces inutiles seules. À tenter tard, pas en premier choix.",
  },
  {
    source: "lsvList",
    stance: "against",
    cards: ["Ragavan, Nimble Pilferer"],
    say: "Superbe au premier tour, faible ensuite, et elle engage dans le rouge, la couleur qu’il aime le moins. Il la laisse passer sans remords.",
  },
  {
    source: "lsvList",
    stance: "depends",
    cards: ["Library of Alexandria"],
    say: "Trop lente pour un premier choix dans un cube rapide. Avec beaucoup d’accélération et d’interaction, elle redevient excellente.",
  },
  {
    source: "lsvList",
    stance: "against",
    cards: ["Umezawa's Jitte"],
    say: "Pour lui, une carte de réserve contre l’aggro, plus un choix de début de draft.",
  },
  {
    source: "lsvList",
    stance: "against",
    cards: ["Emrakul, the Aeons Torn"],
    say: "Il ne la prend plus tôt : trop peu des meilleures façons de tricher fonctionnent avec elle.",
  },
  {
    source: "lsvList",
    stance: "against",
    cards: ["Hullbreacher"],
    say: "Sans effet qui fait repiocher sept cartes, elle n’en fait pas assez. Bonne dans le bon deck, moins qu’avant.",
  },
  {
    source: "lsvList",
    stance: "for",
    cards: ["Snuff Out", "Pyrokinesis"],
    say: "Des removals gratuits qui traînent trop longtemps dans les boosters. Il préfère nettement Snuff Out.",
  },
  {
    source: "lsvList",
    stance: "for",
    cards: [
      "Lórien Revealed",
      "Troll of Khazad-dûm",
      "Generous Ent",
      "Oliphaunt",
      "Eagles of the North",
    ],
    say: "Un terrain quand il en manque un, un sort plus tard : il les prend haut alors qu’elles circulent encore tard.",
  },
  {
    source: "lsvList",
    stance: "for",
    cards: ["Deep-Cavern Bat"],
    say: "Une des meilleures façons de voir la main adverse. Il est content de la prendre tôt.",
  },
  {
    source: "lsvList",
    stance: "for",
    cards: ["Tishana's Tidebinder"],
    say: "Son secret : elle passe bien trop tard alors qu’elle sert en contrôle, en tempo et même en combo.",
  },
  {
    source: "lsvList",
    stance: "for",
    cards: ["Once Upon a Time"],
    say: "À ses yeux, une des cartes les plus sous-estimées du vert : elle rend le deck beaucoup plus régulier.",
  },

  // Andrea Mengucci
  {
    source: "menguTour",
    at: 42,
    stance: "for",
    cards: ["Oath of Druids", "Show and Tell"],
    say: "Son plaisir en cube : faire des choses injustes, et poser une créature énorme bien avant l’heure.",
  },
  {
    source: "menguTour",
    at: 219,
    stance: "for",
    cards: ["Jacked Rabbit", "Pre-War Formalwear"],
    say: "Deux nouveautés blanches qui l’ont surpris en gagnant des parties, dans un deck blanc qu’il drafte souvent.",
  },
  {
    source: "menguTour",
    at: 268,
    stance: "for",
    cards: ["Splinter Twin", "Kiki-Jiki, Mirror Breaker", "Deceiver Exarch", "Pestermite"],
    say: "Un seul exemplaire de chaque, mais un deck de quarante cartes : réunir le combo n’est pas si difficile.",
  },
  {
    source: "menguTour",
    at: 301,
    stance: "for",
    cards: ["Broadside Bombardiers", "Death-Greeter's Champion"],
    say: "Des cartes pensées pour Commander qui prennent le dessus dans le rouge du cube.",
  },
  {
    source: "menguTour",
    at: 373,
    stance: "for",
    cards: ["Hullbreacher"],
    say: "Avec une carte qui fait repiocher sept cartes, il considère la partie presque terminée.",
  },
  {
    source: "menguTour",
    at: 468,
    stance: "for",
    cards: SURVEIL_LANDS,
    say: "Il les trouve si bons qu’il en joue même sans avoir besoin des deux couleurs, d’autant qu’un fetchland peut les chercher.",
  },
  {
    source: "menguAggro",
    stance: "for",
    cards: DUAL_LANDS,
    say: "Une bonne menace se remplace, pas un terrain double de vos couleurs. En aggro à deux couleurs, il le prend d’abord.",
  },
  {
    source: "menguAggro",
    stance: "for",
    cards: ["Chrome Mox", "Mox Diamond"],
    say: "Même hors Vintage, il les prend très souvent en aggro : finir vite passe avant tout.",
  },
  {
    source: "menguAggro",
    stance: "for",
    cards: ["Armageddon", "Fiery Confluence"],
    say: "D’autres decks les veulent aussi : en aggro, il les prend avant les cartes que lui seul jouera.",
  },
  {
    source: "menguAggro",
    stance: "for",
    cards: ["Jace, the Mind Sculptor"],
    say: "En 2020, il la comptait parmi les plus fortes du cube, au point d’élargir son mana pour elle.",
  },
  {
    source: "menguRamp",
    stance: "for",
    cards: ["Natural Order"],
    say: "Une des rares cartes qui lui donnent envie de vert. Une fois prise, il monte les elfes et les tuteurs.",
  },
  {
    source: "menguRamp",
    stance: "for",
    cards: ["Oko, Thief of Crowns"],
    say: "Une des plus puissantes du cube, à accélérer dès le premier tour.",
  },
  {
    source: "menguRamp",
    stance: "for",
    cards: ["Reclamation Sage", "Acidic Slime", "Manglehorn"],
    say: "Presque tous les decks ont des artefacts : en détruire un tout en posant une créature a beaucoup de valeur pour lui.",
  },
  {
    source: "menguRamp",
    stance: "for",
    cards: ["Sword of Feast and Famine"],
    say: "Son épée préférée en vert : n’importe quel petit elfe devient un bon porteur.",
  },
  {
    source: "menguRamp",
    stance: "for",
    cards: ["Llanowar Elves", "Elvish Mystic", "Fyndhorn Elves"],
    say: "Il en veut quatre ou cinq dans une rampe : assez pour en avoir au départ, sans en piocher toute la partie.",
  },
  {
    source: "menguRamp",
    stance: "for",
    cards: ["Mana Leak", "Counterspell", "Remand", "Miscalculation"],
    say: "Sa règle dans son cube : ne pas laisser passer un contresort, car il y en a peu.",
  },
  {
    source: "menguUpdate",
    stance: "for",
    cards: ["Ragavan, Nimble Pilferer"],
    say: "À sa sortie, en 2021, il en faisait la meilleure créature à un mana de son cube.",
  },
  {
    source: "menguUpdate",
    stance: "for",
    cards: ["Archon of Cruelty", "Persist"],
    say: "Un vrai renfort pour Reanimator, l’un comme cible, l’autre comme sort. Il aime ramener de grosses créatures non légendaires.",
  },
  {
    source: "menguUpdate",
    stance: "for",
    cards: ["Damn"],
    say: "Deux cartes en une : il l’apprécie autant comme removal en noir que comme balayage en blanc.",
  },
  {
    source: "menguUpdate",
    stance: "depends",
    cards: ["Esper Sentinel"],
    say: "À associer à des équipements. Il se demandait si son petit corps suffirait.",
  },

  // Gabriel Nassif
  {
    source: "nassifGreen",
    at: 94,
    stance: "for",
    cards: [
      "Palace Jailer",
      "Forth Eorlingas!",
      "Queen Marchesa",
      "Thorn of the Black Rose",
      "Fall from Favor",
      "Emberwilde Captain",
      "Custodi Lich",
    ],
    say: "Pour lui, toute carte qui donne le monarque est presque imbattable en cube.",
  },
  {
    source: "nassifGreen",
    at: 226,
    stance: "for",
    cards: ["Craterhoof Behemoth", "Gaea's Cradle", "Finale of Devastation"],
    say: "Ses trois cartes clés du mono-vert, dans cet ordre : Craterhoof, Cradle, puis Finale.",
  },
  {
    source: "nassifGreen",
    at: 276,
    stance: "for",
    cards: ["Channel"],
    say: "Énorme dans un deck vert, à condition d’avoir de quoi dépenser tout ce mana.",
  },
  {
    source: "nassifGreen",
    at: 383,
    stance: "for",
    cards: ["Reclamation Sage"],
    say: "Il la prend devant Ugin dans son deck vert : à ce prix-là, l’effet est plus difficile à remplacer.",
  },
  {
    source: "nassifGreen",
    at: 455,
    stance: "for",
    cards: ["Turntimber Symbiosis"],
    say: "Un effet qu’aucune autre carte ne remplace vraiment. C’est ce qui décide son choix.",
  },
  {
    source: "nassifGreen",
    at: 588,
    stance: "against",
    cards: ["Hexdrinker", "Lotus Cobra"],
    say: "Ni l’une ni l’autre ne l’enthousiasme. Hexdrinker absorbe bien le mana, mais ce n’est pas ce que cherche une rampe.",
  },
  {
    source: "nassifWhite",
    at: 450,
    stance: "for",
    cards: ["Flickerwisp"],
    say: "Son grand regret du draft : l’avoir laissée passer en se laissant tenter par Storm.",
  },
  {
    source: "nassifWhite",
    at: 868,
    stance: "against",
    cards: ["Upheaval"],
    say: "Même avec un combo sous la main, il refuse de jouer une carte faible dans son deck pour en rendre une autre meilleure.",
  },
  {
    source: "nassifElves",
    at: 916,
    stance: "for",
    cards: ["Sword of Fire and Ice"],
    say: "Sans doute la meilleure des épées à ses yeux, très à l’aise au milieu des elfes.",
  },
  {
    source: "nassifElves",
    at: 906,
    stance: "against",
    cards: ["Primal Command"],
    say: "Il la trouve trop faible la plupart du temps.",
  },
  {
    source: "nassifElves",
    at: 1695,
    stance: "depends",
    cards: ["Fastbond"],
    say: "Une carte à très forte variance : superbe ou inutile selon la main.",
  },

  // Jean-Emmanuel Depraz
  {
    source: "deprazPowered",
    at: 1290,
    stance: "depends",
    cards: ["Chrome Mox"],
    say: "Correcte, mais à ne surtout pas confondre avec un Mox du Power Nine.",
  },
  {
    source: "deprazPowered",
    at: 1328,
    stance: "depends",
    cards: ["Vivi Ornitier"],
    say: "La carte la plus amusante du booster, pas forcément le bon choix : il doute que l’archétype bleu-rouge soit assez fourni.",
  },
  {
    source: "deprazPowered",
    at: 1390,
    stance: "for",
    cards: ["Force of Negation", "Force of Will"],
    say: "Son assurance contre les départs injouables. Il place Force of Will clairement au-dessus.",
  },
  {
    source: "deprazPowered",
    at: 1459,
    stance: "for",
    cards: ["Thoughtseize", "Emperor of Bones"],
    say: "Entre les deux, il finit par prendre Thoughtseize : difficile à remplacer, et elle protège des départs trop forts.",
  },
  {
    source: "deprazPowered",
    at: 1540,
    stance: "against",
    cards: ["Dark Confidant"],
    say: "Plus assez forte à côté de Parallax Wave, qu’il lui préfère ici.",
  },
  {
    source: "deprazPowered",
    at: 1540,
    stance: "for",
    cards: ["Parallax Wave"],
    say: "Il la prend devant Dark Confidant, et pense déjà à l’associer aux créatures qui font clignoter.",
  },
  {
    source: "deprazPowered",
    at: 1594,
    stance: "for",
    cards: TRIOMES,
    say: "Il renonce à de bonnes cartes blanches pour un triome : pouvoir jouer ses trois couleurs est le choix raisonnable.",
  },
  {
    source: "deprazPowered",
    at: 1663,
    stance: "against",
    cards: ["Figure of Destiny"],
    say: "Elle ne l’attire plus beaucoup aujourd’hui.",
  },
  {
    source: "deprazPowered",
    at: 1671,
    stance: "depends",
    cards: ["Duress"],
    say: "Il la laisse pour un terrain : avec Thoughtseize déjà en poche, l’écart entre les deux est trop grand.",
  },
  {
    source: "deprazPowered",
    at: 1698,
    stance: "for",
    cards: ["Karakas"],
    say: "D’une puissance absurde pour un simple terrain.",
  },
  {
    source: "deprazPowered",
    at: 1735,
    stance: "for",
    cards: ["Screaming Nemesis"],
    say: "Une carte redoutable, encore meilleure quand on peut la blesser soi-même.",
  },
  {
    source: "deprazPowered",
    at: 1982,
    stance: "depends",
    cards: ["Strip Mine"],
    say: "Puissante, mais elle ne donne pas de couleur : dans un deck à trois couleurs, ça se paie.",
  },
  {
    source: "deprazPowered",
    at: 2152,
    stance: "for",
    cards: ["Generous Plunderer"],
    say: "Elle accélère, elle corrige les couleurs, et elle punit les artefacts que tout le monde joue en cube.",
  },
  {
    source: "deprazPowered",
    at: 2243,
    stance: "for",
    cards: ["Kolaghan's Command"],
    say: "Vraiment forte ici : elle casse un artefact, et le format en est rempli.",
  },

  // Principles, for packs nobody has talked about
  {
    source: "nassifWhite",
    at: 868,
    stance: null,
    cards: [],
    say: "Éviter les cartes faibles qui ne servent qu’à en améliorer une autre : chaque carte doit se défendre seule.",
  },
  {
    source: "menguAggro",
    stance: null,
    cards: [],
    say: "À deux couleurs, viser dix ou onze sources de chacune. D’où l’intérêt de prendre les terrains doubles tôt.",
  },
  {
    source: "lsvTop50",
    at: 1997,
    stance: null,
    cards: [],
    say: "Même très fortes, les cartes à quatre manas ne sont pas ce qu’il aime accumuler dès les premiers choix.",
  },
  {
    source: "deprazPowered",
    at: 1594,
    stance: null,
    cards: [],
    say: "Quand plusieurs bonnes cartes se valent, le terrain qui permet de toutes les jouer est souvent le choix raisonnable.",
  },
];

const frontName = (name) => name.split(" // ")[0];

/** Every voice about a card, most recent first. */
export function voicesFor(cardName) {
  const name = frontName(cardName);
  return PRO_VOICES.filter(({ cards }) => cards.includes(name)).sort((left, right) =>
    PRO_SOURCES[right.source].date.localeCompare(PRO_SOURCES[left.source].date),
  );
}

/**
 * Voices about a pack, for card names given in order of interest. Each card speaks once
 * before any speaks twice, and one voice about several cards of the pack is heard once.
 */
export function voicesForPack(cardNames) {
  const queues = cardNames.map((name) => ({ name, voices: voicesFor(name) }));
  const heard = new Set();
  const result = [];
  for (let round = 0; queues.some(({ voices }) => voices.length > round); round += 1) {
    for (const { name, voices } of queues) {
      const voice = voices[round];
      if (!voice || heard.has(voice)) continue;
      heard.add(voice);
      result.push({ name, voice });
    }
  }
  return result;
}

/** A drafting principle, the same all day for the same key. */
export function principleFor(key) {
  const principles = PRO_VOICES.filter(({ cards }) => cards.length === 0);
  let sum = 0;
  for (const character of key) sum += character.codePointAt(0);
  return principles[sum % principles.length];
}

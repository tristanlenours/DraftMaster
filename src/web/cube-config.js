// Static configuration and editorial content for the community cubes.

export const CUBE_KEYS = {
  NICO: "nico_candyshop",
  HUGUES: "hugues_pauper",
  TITOU: "titou_tribal",
  CEDRIC: "cedric_cube",
  PAPAYOU: "papayou_cube",
  TITOU_PEASANT: "titou_arena_peasant_plus",
};

export const CUBE_CONFIGS = {
  [CUBE_KEYS.NICO]: {
    key: CUBE_KEYS.NICO,
    name: "Nico's Vintage Candyshop Cube",
    author: "Nico (@Fedor007)",
    metaPath: "/data/cubes/nico_candyshop/cube-meta.json",
  },
  [CUBE_KEYS.HUGUES]: {
    key: CUBE_KEYS.HUGUES,
    name: "Huge's Pauper Cube",
    author: "Huge / Hugues",
    metaPath: "/data/cubes/hugues_pauper/cube-meta.json",
  },
  [CUBE_KEYS.TITOU]: {
    key: CUBE_KEYS.TITOU,
    name: "Titou's Tribal & Chromatic Cube",
    author: "Tristan (@eltitou007)",
    metaPath: "/data/cubes/titou_tribal/cube-meta.json",
  },
  [CUBE_KEYS.CEDRIC]: {
    key: CUBE_KEYS.CEDRIC,
    name: "Cédric's High-Power Cube",
    author: "Cédric (@Strobinellus)",
    metaPath: "/data/cubes/cedric_cube/cube-meta.json",
  },
  [CUBE_KEYS.PAPAYOU]: {
    key: CUBE_KEYS.PAPAYOU,
    name: "Papayou Cube",
    author: "Papayou",
    metaPath: "/data/cubes/papayou_cube/cube-meta.json",
    publishedPrints: true,
  },
  [CUBE_KEYS.TITOU_PEASANT]: {
    key: CUBE_KEYS.TITOU_PEASANT,
    name: "Titou's Arena Peasant Plus Cube",
    author: "Tristan (@eltitou007) / Jank Diver",
    metaPath: "/data/cubes/titou_arena_peasant_plus/cube-meta.json",
  },
};

export const CUBE_FORMAT_DETAILS = {
  [CUBE_KEYS.TITOU]: {
    name: "Titou's Master Guild Challenge®",
    inventedYear: 2016,
    description:
      "Format hybride scellé & draft inventé par Titou pour créer des decks d'un niveau de puissance et d'une fluidité proches du format Construit.",
    phases: [
      {
        phaseNumber: 1,
        title: "La Sélection Secrète de Guilde",
        description:
          "Chaque joueur note secrètement sa guilde de prédilection (combinaison de 2 couleurs). Les choix sont révélés simultanément. En cas de conflit (plusieurs joueurs sur la même guilde), un jet de dé départage les joueurs ; les perdants choisissent une guilde restante.",
      },
      {
        phaseNumber: 2,
        title: "La Distribution (Base Scellée 60 cartes)",
        description:
          "Chaque joueur reçoit son 'Guild Kit' tribal formant le cœur de son pool de 60 cartes : 14 cartes de guilde (dont 5 bilands/terrains), 15 cartes de la couleur primaire, 15 cartes de la couleur secondaire, et 6 cartes incolores/artéfacts.",
      },
      {
        phaseNumber: 3,
        title: "Le Draft de Précision (Packs de 5)",
        description:
          "10 cartes supplémentaires sont draftées sous forme de 2 packs de 5 cartes pour ajuster la curve et les réponses. Mécanique de rattrapage : les joueurs ayant perdu le jet de dé en phase 1 ont priorité. Option Tricolore : possibilité d'échanger un pack contre un pack tricolore dédié (Dragons, Vampires Mardu, etc.).",
      },
    ],
  },
};

export const CUBE_STRATEGIC_ADVICE = {
  [CUBE_KEYS.NICO]: {
    title: "Présentation du Cube & Conseils Stratégiques",
    subtitle:
      "Powered Vintage 730 cartes • Le summum de la puissance, du Fast Mana et des combos en un tour",
    presentation:
      "Le Nico's Vintage Candyshop Cube rassemble 730 cartes parmi les plus explosives de toute l'histoire de Magic : Power 9 complet (Black Lotus, 5 Moxen, Time Walk, Ancestral Recall, Timetwister), Sol Ring, Mana Crypt, Library of Alexandria, Bazaar of Baghdad et une dizaine de combos létales dès les tours 1 à 3 (Underworld Breach, Tinker, Réanimator, Sneak & Show, Flash, Hullbreacher + Roue, Twin/Kiki, Dark Depths). L'objectif n'est pas de jouer « juste » : chaque deck doit soit briser les règles du tempo ou du coût de mana, soit empêcher l'adversaire de le faire grâce à des interactions gratuites ou à 1 mana.",
    keyFacts: [
      {
        label: "Taille du Cube",
        value:
          "730 cartes (~50 % ouvert par draft à 8 : privilégiez les synergies modulaires aux combos rigides)",
      },
      {
        label: "Niveau de Puissance",
        value: "Powered Vintage (Power 9 complet + Fast Mana absolu)",
      },
      {
        label: "Tour Pivot",
        value: "T2 (Fenêtre critique T1-T3 : la partie bascule ou se verrouille dès le tour 2)",
      },
      {
        label: "Fixation de Mana",
        value: "10 Fetchlands + 10 Vrais Duals originaux + Fast Mana omniprésent",
      },
    ],
    rulesOfDraft: [
      {
        icon: "💎",
        title: "La Hiérarchie P1P1 : Power 9, Fast Mana & Tuteurs",
        description:
          "Black Lotus, Sol Ring, Mana Crypt, Time Walk, Ancestral Recall et les Moxen passent avant presque tout : le fast mana entre dans 100 % des decks et vous laisse ouvert. Demonic Tutor, Vampiric Tutor et Tinker arrivent juste derrière.",
      },
      {
        icon: "🛡️",
        title: "L'Impératif de l'Interaction à 0–1 Mana",
        description:
          "Face à Griselbrand T1 ou Underworld Breach T2, un contre à 3 manas est souvent trop lent. Priorisez Force of Will, Force of Negation, Daze, Thoughtseize, Swords to Plowshares, Lightning Bolt et Containment Priest.",
      },
      {
        icon: "⚡",
        title: "Fetchlands & Vrais Duals pour Splashez Sans Douleur",
        description:
          "Sécurisez 4 à 6 terrains dégagés dès les packs 1 et 2. Les Fetchlands fixent 3–4 couleurs sans perdre de tempo et nourrissent en prime Underworld Breach, Deathrite Shaman et Crucible of Worlds.",
      },
      {
        icon: "🧩",
        title: "Redondance avant Fragilité (Format 730 Cartes)",
        description:
          "Seules 360 cartes sur 730 sont ouvertes à 8 joueurs. Évitez de miser sur une paire unique introuvable : combinez des modules qui se croisent (ex. Réanimator + Sneak/Show, ou Boros Aggro + Blink/Containment Priest).",
      },
    ],
    keyPackages: [
      {
        category: "Power 9 & Accélération",
        name: "Fast Mana & Avance de Tempo",
        description:
          "Jouer 2 tours d'avance dès le T1 pour poser un planeswalker, un lock ou une combo avant que l'adversaire n'ait son second terrain.",
        cards: [
          "Black Lotus",
          "Sol Ring",
          "Mana Crypt",
          "Time Walk",
          "Ancestral Recall",
          "Mox Sapphire",
        ],
      },
      {
        category: "Combo / Ramp",
        name: "Tinker & Colosses Mécaniques",
        description:
          "Sacrifier un caillou à 0–2 manas pour aller chercher Blightsteel Colossus, Bolas's Citadel ou Portal to Phyrexia dès le tour 2.",
        cards: [
          "Tinker",
          "Blightsteel Colossus",
          "Bolas's Citadel",
          "Portal to Phyrexia",
          "Urza, Lord High Artificer",
          "Tolarian Academy",
        ],
      },
      {
        category: "Combo Cimetière",
        name: "Reanimator Foudroyant",
        description:
          "Enterrer un monstre mythique au T1 (Entomb, Faithless Looting, Psychic Frog) puis le ramener pour 1–2 manas avec protection.",
        cards: [
          "Entomb",
          "Reanimate",
          "Animate Dead",
          "Griselbrand",
          "Archon of Cruelty",
          "Atraxa, Grand Unifier",
        ],
      },
      {
        category: "Triche de Créatures",
        name: "Sneak Attack, Show and Tell & Flash",
        description:
          "Contourner le coût de mana depuis la main : Sneak Attack donne la célérité, Flash déclenche les effets d'arrivée/mort (Worldspine Wurm, Vaultborn Tyrant, Atraxa) pour 2 manas en éphémère.",
        cards: [
          "Sneak Attack",
          "Show and Tell",
          "Through the Breach",
          "Flash",
          "Oath of Druids",
          "Emrakul, the Aeons Torn",
        ],
      },
      {
        category: "Combo Storm",
        name: "Underworld Breach & Storm",
        description:
          "Recycler rituels, artefacts à 0 mana et cantrips depuis le cimetière pour conclure avec Brain Freeze ou Tendrils of Agony.",
        cards: [
          "Underworld Breach",
          "Lion's Eye Diamond",
          "Brain Freeze",
          "Tendrils of Agony",
          "Lotus Petal",
          "Yawgmoth's Will",
        ],
      },
    ],
    signatureCombos: [
      {
        name: "Hullbreacher / Narset + Roue (Timetwister, Wheel of Fortune)",
        category: "Lock / Combo",
        difficulty: "Modulaire",
        howItWorks:
          "Lancez Hullbreacher avec le Flash en réponse à une roue (ou posez Narset, Parter of Veils / Leovold avant votre propre Timetwister, Wheel of Fortune, Time Spiral ou Echo of Eons). L'adversaire défausse toute sa main et ne pioche rien (ou 1 carte), tandis que vous repartez avec 7 nouvelles cartes — et 7 Trésors avec Hullbreacher pour plier la partie dans le même tour.",
        cards: [
          "Hullbreacher",
          "Narset, Parter of Veils",
          "Leovold, Emissary of Trest",
          "Timetwister",
          "Wheel of Fortune",
          "Echo of Eons",
        ],
        kryptonites: {
          summary:
            "Contrer la roue ou tuer Hullbreacher en réponse avec un éphémère gratuit ou à 1 mana avant la résolution de la roue.",
          cards: ["Force of Will", "Force of Negation", "Swords to Plowshares", "Lightning Bolt"],
        },
      },
      {
        name: "Containment Priest + Phelia / Flickerwisp (Exil Définitif + Anti-Triche)",
        category: "Anti-Triche + Blink",
        difficulty: "Facile à assembler",
        howItWorks:
          "Containment Priest punit d'abord toute la triche du cube (Reanimate, Sneak Attack, Show and Tell, Flash, Oath of Druids, Natural Order) grâce à son Flash : lancé en réponse, il exile le monstre définitivement. En plus, associé à Phelia, Exuberant Shepherd ou Flickerwisp ciblant une créature adverse, celle-ci tente de revenir sans avoir été lancée… et reste exilée pour toujours !",
        cards: ["Containment Priest", "Phelia, Exuberant Shepherd", "Flickerwisp"],
        kryptonites: {
          summary:
            "Un removal instantané à 1 mana sur Containment Priest avant l'étape de fin ou avant de lancer le sort de réanimation.",
          cards: ["Lightning Bolt", "Swords to Plowshares", "Snuff Out", "Fury"],
        },
      },
      {
        name: "Ocelot Pride + Ajani, Nacatl Pariah + Guide of Souls (Moteur Boros)",
        category: "Synergie Clé Aggro",
        difficulty: "Facile à assembler",
        howItWorks:
          "Ocelot Pride (lien de vie T1) gagne des PV dès l'attaque et recrée à chaque fin de tour une copie de tous les jetons créés ce tour-ci — dont le Chat 2/1 d'Ajani, Nacatl Pariah ! Dès qu'un Chat meurt, Ajani se transforme en planeswalker rouge : en Boros, contrôler un autre permanent rouge booste son 0 pour infliger des blessures égales à votre nombre de créatures. Guide of Souls alimente le gain de PV dès l'arrivée de chaque créature.",
        cards: ["Ocelot Pride", "Ajani, Nacatl Pariah", "Guide of Souls", "Goblin Bombardment"],
        kryptonites: {
          summary:
            "Les sweepers à bas coût et les removals multi-cibles qui rasent les créatures à 1–2 d'endurance avant la transformation d'Ajani ou l'Ascension.",
          cards: ["Toxic Deluge", "Fury", "Orcish Bowmasters", "Wrath of God"],
        },
      },
      {
        name: "Underworld Breach + Lion's Eye Diamond + Brain Freeze",
        category: "Combo Infini",
        difficulty: "Combo 3 cartes (tuteurable)",
        howItWorks:
          "Avec Underworld Breach en jeu, sacrifiez Lion's Eye Diamond pour {U}{U}{U}, puis rejouez Brain Freeze en vous meulant vous-même pour remplir le cimetière. Répétez la boucle (chaque LED coûte 3 cartes exilées, Brain Freeze en meule de plus en plus grâce au Storm) jusqu'à meuler intégralement la bibliothèque adverse — ou gagner avec Thassa's Oracle.",
        cards: ["Underworld Breach", "Lion's Eye Diamond", "Brain Freeze", "Thassa's Oracle"],
        kryptonites: {
          summary:
            "La hate de cimetière, les contres gratuits et la taxation de sorts cassent la boucle immédiatement.",
          cards: [
            "Dauthi Voidwalker",
            "Endurance",
            "Relic of Progenitus",
            "Force of Negation",
            "Thalia, Guardian of Thraben",
          ],
        },
      },
      {
        name: "Thopter Foundry + Sword of the Meek (+ Urza, Lord High Artificer)",
        category: "Combo Infini",
        difficulty: "Combo 2–3 cartes",
        howItWorks:
          "Sacrifiez Sword of the Meek à Thopter Foundry pour {1} : vous gagnez 1 PV et créez un Thopter 1/1, qui ramène immédiatement Sword of the Meek du cimetière équipé dessus ! Chaque mana génère donc 1 Thopter + 1 PV. Ajoutez Urza, Lord High Artificer pour engager chaque Thopter/Épée pour {U} : mana infini, PV infinis et armée infinie.",
        cards: ["Thopter Foundry", "Sword of the Meek", "Urza, Lord High Artificer"],
        kryptonites: {
          summary:
            "Casser l'un des deux artefacts, voler la pièce avec Dack Fayden ou exiler le cimetière bloque la boucle.",
          cards: ["Boseiju, Who Endures", "Dack Fayden", "Dauthi Voidwalker", "Clarion Conqueror"],
        },
      },
      {
        name: "Displacer Kitten + Teferi, Time Raveler + Artefact à 0 Mana",
        category: "Combo Infini",
        difficulty: "Combo 3 cartes",
        howItWorks:
          "Avec Displacer Kitten et Teferi, Time Raveler en jeu, remontez votre Mox, Lotus Petal ou Sol Ring avec le -3 de Teferi (en piochant une carte). Relancez l'artefact à 0 mana : le déclencheur de Displacer Kitten blink Teferi, qui revient neuf et remonte l'artefact à nouveau ! Vous piochez tout votre deck et générez du mana infini sous la protection statique de Teferi.",
        cards: ["Displacer Kitten", "Teferi, Time Raveler", "Lotus Petal", "Mox Opal", "Sol Ring"],
        kryptonites: {
          summary:
            "Tuer Displacer Kitten avant la résolution de Teferi ou taxer les sorts non-créature pour briser la boucle gratuite.",
          cards: [
            "Swords to Plowshares",
            "Lightning Bolt",
            "Thalia, Guardian of Thraben",
            "Force of Will",
          ],
        },
      },
      {
        name: "Witherbloom Apprentice + Chain of Smog",
        category: "Combo Infini",
        difficulty: "Combo 2 cartes (4 manas)",
        howItWorks:
          "Posez Witherbloom Apprentice (ou Sedgemoor Witch pour des jetons infinis), puis lancez Chain of Smog en vous ciblant VOUS-MÊME. À chaque résolution, choisissez de copier Chain of Smog sur vous-même (même avec 0 carte en main !) : chaque copie déclenche Sorcellerie (Magecraft) et draine l'adversaire de 1 PV jusqu'à la mort dès le tour 3–4.",
        cards: ["Witherbloom Apprentice", "Chain of Smog", "Sedgemoor Witch"],
        kryptonites: {
          summary:
            "Attendez que l'adversaire se défausse de toute sa main sur la première copie, puis tuez Witherbloom Apprentice en réponse : il reste sans main ni combo !",
          cards: ["Swords to Plowshares", "Lightning Bolt", "Bitter Triumph", "Force of Will"],
        },
      },
      {
        name: "Fastbond + Crucible of Worlds + Strip Mine / Zuran Orb",
        category: "Lock / Combo Infini",
        difficulty: "Modulaire",
        howItWorks:
          "Crucible of Worlds (ou Wrenn and Six / Icetill Explorer) + Strip Mine détruit un terrain adverse chaque tour jusqu'au verrou total. Ajoutez Fastbond + Zuran Orb : jouez un terrain, sacrifiez-le pour gagner 2 PV (ce qui rembourse le 1 PV de Fastbond), rejouez-le depuis le cimetière — mana infini et points de vie infinis dès le tour 2 !",
        cards: ["Fastbond", "Crucible of Worlds", "Strip Mine", "Zuran Orb", "Wrenn and Six"],
        kryptonites: {
          summary:
            "Détruire Crucible/Fastbond, exiler le cimetière ou tuer très vite avant que le verrou de terrains ne prenne effet.",
          cards: [
            "Boseiju, Who Endures",
            "Dauthi Voidwalker",
            "Force of Negation",
            "Ragavan, Nimble Pilferer",
          ],
        },
      },
      {
        name: "Devoted Druid + Vizier of Remedies (+ Walking Ballista)",
        category: "Combo Infini",
        difficulty: "Combo 2 cartes",
        howItWorks:
          "Vizier of Remedies réduit de 1 le nombre de marqueurs -1/-1 posés sur vos créatures. Vous pouvez donc dégager Devoted Druid une infinité de fois sans jamais poser de marqueur dessus, produisant une infinité de mana vert — à déverser dans Walking Ballista ou un énorme sort X.",
        cards: ["Devoted Druid", "Vizier of Remedies", "Walking Ballista"],
        kryptonites: {
          summary:
            "Le moindre removal à 1 mana sur Devoted Druid ou Vizier (sans protection) stoppe net la combo avant le tour suivant.",
          cards: ["Lightning Bolt", "Swords to Plowshares", "Fury", "Orcish Bowmasters"],
        },
      },
    ],
    kryptonites: [
      {
        threat: "Contre les decks Bleus, Cantrips & Pioche (Simic / Izzet / Contrôle / Storm)",
        advantage: "Punition de pioche",
        explanation:
          "Sheoldred, the Apocalypse, Orcish Bowmasters, Hullbreacher, Narset et Leovold transforment l'arme principale du bleu (piocher des cartes) en piège mortel. Sheoldred excelle contre Simic ou Izzet (peu de removals directs sur une 4/5, chaque Brainstorm coûte 6 PV !), mais reste très vulnérable contre Noir ou Blanc qui la détruisent pour 1–2 manas avant qu'elle ne déclenche.",
        cards: [
          "Sheoldred, the Apocalypse",
          "Orcish Bowmasters",
          "Hullbreacher",
          "Narset, Parter of Veils",
          "Leovold, Emissary of Trest",
        ],
      },
      {
        threat: "Contre Réanimator, Sneak Attack, Show and Tell, Flash & Natural Order",
        advantage: "Anti-triche & Cimetière",
        explanation:
          "Ne laissez jamais un deck triche résoudre son monstre sans réponse. Containment Priest (Flash) exile le monstre en réponse ; Karakas renvoie gratuitement Emrakul ou Griselbrand en main ; Dauthi Voidwalker, Endurance et Relic of Progenitus assèchent le cimetière.",
        cards: [
          "Containment Priest",
          "Karakas",
          "Dauthi Voidwalker",
          "Endurance",
          "Swords to Plowshares",
        ],
      },
      {
        threat: "Contre Artifacts, Tinker & Fast Mana",
        advantage: "Anti-artefacts",
        explanation:
          "Voler un Mox, un Sol Ring ou un Blightsteel (ou détruire le moteur) retourne totalement la partie : Dack Fayden s'empare des cailloux à 0 mana, Clarion Conqueror coupe toutes les capacités activées d'artefacts, et Boseiju / Solitude / Swords répondent à la menace finale.",
        cards: ["Dack Fayden", "Clarion Conqueror", "Boseiju, Who Endures", "Force of Negation"],
      },
      {
        threat: "Contre Sheoldred, Initiative & Menaces Midrange à 4–5 Manas",
        advantage: "Removals efficaces (Noir / Blanc)",
        explanation:
          "Les grosses créatures sans effet immédiat à l'arrivée (comme Sheoldred) ou dépendantes de la présence sur table subissent les meilleurs removals à bas coût du cube : Swords to Plowshares (1 mana), Solitude (0 mana), Bitter Triumph et Sheoldred's Edict (2 manas contre Sheoldred, qui esquive Snuff Out car elle est noire) et Snuff Out (0 mana contre les créatures non-noires d'Initiative).",
        cards: [
          "Swords to Plowshares",
          "Solitude",
          "Snuff Out",
          "Bitter Triumph",
          "Sheoldred's Edict",
        ],
      },
    ],
  },

  [CUBE_KEYS.PAPAYOU]: {
    title: "Présentation du Cube & Conseils Stratégiques",
    subtitle: "Powered Vintage 817 cartes • Power Nine, 10 Triomes et 19 archétypes croisés",
    presentation:
      "Le Papayou Cube est un grand Powered Vintage de 817 cartes réunissant le Power Nine, les 10 vrais bilands, les 10 Fetchlands et les 10 Triomes. Il combine la vitesse foudroyante du Vintage (Storm, Réanimation, Tinker, Sneak & Show, Roues + Hullbreacher/Narset) avec des archétypes créatures très riches (Boros Initiative, Stoneforge & Équipements, Blink + Kiki-Jiki, Humains, Gobelins, Anges, 5-Couleurs Légendes, Devoted Druid). Comme moins de la moitié du cube est ouverte lors d'un draft à 8, l'art de ce cube est de marier des synergies qui se recoupent.",
    keyFacts: [
      {
        label: "Taille du Cube",
        value: "817 cartes (~44 % ouvert par draft à 8 : restez modulable et croisez les packages)",
      },
      {
        label: "Niveau de Puissance",
        value: "Powered Vintage (Power 9 complet + 19 archétypes structurés)",
      },
      {
        label: "Tour Pivot",
        value: "T3 (Fenêtre critique T2-T4 : agression explosive, triche ou combo rapide)",
      },
      {
        label: "Fixation de Mana",
        value: "10 Fetchlands + 10 Vrais Duals + 10 Triomes (splashes très fluides)",
      },
    ],
    rulesOfDraft: [
      {
        icon: "💎",
        title: "Prioriser Power 9, Fast Mana & Terrains Fetchables",
        description:
          "Avec 817 cartes et 10 Triomes, les Fetchlands ouvrent jusqu'à 4 ou 5 couleurs sans casser votre courbe. Prenez le Fast Mana et les Fetchlands tôt pour absorber les bombes ouvertes aux packs 2 et 3.",
      },
      {
        icon: "🔀",
        title: "Croiser les Archétypes plutôt que Forcer une Combo Unique",
        description:
          "Les meilleures listes assemblent deux plans compatibles : Réanimator + Roues/Storm, Boros Aggro + Stoneforge/Équipements, Blink + Kiki-Jiki/Containment Priest, ou Selesnya Devoted Druid + Natural Order.",
      },
      {
        icon: "⚡",
        title: "Respecter la Densité d'Interaction (30 % du Cube)",
        description:
          "Avec 30 % d'interactions dans le cube, n'investissez jamais tout sur une menace fragile sans protection (Force of Will, Thoughtseize, Mother of Runes) — et gardez toujours 1–2 réponses contre les sorties T2 adverses.",
      },
      {
        icon: "👑",
        title: "Exploiter les Micro-Packages Tribaux & Légendes",
        description:
          "Le cube cache des synergies explosives à 2 cartes dans les tribus : Sorin, Imperious Bloodlord pose Vein Ripper dès le tour 3, Cavern of Souls rend vos Humains/Anges/Gobelins incontestables.",
      },
    ],
    keyPackages: [
      {
        category: "Combo Cimetière",
        name: "Réanimator & Outlets de Défausse",
        description:
          "Enterrer Griselbrand, Archon of Cruelty ou Atraxa avec Entomb, Unmarked Grave ou Psychic Frog, puis les relever pour 1–2 manas.",
        cards: [
          "Entomb",
          "Reanimate",
          "Animate Dead",
          "Griselbrand",
          "Archon of Cruelty",
          "Atraxa, Grand Unifier",
        ],
      },
      {
        category: "Arsenal d'Élite",
        name: "Stoneforge Mystic & Équipements",
        description:
          "Trouver Kaldra Compleat, Batterskull, Umezawa's Jitte ou une Épée de Mirrodin et la poser sans payer son coût sur un porteur protégé.",
        cards: [
          "Stoneforge Mystic",
          "Kaldra Compleat",
          "Batterskull",
          "Umezawa's Jitte",
          "Sword of Fire and Ice",
          "Mother of Runes",
        ],
      },
      {
        category: "Combo Storm",
        name: "Underworld Breach & Storm Grixis",
        description:
          "Enchaîner rituels, mana rapide et roues pour rejouer tout le cimetière avec Underworld Breach ou Yawgmoth's Will.",
        cards: [
          "Underworld Breach",
          "Lion's Eye Diamond",
          "Brain Freeze",
          "Tendrils of Agony",
          "Yawgmoth's Will",
          "Black Lotus",
        ],
      },
      {
        category: "Triche de Créatures",
        name: "Sneak and Show & Tinker",
        description:
          "Tricher Emrakul, Atraxa ou Blightsteel Colossus directement en jeu grâce à Sneak Attack, Show and Tell, Oath of Druids ou Tinker.",
        cards: [
          "Sneak Attack",
          "Show and Tell",
          "Tinker",
          "Oath of Druids",
          "Emrakul, the Aeons Torn",
          "Blightsteel Colossus",
        ],
      },
      {
        category: "Terrains & Dark Depths",
        name: "Toucheterre & Marit Lage 20/20",
        description:
          "Recycler Strip Mine et fetchlands avec Wrenn and Six / Crucible of Worlds, ou invoquer instantanément Marit Lage 20/20 vol indestructible.",
        cards: [
          "Dark Depths",
          "Thespian's Stage",
          "Vampire Hexmage",
          "Wrenn and Six",
          "Crucible of Worlds",
          "Strip Mine",
        ],
      },
    ],
    signatureCombos: [
      {
        name: "Hullbreacher / Narset + Timetwister / Wheel of Fortune",
        category: "Lock / Combo",
        difficulty: "Modulaire",
        howItWorks:
          "Posez Narset, Parter of Veils ou Leovold (ou flashez Hullbreacher / Orcish Bowmasters en réponse) autour d'une roue (Timetwister, Wheel of Fortune, Time Spiral, Echo of Eons). L'adversaire se retrouve sans main pendant que vous piochez 7 cartes et encaissez jusqu'à 7 Trésors avec Hullbreacher — ou 14 dégâts avec Sheoldred, the Apocalypse !",
        cards: [
          "Hullbreacher",
          "Narset, Parter of Veils",
          "Sheoldred, the Apocalypse",
          "Orcish Bowmasters",
          "Timetwister",
          "Wheel of Fortune",
        ],
        kryptonites: {
          summary:
            "Contrer la roue ou éliminer le punisseur de pioche en éphémère avant la résolution.",
          cards: [
            "Force of Will",
            "Force of Negation",
            "Swords to Plowshares",
            "Go for the Throat",
          ],
        },
      },
      {
        name: "Containment Priest + Phelia / Parallax Wave (Exil Permanent)",
        category: "Anti-Triche + Blink",
        difficulty: "Facile à assembler",
        howItWorks:
          "Containment Priest (Flash) coupe d'abord Réanimation, Sneak Attack, Show and Tell, Oath of Druids et Natural Order en exilant la créature trichée. Associé à Phelia, Exuberant Shepherd ou Parallax Wave, chaque créature adverse temporairement exilée ne peut plus revenir en jeu et disparaît définitivement !",
        cards: ["Containment Priest", "Phelia, Exuberant Shepherd", "Parallax Wave"],
        kryptonites: {
          summary:
            "Un removal économique sur Containment Priest avant que les créatures exilées par Phelia ou Parallax Wave ne tentent de revenir.",
          cards: ["Lightning Bolt", "Swords to Plowshares", "Bitter Triumph", "Fury"],
        },
      },
      {
        name: "Ocelot Pride + Ajani, Nacatl Pariah + Guide of Souls",
        category: "Synergie Clé Aggro",
        difficulty: "Facile à assembler",
        howItWorks:
          "Ocelot Pride double à chaque fin de tour les jetons créés ce tour-ci dès que vous gagnez des PV (ce que son lien de vie ou Guide of Souls garantit). Le Chat 2/1 d'Ajani, Nacatl Pariah est dédoublé, puis sa mort transforme Ajani en planeswalker rouge : en Boros, la présence d'un permanent rouge active la seconde moitié du 0 d'Ajani pour mitrailler bloqueurs ou joueur adverse.",
        cards: ["Ocelot Pride", "Ajani, Nacatl Pariah", "Guide of Souls"],
        kryptonites: {
          summary:
            "Les sweepers rapides et les removals sur plusieurs petites créatures empêchent l'effet boule de neige.",
          cards: ["Toxic Deluge", "Fury", "Orcish Bowmasters", "Supreme Verdict"],
        },
      },
      {
        name: "Devoted Druid + Vizier of Remedies / Swift Reconfiguration",
        category: "Combo Infini",
        difficulty: "Combo 2 cartes",
        howItWorks:
          "Vizier of Remedies empêche les marqueurs -1/-1 sur Devoted Druid ; Swift Reconfiguration le transforme en Véhicule (non-créature, donc immunisé au mal d'invocation ET ne mourant pas à 0 d'endurance !). Vous générez une infinité de mana vert à convertir en victoire immédiate via Walking Ballista ou Finale of Devastation.",
        cards: [
          "Devoted Druid",
          "Vizier of Remedies",
          "Swift Reconfiguration",
          "Walking Ballista",
          "Finale of Devastation",
        ],
        kryptonites: {
          summary:
            "Tuer Devoted Druid en réponse à Swift Reconfiguration ou détruire Vizier avant la phase principale coupe la boucle.",
          cards: ["Swords to Plowshares", "Lightning Bolt", "Go for the Throat", "Solitude"],
        },
      },
      {
        name: "Dark Depths + Thespian's Stage / Vampire Hexmage",
        category: "Combo 2 cartes",
        difficulty: "Combo 2 cartes",
        howItWorks:
          "Thespian's Stage copie Dark Depths sans recevoir ses 10 marqueurs glace (vous sacrifiez l'original à la règle des légendes) : la copie se sacrifie aussitôt et crée Marit Lage, une 20/20 vol indestructible dès le tour 3 en fin de tour adverse ! Vampire Hexmage réalise le même exploit en retirant tous les marqueurs de Dark Depths.",
        cards: ["Dark Depths", "Thespian's Stage", "Vampire Hexmage"],
        kryptonites: {
          summary:
            "Exil ou renvoi en main instantané sur Marit Lage (qui est un jeton, donc un bounce le détruit définitivement !), ou Strip Mine/Wasteland sur Thespian's Stage.",
          cards: ["Swords to Plowshares", "Solitude", "Strip Mine", "Wasteland", "Brazen Borrower"],
        },
      },
      {
        name: "Kiki-Jiki, Mirror Breaker + Restoration Angel / Zealous Conscripts",
        category: "Combo Infini",
        difficulty: "Combo 2 cartes",
        howItWorks:
          "Kiki-Jiki copie Restoration Angel (qui blink Kiki-Jiki pour le dégager) ou Zealous Conscripts (qui cible Kiki-Jiki pour le dégager). La boucle crée une infinité de créatures avec la célérité pour gagner immédiatement en phase de combat.",
        cards: ["Kiki-Jiki, Mirror Breaker", "Restoration Angel", "Zealous Conscripts"],
        kryptonites: {
          summary:
            "Un removal instantané sur Kiki-Jiki en réponse à sa capacité activée, ou Containment Priest qui empêche Restoration Angel de ramener Kiki-Jiki.",
          cards: ["Swords to Plowshares", "Lightning Bolt", "Containment Priest", "Force of Will"],
        },
      },
      {
        name: "Sorin, Imperious Bloodlord + Vein Ripper",
        category: "Synergie Tribale Express",
        difficulty: "Combo 2 cartes",
        howItWorks:
          "Le -3 de Sorin, Imperious Bloodlord met gratuitement n'importe quel Vampire de votre main sur le champ de bataille dès le tour 3. Poser Vein Ripper (6/5 vol, parade — sacrifier une créature, draine 2 PV à chaque mort) au tour 3 verrouille presque instantanément la course aux points de vie.",
        cards: ["Sorin, Imperious Bloodlord", "Vein Ripper"],
        kryptonites: {
          summary:
            "Contrer Sorin, défausser la cible au T1, ou utiliser un sweeper / édit qui contourne la Parade de Vein Ripper.",
          cards: [
            "Thoughtseize",
            "Force of Will",
            "Toxic Deluge",
            "Supreme Verdict",
            "Containment Priest",
          ],
        },
      },
    ],
    kryptonites: [
      {
        threat: "Contre les decks Bleus, Simic & Roues (Pioche massive)",
        advantage: "Punition de pioche",
        explanation:
          "Sheoldred, the Apocalypse et Orcish Bowmasters punissent chaque cantrip et chaque pioche bleue/Simic. Comme Simic manque de removals directs pour gérer une 4/5, Sheoldred domine totalement ce matchup ; à l'inverse, elle perd vite de sa superbe contre Noir (Go for the Throat, Bitter Triumph) ou Blanc (Swords to Plowshares, Solitude).",
        cards: [
          "Sheoldred, the Apocalypse",
          "Orcish Bowmasters",
          "Hullbreacher",
          "Narset, Parter of Veils",
          "Leovold, Emissary of Trest",
        ],
      },
      {
        threat: "Contre Réanimator, Sneak & Show, Oath of Druids & Natural Order",
        advantage: "Anti-triche & Cimetière",
        explanation:
          "Containment Priest en Flash, Dauthi Voidwalker, Scavenging Ooze et Endurance coupent net les stratégies qui trichent sur le coût de mana ou exploitent le cimetière.",
        cards: [
          "Containment Priest",
          "Dauthi Voidwalker",
          "Scavenging Ooze",
          "Endurance",
          "Swords to Plowshares",
        ],
      },
      {
        threat: "Contre Tinker, Moxen, Équipements & Artefacts",
        advantage: "Vol & destruction d'artefacts",
        explanation:
          "Dack Fayden retourne les départs Fast Mana en volant Moxen, Sol Ring ou Kaldra ; Loran of the Third Path et Solitude cassent les menaces et moteurs artefacts sans perdre de tempo.",
        cards: ["Dack Fayden", "Loran of the Third Path", "Solitude", "Force of Negation"],
      },
      {
        threat: "Contre Boros Initiative, Gobelins & Humains (Go-Wide)",
        advantage: "Sweepers & Removals gratuits",
        explanation:
          "Toxic Deluge, Supreme Verdict, Wrath of God et Fury nettoient les départs rapides de créatures avant que l'Initiative ou les marqueurs +1/+1 ne rendent la table incontrôlable.",
        cards: ["Toxic Deluge", "Supreme Verdict", "Wrath of God", "Fury", "Orcish Bowmasters"],
      },
    ],
  },

  [CUBE_KEYS.CEDRIC]: {
    title: "Présentation du Cube & Conseils Stratégiques",
    subtitle: "Vintage Non-Powered 720 cartes • Format interactif d'élite sans Power 9",
    presentation:
      "Le Cube de Cédric (Strobinellus) est un environnement Vintage Non-Powered de 720 cartes célébrant le jeu interactif de haut niveau. En écartant volontairement le Power 9 (Black Lotus, Moxen originaux) et les verrous de stax non-interactifs, il met l'accent sur la profondeur décisionnelle : 10 vrais bilands, 10 Fetchlands, accélération sélective (Mana Vault, Grim Monolith, Mox Diamond, Ancient Tomb), les 5 Incarnations d'Évocation MH2 (Solitude, Grief, Fury, Subtlety, Endurance), Réanimator, Sneak & Show, Tinker, Stoneforge et 46 Planeswalkers.",
    keyFacts: [
      {
        label: "Taille du Cube",
        value:
          "720 cartes (50 % ouvert par draft de 8 = immense variété, privilégiez les plans modulaires)",
      },
      {
        label: "Base de Mana",
        value:
          "10 Vrais Duals + 10 Fetchlands + Fast Mana sélectif (Ancient Tomb, Strip Mine, Mox Diamond...)",
      },
      {
        label: "Tour Pivot",
        value: "T3.5 - T4 (Stabilisation par sweepers & planeswalkers face aux départs explosifs)",
      },
      {
        label: "Densité d'Interaction",
        value:
          "25 % de sorts de gestion réactive (Swords to Plowshares, Thoughtseize, Force of Will, Mana Drain...)",
      },
    ],
    rulesOfDraft: [
      {
        icon: "🎯",
        title: "La Trinité P1P1 : Fast Mana, Tuteurs & Planeswalkers d'Élite",
        description:
          "Ouvrez en priorité sur Mana Vault, Grim Monolith, Mox Diamond, Ancient Tomb, Demonic/Vampiric Tutor, Tinker ou les Planeswalkers Tier S (Oko, Minsc & Boo, Wrenn and Six, Dack Fayden). Forth Eorlingas! et Ragavan sont aussi des first-picks absolus.",
      },
      {
        icon: "💎",
        title: "Priorité Haute aux Fetchlands & Vrais Duals",
        description:
          "Dans un cube de 720 cartes, sécuriser 3 ou 4 Fetchlands et des Duals originaux dès le début du draft permet de rester ouvert et d'absorber les meilleures bombes des packs 2 et 3 sans sacrifier la courbe.",
      },
      {
        icon: "⚡",
        title: "Un Plan A Proactif & Létal Obligatoire",
        description:
          "Même sans Power 9, Tinker T2, Reanimate T2, Oko T2 ou Forth Eorlingas! punissent immédiatement les decks trop lents. Votre deck doit imposer sa propre horloge ou disposer de réponses dès les tours 1–2.",
      },
      {
        icon: "⚠️",
        title: "Gérer la Variance du Format 720 Cartes",
        description:
          "Seulement 360 cartes sur 720 sont ouvertes à 8 joueurs. Privilégiez des moteurs redondants (plusieurs réanimateurs, plusieurs équipements pour Stoneforge, plusieurs menaces récursives) plutôt qu'une combo rigide à 2 pièces uniques.",
      },
    ],
    keyPackages: [
      {
        category: "Combo / Ramp",
        name: "Tinker & Colosses Mécaniques",
        description:
          "Sacrifiez une babiole ou un jeton pour déposer Blightsteel Colossus ou Sundering Titan dès le tour 2 ou 3.",
        cards: [
          "Tinker",
          "Blightsteel Colossus",
          "Sundering Titan",
          "Urza, Lord High Artificer",
          "Grim Monolith",
        ],
      },
      {
        category: "Combo Cimetière",
        name: "Reanimator Express",
        description:
          "Enterrez Griselbrand ou Archon of Cruelty dès les premiers tours et relevez-les à bas coût avec protection.",
        cards: [
          "Entomb",
          "Reanimate",
          "Animate Dead",
          "Griselbrand",
          "Archon of Cruelty",
          "Shallow Grave",
        ],
      },
      {
        category: "Triche de Créatures",
        name: "Monster Cheat & Sneak Attack",
        description:
          "Contournez les coûts de mana de titans légendaires pour attaquer avec célérité ou envahir la table.",
        cards: [
          "Sneak Attack",
          "Show and Tell",
          "Natural Order",
          "Channel",
          "Worldspine Wurm",
          "Emrakul, the Aeons Torn",
        ],
      },
      {
        category: "Arsenal d'Élite",
        name: "Stoneforge Mystic & Équipements",
        description:
          "Tutorisez Skullclamp, Jitte, Batterskull ou Kaldra Compleat pour convertir n'importe quelle créature en menace majeure.",
        cards: [
          "Stoneforge Mystic",
          "Skullclamp",
          "Umezawa's Jitte",
          "Batterskull",
          "Kaldra Compleat",
          "Sword of Fire and Ice",
        ],
      },
      {
        category: "Aggro & Disruption",
        name: "Armageddon & Sligh Agressif",
        description:
          "Prenez l'avantage tôt au sol avec Ragavan ou Thalia, puis détruisez tous les terrains avec Armageddon pour interdire tout retour adverse.",
        cards: [
          "Armageddon",
          "Ravages of War",
          "Balance",
          "Ragavan, Nimble Pilferer",
          "Thalia, Guardian of Thraben",
          "Sulfuric Vortex",
        ],
      },
    ],
    signatureCombos: [
      {
        name: "Containment Priest + Flickerwisp (Exil Permanent & Anti-Triche)",
        category: "Anti-Triche + Blink",
        difficulty: "Facile à assembler",
        howItWorks:
          "Containment Priest se lance en Flash en réponse à Reanimate, Animate Dead, Sneak Attack, Show and Tell ou Natural Order pour exiler le monstre adverse. En plus, si vous ciblez une créature adverse avec Flickerwisp pendant que Containment Priest est en jeu, son retour à l'étape de fin est remplacé par un exil définitif !",
        cards: ["Containment Priest", "Flickerwisp", "Ephemerate"],
        kryptonites: {
          summary:
            "Un removal instantané sur Containment Priest avant l'étape de fin rend sa créature à l'adversaire.",
          cards: ["Lightning Bolt", "Swords to Plowshares", "Snuff Out", "Fury"],
        },
      },
      {
        name: "Ephemerate + Solitude / Grief (Double Évocation Gratuite)",
        category: "Synergie Blink / Tempo",
        difficulty: "Combo 2 cartes",
        howItWorks:
          "Lancez Solitude ou Grief pour son coût d'Évocation (0 mana en exilant une carte blanche/noire). Avant que le déclencheur de sacrifice ne se résolve, ciblez l'Incarnation avec Ephemerate : elle revient en jeu comme une nouvelle créature qui ne se sacrifie PAS, déclenche une 2e fois son ETB (2 exils ou 2 Thoughtseize !), puis une 3e fois au tour suivant grâce au Rebond !",
        cards: ["Ephemerate", "Solitude", "Grief", "Palace Jailer"],
        kryptonites: {
          summary:
            "Contrer Ephemerate laisse l'adversaire sans créature après avoir investi 2 cartes.",
          cards: ["Force of Will", "Daze", "Counterspell", "Mana Drain"],
        },
      },
      {
        name: "Wrenn and Six + Strip Mine / Wasteland (Verrou de Terrains)",
        category: "Lock Terrains",
        difficulty: "Combo 2 cartes",
        howItWorks:
          "Le -1 de Wrenn and Six récupère un terrain du cimetière chaque tour. Avec Strip Mine (ou Wasteland contre les bilands), vous détruisez un terrain adverse tous les tours dès le T2, asphyxiant totalement les decks midrange, contrôle et multicolores.",
        cards: ["Wrenn and Six", "Strip Mine", "Wasteland"],
        kryptonites: {
          summary:
            "Pression rapide sur Wrenn and Six, mana dorks (qui ne dépendent pas des terrains) et terrains de base contre Wasteland.",
          cards: [
            "Ragavan, Nimble Pilferer",
            "Birds of Paradise",
            "Llanowar Elves",
            "Abrupt Decay",
          ],
        },
      },
      {
        name: "Survival of the Fittest + Vengevine / Réanimation",
        category: "Moteur Cimetière",
        difficulty: "Modulaire",
        howItWorks:
          "Survival of the Fittest transforme chaque créature de votre main en la meilleure créature de votre deck tout en remplissant le cimetière : défaussez Griselbrand ou Archon of Cruelty pour préparer Reanimate/Recurring Nightmare, ou défaussez Vengevine puis lancez deux créatures à bas coût pour le ramener avec la célérité.",
        cards: [
          "Survival of the Fittest",
          "Vengevine",
          "Recurring Nightmare",
          "Eternal Witness",
          "Griselbrand",
        ],
        kryptonites: {
          summary: "Détruire l'enchantement ou exiler le cimetière coupe le moteur de valeur.",
          cards: ["Dauthi Voidwalker", "Scavenging Ooze", "Endurance", "Abrupt Decay", "Vindicate"],
        },
      },
      {
        name: "Stoneforge Mystic + Kaldra Compleat / Batterskull (Triche d'Équipement)",
        category: "Synergie Clé",
        difficulty: "Facile à assembler",
        howItWorks:
          "Stoneforge Mystic tutorise Kaldra Compleat (7 manas) ou Batterskull (5 manas) au tour 2, puis le pose en jeu en éphémère au tour 3 pour seulement {1}{W} sans pouvoir être contré ! La 5/5 piétinement initiative indestructible de Kaldra termine la partie en quelques attaques.",
        cards: [
          "Stoneforge Mystic",
          "Kaldra Compleat",
          "Batterskull",
          "Umezawa's Jitte",
          "Mother of Runes",
        ],
        kryptonites: {
          summary:
            "Tuer Stoneforge avant son détapage (pour bloquer Kaldra en main), voler l'équipement avec Dack Fayden ou exiler le jeton Germ.",
          cards: ["Lightning Bolt", "Dack Fayden", "Swords to Plowshares", "Abrupt Decay"],
        },
      },
      {
        name: "Goblin Bombardment / Skullclamp + Menaces Récursives",
        category: "Moteur Aristocrates",
        difficulty: "Modulaire",
        howItWorks:
          "Bloodghast, Gravecrawler, Ophiomancer et Bitterblossom fournissent des corps infinis à sacrifier : Skullclamp les convertit en 2 cartes piochées pour {1}, tandis que Goblin Bombardment punit tous les bloqueurs, les petits planeswalkers et achève l'adversaire hors phase de combat.",
        cards: [
          "Goblin Bombardment",
          "Skullclamp",
          "Bloodghast",
          "Gravecrawler",
          "Ophiomancer",
          "Bitterblossom",
        ],
        kryptonites: {
          summary:
            "La hate de cimetière et les réponses aux artefacts/enchantements cassent le moteur récursif.",
          cards: [
            "Scavenging Ooze",
            "Dauthi Voidwalker",
            "Dack Fayden",
            "Vindicate",
            "Toxic Deluge",
          ],
        },
      },
    ],
    kryptonites: [
      {
        threat: "Contre les decks Bleus, Simic & Pioche (Contrôle / Izzet / Simic Ramp)",
        advantage: "Punition de pioche",
        explanation:
          "Sheoldred, the Apocalypse, Orcish Bowmasters, Hullbreacher, Narset, Leovold et Spirit of the Labyrinth punissent tous les cantrips (Brainstorm, Ponder, Fact or Fiction, Consecrated Sphinx). Sheoldred brille tout particulièrement contre Simic ou Izzet (peu de removals propres sur 5 d'endurance), mais souffre beaucoup plus contre Noir/Orzhov/Blanc qui l'éliminent pour 0–2 manas.",
        cards: [
          "Sheoldred, the Apocalypse",
          "Orcish Bowmasters",
          "Hullbreacher",
          "Narset, Parter of Veils",
          "Leovold, Emissary of Trest",
          "Spirit of the Labyrinth",
        ],
      },
      {
        threat: "Contre Réanimator, Sneak Attack, Show and Tell & Natural Order",
        advantage: "Anti-triche & Cimetière",
        explanation:
          "Containment Priest en Flash coupe net toute créature qui arrive sans être lancée ; Dauthi Voidwalker, Scavenging Ooze et Endurance vident le cimetière avant la réanimation.",
        cards: [
          "Containment Priest",
          "Dauthi Voidwalker",
          "Scavenging Ooze",
          "Endurance",
          "Swords to Plowshares",
        ],
      },
      {
        threat: "Contre Tinker, Monolithes & Équipements",
        advantage: "Vol & gestion d'artefacts",
        explanation:
          "Dack Fayden retourne immédiatement les parties contre les accélérateurs artefacts et Batterskull/Kaldra ; Abrupt Decay, Assassin's Trophy et Vindicate gèrent n'importe quel permanent problématique.",
        cards: ["Dack Fayden", "Abrupt Decay", "Assassin's Trophy", "Vindicate", "Solitude"],
      },
      {
        threat: "Contre Planeswalkers / Superfriends (46 Planeswalkers dans le Cube)",
        advantage: "Pression rapide & Célérité",
        explanation:
          "Les menaces à célérité (Minsc & Boo, Questing Beast, Glorybringer, Bloodbraid Elf), la défausse T1 et les sorts polyvalents empêchent les decks Contrôle/Superfriends d'accumuler les activations.",
        cards: [
          "Questing Beast",
          "Thoughtseize",
          "Vindicate",
          "Assassin's Trophy",
          "Sheoldred's Edict",
        ],
      },
    ],
  },

  [CUBE_KEYS.TITOU]: {
    title: "Présentation du Cube & Conseils Stratégiques",
    subtitle: "Titou's Tribal & Chromatic 542 cartes • 8 Tribus, Légendes 5C & Liant Universel",
    presentation:
      "Le Titou Tribal & Chromatic Cube célèbre les 8 grandes tribus de Magic — Gobelins, Vampires, Elfes, Loups-Garous & Loups, Anges & Clercs, Dragons, Humains et Sorciers — complétées par un archétype 5-Couleurs Légendes/Domaine et un package de Liant Universel (Changelins, Roaming Throne, Coat of Arms, Kindred Discovery, Cavern of Souls). Chaque tribu possède ses seigneurs, ses moteurs de pioche et ses finishers propres, permettant un jeu de plateau spectaculaire où la synergie multiplie exponentiellement la valeur de chaque créature.",
    keyFacts: [
      {
        label: "Taille du Cube",
        value: "542 cartes (Format Master Guild Challenge® & Draft classique à 8 joueurs)",
      },
      {
        label: "Les 8 Tribus + 5C",
        value:
          "Gobelins, Vampires, Elfes, Loups-Garous, Anges/Clercs, Dragons, Humains, Sorciers + 5C Légendes",
      },
      {
        label: "Tour Pivot",
        value:
          "T4 (Masse critique tribale, pose d'un seigneur, d'un multiplicateur ou d'une bombe)",
      },
      {
        label: "Interaction",
        value:
          "16 % de gestion ciblée : gardez vos removals pour casser les seigneurs clés adverses",
      },
    ],
    rulesOfDraft: [
      {
        icon: "🎯",
        title: "P1P1 : Le Liant Universel (The Glue) avant de s'Enfermer",
        description:
          "Roaming Throne, Cavern of Souls, Coat of Arms, Kindred Discovery, Metallic Mimic, Realmwalker et The Great Henge s'intègrent dans presque toutes les tribus : les prendre tôt vous laisse lire quelle tribu est ouverte à la table.",
      },
      {
        icon: "👑",
        title: "Équilibre Masse Tribale vs Payoffs",
        description:
          "Un deck tribal cohérent vise 16 à 20 créatures de la même famille (Changelins inclus) pour que chaque seigneur, Realmwalker ou Kindred Discovery touche à tous les tours.",
      },
      {
        icon: "🛡️",
        title: "Économiser ses Removals pour les Multiplicateurs",
        description:
          "Avec seulement 16 % d'interactions, ne gaspillez pas Swords to Plowshares ou Go for the Throat sur un petit tour 2 : réservez-les pour Krenko, Miirym, Jodah, Elvish Archdruid ou Tovolar.",
      },
      {
        icon: "🌈",
        title: "Oser le Splash & le Plan 5-Couleurs Légendes",
        description:
          "Grâce aux terrains tribaux et chromatiques, les Vampires Mardu, les Dragons Temur/5C et les Légendes autour de Jodah, the Unifier ou Niv-Mizzet Reborn exploitent des bombes multicolores surpuissantes.",
      },
    ],
    keyPackages: [
      {
        category: "Aggro & Burn",
        name: "Gobelins Déferlants",
        description:
          "Pression agressive dès le T1 (Goblin Lackey), nuée exponentielle avec Krenko et coup de grâce explosif via Muxus, Broadside Bombardiers ou Goblin Grenade.",
        cards: [
          "Goblin Lackey",
          "Krenko, Mob Boss",
          "Muxus, Goblin Grandee",
          "Goblin Warchief",
          "Goblin Grenade",
          "Broadside Bombardiers",
        ],
      },
      {
        category: "Ramp & Débordement",
        name: "Elfes & Mana Débridé",
        description:
          "Génération exponentielle de mana avec Elvish Archdruid et Gaea's Cradle pour déclencher Ezuri, Tyvar ou Craterhoof Behemoth.",
        cards: [
          "Elvish Archdruid",
          "Gaea's Cradle",
          "Elvish Warmaster",
          "Ezuri, Renegade Leader",
          "Craterhoof Behemoth",
          "Allosaurus Shepherd",
        ],
      },
      {
        category: "Midrange & Drain",
        name: "Vampires Mardu & Sang",
        description:
          "Trichez vos gros Vampires avec Sorin, Imperious Bloodlord, dominez l'attrition avec Kalitas et transformez le gain de vie en drain mortel avec Vito.",
        cards: [
          "Sorin, Imperious Bloodlord",
          "Vein Ripper",
          "Vito, Thorn of the Dusk Rose",
          "Kalitas, Traitor of Ghet",
          "Olivia Voldaren",
          "Preacher of the Schism",
        ],
      },
      {
        category: "Bombes Aériennes",
        name: "Dragons & Anges Légendaires",
        description:
          "Des menaces volantes géantes qui dominent le ciel grâce à Miirym, Terror of the Peaks, Dragon Tempest, Avacyn et Righteous Valkyrie.",
        cards: [
          "Miirym, Sentinel Wyrm",
          "Terror of the Peaks",
          "Dragon Tempest",
          "The Ur-Dragon",
          "Righteous Valkyrie",
          "Avacyn, Angel of Hope",
        ],
      },
      {
        category: "Liant Universel",
        name: "The Glue (Changelins & Multiplicateurs)",
        description:
          "Les pièces transversales qui amplifient n'importe quelle tribu et rendent vos menaces incontestables.",
        cards: [
          "Roaming Throne",
          "Coat of Arms",
          "Kindred Discovery",
          "Cavern of Souls",
          "Mirror Entity",
          "Maskwood Nexus",
        ],
      },
    ],
    signatureCombos: [
      {
        name: "Sorin, Imperious Bloodlord + Vein Ripper (Triche T3)",
        category: "Combo Tribal",
        difficulty: "Combo 2 cartes",
        howItWorks:
          "Le -3 de Sorin met gratuitement Vein Ripper (6/5 vol, parade — sacrifier une créature, draine 2 PV à chaque créature qui meurt) en jeu dès le tour 3. Dans un cube tribal orienté créatures, la parade de Vein Ripper le rend quasi impossible à tuer sans perdre deux cartes et 2 PV !",
        cards: ["Sorin, Imperious Bloodlord", "Vein Ripper"],
        kryptonites: {
          summary:
            "Les sweepers (qui ne ciblent pas et contournent la Parade) ou Karakas/contre sur Sorin.",
          cards: ["Sunfall", "Day of Judgment", "Force of Will", "Swords to Plowshares"],
        },
      },
      {
        name: "Miirym, Sentinel Wyrm + Terror of the Peaks / Dragon Tempest",
        category: "Combo Létale Dragons",
        difficulty: "Modulaire",
        howItWorks:
          "Miirym crée une copie jeton non-légendaire de chaque autre Dragon qui arrive sous votre contrôle. Avec Terror of the Peaks ou Dragon Tempest en jeu, chaque Dragon lancé double instantanément ses déclencheurs de dégâts directs et inflige 15 à 30 points hors combat ! Roaming Throne nommant Dragon double encore l'ensemble.",
        cards: ["Miirym, Sentinel Wyrm", "Terror of the Peaks", "Dragon Tempest", "Roaming Throne"],
        kryptonites: {
          summary:
            "Éliminer Miirym ou Terror of the Peaks immédiatement avant le tour suivant, ou tuer le deck Dragons au sol avant qu'il n'atteigne 5–6 manas.",
          cards: [
            "Swords to Plowshares",
            "Path to Exile",
            "Go for the Throat",
            "Champion of the Parish",
          ],
        },
      },
      {
        name: "Goblin Lackey / Muxus + Krenko, Mob Boss & Goblin Warchief",
        category: "Explosion Gobelins",
        difficulty: "Facile à assembler",
        howItWorks:
          "Goblin Lackey connecté au T2 pose gratuitement Muxus ou Krenko de votre main. Avec Goblin Warchief (célérité + coût réduit de {1}), Krenko s'active dès son arrivée et double votre armée de Gobelins, que Broadside Bombardiers ou Goblin Grenade convertissent en dégâts directs imparables.",
        cards: [
          "Goblin Lackey",
          "Krenko, Mob Boss",
          "Muxus, Goblin Grandee",
          "Goblin Warchief",
          "Goblin Grenade",
        ],
        kryptonites: {
          summary:
            "Bloquer ou tuer Goblin Lackey dès le tour 1 est vital ; les sweepers et le gain de vie des Anges cassent l'élan Gobelin.",
          cards: ["Swords to Plowshares", "Day of Judgment", "Sunfall", "Righteous Valkyrie"],
        },
      },
      {
        name: "Elvish Archdruid / Gaea's Cradle + Ezuri / Craterhoof Behemoth",
        category: "Débordement Elfes",
        difficulty: "Modulaire",
        howItWorks:
          "Gaea's Cradle et Elvish Archdruid produisent 6 à 12 manas verts dès le tour 3–4. Convertissez cette explosion de mana dans Craterhoof Behemoth, Finale of Devastation ou plusieurs activations d'Ezuri, Renegade Leader (qui donne +3/+3 et piétinement à tous les Elfes tout en les régénérant).",
        cards: [
          "Elvish Archdruid",
          "Gaea's Cradle",
          "Ezuri, Renegade Leader",
          "Craterhoof Behemoth",
          "Finale of Devastation",
        ],
        kryptonites: {
          summary:
            "Tuer les producteurs de mana tôt ou exiler le plateau avec Sunfall (qui contourne la régénération d'Ezuri !).",
          cards: ["Sunfall", "Day of Judgment", "Go for the Throat", "Path to Exile"],
        },
      },
      {
        name: "Kaalia of the Vast + Avacyn / Atraxa / Terror of the Peaks",
        category: "Triche d'Attaque",
        difficulty: "Modulaire",
        howItWorks:
          "Lorsque Kaalia attaque, elle met gratuitement un Ange, Démon ou Dragon de votre main en jeu, engagé et attaquant : Avacyn rend toute votre équipe indestructible, Atraxa remplit votre main de 4–5 cartes et Terror of the Peaks mitraille le board.",
        cards: [
          "Kaalia of the Vast",
          "Avacyn, Angel of Hope",
          "Atraxa, Grand Unifier",
          "Terror of the Peaks",
        ],
        kryptonites: {
          summary:
            "Kaalia est une 2/2 sans protection : gardez un removal instantané ou Karakas avant qu'elle ne déclare son attaque.",
          cards: ["Swords to Plowshares", "Path to Exile", "Go for the Throat", "Karakas"],
        },
      },
      {
        name: "Flame of Anor + Archmage Emeritus / Snapcaster Mage (Sorciers Izzet)",
        category: "Moteur Tempo Sorciers",
        difficulty: "Facile à assembler",
        howItWorks:
          "Dès que vous contrôlez un Sorcier, Flame of Anor choisit DEUX modes pour 3 manas (souvent infliger 5 dégâts + piocher 2 cartes = énorme 3-pour-1 !). Snapcaster Mage et Lier la rejouent depuis le cimetière, pendant qu'Archmage Emeritus ajoute une pioche sur chaque éphémère/rituel.",
        cards: [
          "Flame of Anor",
          "Archmage Emeritus",
          "Snapcaster Mage",
          "Lier, Disciple of the Drowned",
          "Baral, Chief of Compliance",
        ],
        kryptonites: {
          summary:
            "Cavern of Souls et Allosaurus Shepherd neutralisent les contre-sorts bleus ; Thalia taxe tous les sorts Izzet.",
          cards: [
            "Cavern of Souls",
            "Allosaurus Shepherd",
            "Thalia, Guardian of Thraben",
            "Narset, Parter of Veils",
          ],
        },
      },
    ],
    kryptonites: [
      {
        threat: "Contre les Armées Tribales Larges (Gobelins, Elfes, Humains, Loups)",
        advantage: "Sweepers & Exil de masse",
        explanation:
          "Les decks tribaux sur-investissent sur le champ de bataille pour rentabiliser leurs seigneurs. Sunfall (qui contourne Indestructible d'Avacyn et la Régénération d'Ezuri !) et Day of Judgment retournent complètement la partie en 4-pour-1.",
        cards: ["Sunfall", "Day of Judgment", "Coat of Arms"],
      },
      {
        threat: "Contre Sorciers / Contrôle Bleu (Contre-sorts)",
        advantage: "Anti-contre tribal",
        explanation:
          "Cavern of Souls (nommant votre tribu) et Allosaurus Shepherd rendent vos sorts verts ou tribaux impossibles à contrer, neutralisant totalement les mains réactives d'Izzet Wizards.",
        cards: ["Cavern of Souls", "Allosaurus Shepherd", "Thalia, Guardian of Thraben"],
      },
      {
        threat: "Contre les Bombes Légendaires (Kaalia, Jodah, Ur-Dragon, Avacyn, Miirym)",
        advantage: "Anti-légendes & Exil ciblé",
        explanation:
          "Karakas est la kryptonite absolue des commandants et dragons légendaires du cube (renvoi répétable gratuit sur terrain !) ; Swords to Plowshares et Path to Exile répondent à Avacyn et aux menaces indestructibles pour 1 mana.",
        cards: ["Karakas", "Swords to Plowshares", "Path to Exile", "Force of Will"],
      },
      {
        threat:
          "Contre Artefacts / Enchantements Tribaux (The Great Henge, Coat of Arms, Kindred Discovery)",
        advantage: "Réponses polyvalentes",
        explanation:
          "Boseiju, Who Endures et Dack Fayden (pour voler The Great Henge ou Coat of Arms !) punissent sévèrement les moteurs non-créatures coûteux.",
        cards: ["Boseiju, Who Endures", "Dack Fayden"],
      },
    ],
  },

  [CUBE_KEYS.TITOU_PEASANT]: {
    title: "Présentation du Cube & Conseils Stratégiques",
    subtitle:
      "Arena Peasant Plus 360 cartes • Communes & Uncos d'élite, 10 Archétypes Ultra-Synergiques",
    presentation:
      "Inspiré du célèbre Jank Diver Peasant Cube (JDGP), le Titou Arena Peasant Plus rassemble 360 communes et uncos triées sur le volet autour de 10 thèmes bicolores très imbriqués : Blink/Bounce Azorius, Draw-Two Dimir, Artefacts & Sacrifice Rakdos, Landfall/Fight Gruul, Jetons Selesnya, Récursion Orzhov, Food Golgari, Eldrazi Spawn Simic, Sorts/Artefacts Izzet et Go-Wide Boros. Sans bombes mythiques capables de gagner seules, la victoire appartient aux moteurs synergiques cohérents et au contrôle du tour 2.",
    keyFacts: [
      {
        label: "Taille du Cube",
        value: "360 cartes (100 % ouvert à 8 joueurs = régularité maximale des archétypes)",
      },
      {
        label: "Base de Mana",
        value:
          "32 terrains fixers (Landscapes MH3 + cycles de bilands & landcyclers) pour des splashes fluides",
      },
      {
        label: "Tour Pivot",
        value:
          "T3 - T4 (Cœur du cube à 2 manas : rater le tour 2 coûte immédiatement le contrôle du tempo)",
      },
      {
        label: "Règle de Synergie",
        value:
          "Les piles 'Good-Stuff' sans thème s'essoufflent face aux moteurs de guilde assemblés",
      },
    ],
    rulesOfDraft: [
      {
        icon: "🎯",
        title: "Prioriser les Moteurs de Guilde & Fixers Tôt",
        description:
          "Identifiez dès le Pack 1 les payoffs qui récompensent tout un deck (Oni-Cult Anvil, Rosie Cotton, Mischievous Mystic, Sunpearl Kirin, Tough Cookie, Arabella) et sécurisez vos terrains fixers pour ne jamais manquer vos couleurs.",
      },
      {
        icon: "🧩",
        title: "Éviter le Piège du 'Good-Stuff' Isolé",
        description:
          "En Peasant Plus, les cartes sont calibrées pour travailler ensemble : un Thraben Inspector qui nourrit à la fois Blink (Sunpearl Kirin), Sacrifice (Oni-Cult Anvil), Draw-Two (Indice) et Jetons vaut deux fois sa valeur brute.",
      },
      {
        icon: "⚡",
        title: "La Règle d'Or du Tour 2",
        description:
          "Le Tour 2 est le moment où s'installent tous les moteurs du cube. Visez 6 à 9 actions jouables aux tours 1–2 (créatures à value, accélérateurs ou removals efficaces) pour ne jamais subir.",
      },
      {
        icon: "🔥",
        title: "Prévoir de la Portée Directe (Reach) pour Finir",
        description:
          "Les tables Peasant se congestionnent souvent : Arabella, Improvised Club, Marionette Apprentice, Coruscation Mage et Shocking Sharpshooter finissent l'adversaire par-dessus les murs de bloqueurs.",
      },
    ],
    keyPackages: [
      {
        category: "Attrition & Burn",
        name: "Sacrifice d'Artefacts & Drain",
        description:
          "Sacrifier des artefacts jetables (Piggy Bank, baubles, Experimental Synthesizer) pour drainer en boucle et finir au blast.",
        cards: [
          "Oni-Cult Anvil",
          "Marionette Apprentice",
          "Sokenzan Smelter",
          "Deadly Dispute",
          "Improvised Club",
        ],
      },
      {
        category: "Tempo & Bounce",
        name: "Azorius Fliers & Rejeu d'ETB",
        description:
          "Remonter vos permanents à effet d'arrivée avec Sunpearl Kirin et Nurturing Pixie pour accumuler indices et tempo dans les airs.",
        cards: [
          "Sunpearl Kirin",
          "Nurturing Pixie",
          "Thraben Inspector",
          "Floodpits Drowner",
          "Cryogen Relic",
        ],
      },
      {
        category: "Ressource & Vie",
        name: "Économie de Nourriture (Food)",
        description:
          "Produire de la Nourriture pour l'animer en 4/4 (Tough Cookie), grossir Ravenous Squirrel ou recycler votre cimetière.",
        cards: [
          "Tough Cookie",
          "Vinereap Mentor",
          "Ravenous Squirrel",
          "Honest Rutstein",
          "Tireless Provisioner",
        ],
      },
      {
        category: "Go-Wide",
        name: "Nuée de Jetons & Boosts",
        description:
          "Multiplier les jetons puis convertir chaque arrivée en marqueurs +1/+1 ou en dégâts directs imparables.",
        cards: [
          "Rosie Cotton of South Lane",
          "Mighty Mutanimals",
          "A Killer Among Us",
          "Arabella, Abandoned Doll",
          "Case of the Gateway Express",
        ],
      },
      {
        category: "Card Advantage",
        name: "Draw-Two & Contrôle Dimir",
        description:
          "Piocher 2 cartes pendant le tour adverse ou le vôtre (Deduce, Brainstorm, Indices) pour inonder la table de jetons et ramener Sneaky Snacker gratuitement.",
        cards: ["Mischievous Mystic", "Sneaky Snacker", "Shoreline Looter", "Deduce", "Brainstorm"],
      },
    ],
    signatureCombos: [
      {
        name: "Oni-Cult Anvil + Marionette Apprentice + Artefacts Jetables",
        category: "Moteur Attrition",
        difficulty: "Modulaire",
        howItWorks:
          "Sacrifiez un artefact (Piggy Bank, Chromatic Star, Mishra's Bauble ou un jeton Construct) à Oni-Cult Anvil pour drainer 1 PV et recréer un Construct 1/1. Marionette Apprentice ajoute 1 perte de PV supplémentaire à chaque artefact/créature qui quitte le jeu, transformant chaque tour en machine à drainer sans même attaquer.",
        cards: [
          "Oni-Cult Anvil",
          "Marionette Apprentice",
          "Experimental Synthesizer",
          "Piggy Bank",
          "Deadly Dispute",
        ],
        kryptonites: {
          summary:
            "Détruire Oni-Cult Anvil (artefact) dès sa pose coupe la source récurrente de jetons et de drain.",
          cards: ["Thraben Charm", "Citizen's Crowbar", "Witch Enchanter", "Kappa Tech-Wrecker"],
        },
      },
      {
        name: "Sunpearl Kirin / Nurturing Pixie + Permanents à ETB",
        category: "Moteur Tempo / Value",
        difficulty: "Facile à assembler",
        howItWorks:
          "Posez Thraben Inspector, Novice Inspector, Cryogen Relic ou Annex Sentry tôt, puis remontez-le avec Sunpearl Kirin (Flash !) ou Nurturing Pixie pour le rejouer : vous recyclez vos indices, piochez sur les jetons remontés par Kirin et prenez le contrôle du ciel.",
        cards: [
          "Sunpearl Kirin",
          "Nurturing Pixie",
          "Thraben Inspector",
          "Novice Inspector",
          "Cryogen Relic",
          "Annex Sentry",
        ],
        kryptonites: {
          summary:
            "Removals instantanés sur les petits volants et removals de masse/anti-volants cassent la chaîne de tempo.",
          cards: ["Cut Down", "Nowhere to Run", "Iroh's Demonstration", "Bitter Triumph"],
        },
      },
      {
        name: "Mischievous Mystic / Sneaky Snacker + Pioche Instantanée",
        category: "Moteur Draw-Two",
        difficulty: "Facile à assembler",
        howItWorks:
          "Brainstorm, Deduce, Shoreline Looter ou un jeton Indice déclenchent Mischievous Mystic dès la 2e carte piochée (y compris pendant le tour adverse !). Sur la 3e carte piochée du tour (ex. Brainstorm ou Lórien Revealed), tous les Sneaky Snacker de votre cimetière reviennent gratuitement en jeu !",
        cards: [
          "Mischievous Mystic",
          "Sneaky Snacker",
          "Brainstorm",
          "Deduce",
          "Shoreline Looter",
          "Lórien Revealed",
        ],
        kryptonites: {
          summary:
            "Tuer le payoff avant qu'il ne génère des jetons et exiler Sneaky Snacker du cimetière.",
          cards: ["Thraben Charm", "Armored Scrapgorger", "Cut Down", "Feed the Cycle"],
        },
      },
      {
        name: "Rosie Cotton of South Lane + Producteurs de Jetons Multiples",
        category: "Explosion Go-Wide",
        difficulty: "Facile à assembler",
        howItWorks:
          "Chaque jeton créé (créature, Food, Indice, Trésor !) déclenche Rosie Cotton pour poser un marqueur +1/+1 sur une créature. Enchaînée avec A Killer Among Us (3 jetons), Hop to It (3 Lapins) ou Mighty Mutanimals, votre board gagne +3/+3 à +6/+6 dès l'arrivée.",
        cards: [
          "Rosie Cotton of South Lane",
          "A Killer Among Us",
          "Hop to It",
          "Mighty Mutanimals",
          "Quina, Qu Gourmet",
        ],
        kryptonites: {
          summary:
            "Les dégâts de zone sur les petites créatures et le removal immédiat sur Rosie Cotton brisent l'effet boule de neige.",
          cards: ["Iroh's Demonstration", "Bitter Triumph", "Fell", "Nowhere to Run"],
        },
      },
      {
        name: "Arabella, Abandoned Doll + Go-Wide / Jetons ≤ 2 Force",
        category: "Finisher Direct Boros",
        difficulty: "Facile à assembler",
        howItWorks:
          "Chaque fois qu'Arabella attaque, elle inflige X dégâts à l'adversaire (et vous fait gagner X PV) où X est le nombre de créatures de force ≤ 2 que vous contrôlez — AVANT les bloqueurs ! Associée aux jetons de Heroic Reinforcements, Mechanized Ninja Cavalry ou Hop to It, elle tue même si le sol est bloqué.",
        cards: [
          "Arabella, Abandoned Doll",
          "Heroic Reinforcements",
          "Mechanized Ninja Cavalry",
          "Case of the Gateway Express",
          "Shocking Sharpshooter",
        ],
        kryptonites: {
          summary:
            "Arabella a 3 d'endurance et aucune protection : éliminez-la à vue en éphémère avant la déclaration des attaquants.",
          cards: ["Cut Down", "Nowhere to Run", "Fell", "Bitter Triumph"],
        },
      },
      {
        name: "Tough Cookie + Vinereap Mentor / Tireless Provisioner (Food Beatdown)",
        category: "Moteur Food",
        difficulty: "Facile à assembler",
        howItWorks:
          "Vinereap Mentor et Tireless Provisioner génèrent des jetons Food en continu. Au lieu de seulement gagner 3 PV, Tough Cookie les anime en 4/4 attaquants pour {2}{G}, pendant que Ravenous Squirrel grossit à chaque Food sacrifiée.",
        cards: [
          "Tough Cookie",
          "Vinereap Mentor",
          "Tireless Provisioner",
          "Ravenous Squirrel",
          "Honest Rutstein",
        ],
        kryptonites: {
          summary:
            "Détruire Tough Cookie ou gérer les artefacts Food empêche Golgari de convertir ses ressources en pression.",
          cards: ["Thraben Charm", "Citizen's Crowbar", "Bitter Triumph", "Annex Sentry"],
        },
      },
    ],
    kryptonites: [
      {
        threat: "Contre Artefacts Rakdos / Izzet & Moteurs Food Golgari",
        advantage: "Gestion d'artefacts modale",
        explanation:
          "Dans un cube où presque tous les archétypes créent des artefacts (Indices, Food, Trésors, Constructs, Oni-Cult Anvil), les cartes modales qui détruisent un artefact/enchantement en main deck sans jamais être mortes sont des mines d'or.",
        cards: [
          "Thraben Charm",
          "Citizen's Crowbar",
          "Witch Enchanter",
          "Kappa Tech-Wrecker",
          "Hivespine Wolverine",
        ],
      },
      {
        threat: "Contre Récursion Orzhov, Sneaky Snacker & Cimetière Golgari",
        advantage: "Hate de cimetière intégrée",
        explanation:
          "Thraben Charm, Armored Scrapgorger et Elspeth's Nightmare nettoient le cimetière en gardant toute leur utilité en partie standard, neutralisant Sneaky Snacker et les retours d'Honest Rutstein ou Hero of the Dunes.",
        cards: ["Thraben Charm", "Armored Scrapgorger", "Elspeth's Nightmare"],
      },
      {
        threat: "Contre Boros / Selesnya Go-Wide & Petits Volants Azorius",
        advantage: "Removals économiques & Sweepers légers",
        explanation:
          "Cut Down, Nowhere to Run (qui ignore Défense talismanique et Parade !) et Iroh's Demonstration punissent les courbes ultra-basses avant qu'Arabella ou Rosie Cotton ne prennent le dessus.",
        cards: ["Cut Down", "Nowhere to Run", "Iroh's Demonstration", "Fell", "Bitter Triumph"],
      },
    ],
  },

  [CUBE_KEYS.HUGUES]: {
    title: "Présentation du Cube & Conseils Stratégiques",
    subtitle: "Huge's Pauper Cube 354 cartes • La pureté tactique des communes sans Fast Mana",
    presentation:
      "Le Pauper Cube de Hugues est un hommage vibrant aux purs fondamentaux de Magic : 100 % cartes communes, zéro fast mana dégénéré, zéro planeswalker. Ici, chaque point de vie, chaque phase de combat et chaque échange 2-pour-1 comptent double. Les archétypes phares sont de grands classiques du Pauper : Blink/Rejeu Azorius (Kor Skyfisher, Mulldrifter), Dimir Ninjutsu & Ombre, Pestilence Attrition, Tortured Existence Golgari, Auras Hexproof Selesnya, Extorsion Orzhov, Red Deck Wins et Ramp Simic.",
    keyFacts: [
      {
        label: "Taille du Cube",
        value: "354 cartes communes (quasi-totalité ouverte en draft = archétypes très lisibles)",
      },
      {
        label: "Niveau de Puissance",
        value: "Pauper pur (100 % communes, combats tactiques et card advantage à l'usure)",
      },
      {
        label: "Tour Pivot",
        value: "T4.5 - T5 (Double-spelling, moteurs 2-pour-1 et bascule de l'avantage de cartes)",
      },
      {
        label: "Fixation de Mana",
        value: "Bouncelands (Karoo), Terrains engagés & Prophetic Prism",
      },
    ],
    rulesOfDraft: [
      {
        icon: "🎯",
        title: "La Courbe de Mana est Reine",
        description:
          "En Pauper, rater son tour 2 ou 3 est très coûteux. Visez une courbe dense à 1–3 manas (CMC moyen 2.4–2.8) pour développer le plateau tout en gardant de quoi interagir.",
      },
      {
        icon: "💎",
        title: "Maximiser les Échanges 2-pour-1",
        description:
          "Sans bombes rares qui gagnent seules, la victoire s'arrache par l'avantage de cartes : Mulldrifter, Kor Skyfisher, Man-o'-War, Chittering Rats, Thraben Inspector et la Monarchie (Thorn of the Black Rose) font toute la différence.",
      },
      {
        icon: "⚖️",
        title: "Optimiser les Bouncelands (Karoo)",
        description:
          "Les Bouncelands produisent 2 manas sur une seule carte (un vrai +1 en cartes !), mais arrivent engagés et vous exposent au tempo adverse. Anticipez vos tours d'aggro avant d'en jouer trop.",
      },
      {
        icon: "🛡️",
        title: "Garder des Réponses aux Menaces Clés du Format",
        description:
          "Lightning Bolt, Cast Down, Snuff Out, Journey to Nowhere, Mana Leak et Daze sont indispensables — et n'oubliez pas une réponse aux enchantements (Pestilence, Auras, Tortured Existence) !",
      },
    ],
    keyPackages: [
      {
        category: "Value & Rejeu",
        name: "Blink & Rejeu d'Arrivées en Jeu",
        description:
          "Remonter vos permanents à effet d'arrivée (Mulldrifter, Man-o'-War, Thraben Inspector, Prophetic Prism) avec Kor Skyfisher et Deputy of Acquittals.",
        cards: [
          "Mulldrifter",
          "Kor Skyfisher",
          "Deputy of Acquittals",
          "Man-o'-War",
          "Thraben Inspector",
        ],
      },
      {
        category: "Tempo & Évasion",
        name: "Ninjutsu & Créatures à Ombre",
        description:
          "Attaques imblocables à bas coût (Faerie Seer, Dauthi Slayer, Looter il-Kor) converties en pioche continue avec Ninja of the Deep Hours.",
        cards: [
          "Ninja of the Deep Hours",
          "Faerie Seer",
          "Dauthi Slayer",
          "Looter il-Kor",
          "Daze",
          "Snuff Out",
        ],
      },
      {
        category: "Attrition & Verrou",
        name: "Pestilence & Crypt Rats",
        description:
          "Balayer toutes les petites créatures de la table et drainer les deux joueurs tout en protégeant votre propre bloqueur.",
        cards: [
          "Pestilence",
          "Guardian of the Guildpact",
          "Crypt Rats",
          "Gray Merchant of Asphodel",
          "Thorn of the Black Rose",
        ],
      },
      {
        category: "Cimetière & Récursion",
        name: "Tortured Existence & Cycling",
        description:
          "Transformer chaque créature en main en n'importe quelle créature de votre cimetière pour {B} et épuiser les ressources adverses.",
        cards: [
          "Tortured Existence",
          "Gravedigger",
          "Grim Harvest",
          "Krosan Tusker",
          "Twisted Abomination",
        ],
      },
      {
        category: "Aggro & Voltron",
        name: "Selesnya Auras & Hexproof",
        description:
          "Empiler Ancestral Mask, Armadillo Cloak et Ethereal Armor sur une créature protégée pour gagner la course aux points de vie.",
        cards: [
          "Silhana Ledgewalker",
          "Ancestral Mask",
          "Armadillo Cloak",
          "Ethereal Armor",
          "Rancor",
        ],
      },
    ],
    signatureCombos: [
      {
        name: "Guardian of the Guildpact + Pestilence (Le Verrou Pauper)",
        category: "Verrou Pauper",
        difficulty: "Combo 2 cartes",
        howItWorks:
          "Pestilence se sacrifie à la fin du tour s'il n'y a plus aucune créature en jeu. Mais Guardian of the Guildpact a Protection contre le monocolore — et Pestilence est noir (monocolore) ! Le Gardien ne prend donc JAMAIS aucun dégât de Pestilence, maintient l'enchantement en jeu indéfiniment, rase toutes les créatures adverses chaque tour et termine la partie aux dégâts directs.",
        cards: ["Guardian of the Guildpact", "Pestilence", "Crypt Rats"],
        kryptonites: {
          summary:
            "Détruire l'enchantement Pestilence, contrer l'une des deux pièces ou tuer avec des sorts multicolores (Terminate, Agony Warp) qui contournent la protection contre le monocolore !",
          cards: ["Disenchant", "Kor Sanctifiers", "Terminate", "Mana Leak", "Qasali Pridemage"],
        },
      },
      {
        name: "Ninja of the Deep Hours + Faerie Seer / Ombre (Moteur Tempo)",
        category: "Synergie Clé Tempo",
        difficulty: "Facile à assembler",
        howItWorks:
          "Attaquez au tour 2 avec Faerie Seer (vol T1), Dauthi Slayer (ombre) ou Thraben Inspector. Une fois les bloqueurs déclarés (aucun bloqueur), activez Ninjutsu {1}{U} : vous infligez 2 dégâts, piochez une carte et récupérez Faerie Seer en main pour rejouer Scry 2 et recommencer !",
        cards: ["Ninja of the Deep Hours", "Faerie Seer", "Dauthi Slayer", "Snuff Out", "Daze"],
        kryptonites: {
          summary:
            "Tuer le Ninja dès qu'il arrive (ou tuer l'attaquant T1 avant la déclaration des attaquants) empêche le moteur de pioche de démarrer.",
          cards: ["Lightning Bolt", "Cast Down", "Disfigure", "Tragic Slip"],
        },
      },
      {
        name: "Kor Skyfisher / Deputy of Acquittals + Mulldrifter / Man-o'-War",
        category: "Moteur 2-pour-1",
        difficulty: "Facile à assembler",
        howItWorks:
          "Remontez un permanent à effet d'arrivée (Mulldrifter, Man-o'-War, Sea Gate Oracle, Thraben Inspector, Prophetic Prism ou même un Journey to Nowhere) avec Kor Skyfisher ou Deputy of Acquittals (en Flash pour sauver une créature d'un removal !). Vous accumulez un avantage de cartes massif dans les airs.",
        cards: [
          "Kor Skyfisher",
          "Deputy of Acquittals",
          "Mulldrifter",
          "Man-o'-War",
          "Prophetic Prism",
        ],
        kryptonites: {
          summary:
            "Mettre la pression très vite au sol (Red Deck Wins / Gruul) avant que la machine à 2-pour-1 n'ait le temps de dépenser son mana.",
          cards: ["Lightning Bolt", "Fireblast", "Kird Ape", "Blastoderm", "Pestilence"],
        },
      },
      {
        name: "Tortured Existence + Créatures à Value / Récursion",
        category: "Moteur Cimetière",
        difficulty: "Modulaire",
        howItWorks:
          "Pour un seul mana noir ({B}), Tortured Existence échange une créature de votre main contre n'importe quelle créature de votre cimetière. Vous pouvez ainsi rejouer Crypt Rats, Gray Merchant of Asphodel, Chittering Rats ou Krosan Tusker (cyclé pour piocher + chercher un terrain) à l'infini en fin de partie.",
        cards: [
          "Tortured Existence",
          "Crypt Rats",
          "Gray Merchant of Asphodel",
          "Krosan Tusker",
          "Gravedigger",
        ],
        kryptonites: {
          summary:
            "Détruire l'enchantement Tortured Existence coupe immédiatement toute la récursion.",
          cards: ["Disenchant", "Kor Sanctifiers", "Qasali Pridemage", "Wickerbough Elder"],
        },
      },
      {
        name: "Silhana Ledgewalker + Armadillo Cloak / Ancestral Mask (Voltron Hexproof)",
        category: "Combo Voltron",
        difficulty: "Facile à assembler",
        howItWorks:
          "Silhana Ledgewalker possède Défense talismanique (inciblable par les removals adverses) et ne peut être bloquée que par le vol. Équipez-la d'Armadillo Cloak (lien de vie virtuel + piétinement) ou d'Ancestral Mask / Ethereal Armor pour créer une menace géante quasi impossible à tuer ni à courser.",
        cards: [
          "Silhana Ledgewalker",
          "Armadillo Cloak",
          "Ancestral Mask",
          "Ethereal Armor",
          "Rancor",
        ],
        kryptonites: {
          summary:
            "Les effets qui ne ciblent pas (Pestilence, Crypt Rats, Evincar's Justice) ou les destructions d'enchantements sur l'Aura elle-même !",
          cards: [
            "Pestilence",
            "Crypt Rats",
            "Evincar's Justice",
            "Disenchant",
            "Qasali Pridemage",
          ],
        },
      },
      {
        name: "Sprout Swarm & Capsize (Moteurs de Rappel Infinis)",
        category: "Finisher Late-Game",
        difficulty: "Carte autonome",
        howItWorks:
          "Sprout Swarm (Convocation + Rappel) utilise vos propres Saprobiontes 1/1 pour payer son coût : passé 5 créatures en jeu, vous créez des jetons gratuitement à chaque fin de tour adverse jusqu'à submerger le board. Capsize avec Rappel ({6}) renvoie un terrain ou une menace par tour jusqu'au verrou total.",
        cards: ["Sprout Swarm", "Capsize"],
        kryptonites: {
          summary:
            "Contrer le sort avec Rappel (il va alors au cimetière et ne revient plus en main !) ou nettoyer les jetons avec Pestilence.",
          cards: ["Mana Leak", "Lose Focus", "Condescend", "Pestilence", "Evincar's Justice"],
        },
      },
    ],
    kryptonites: [
      {
        threat: "Contre Selesnya Auras, Pestilence & Tortured Existence",
        advantage: "Gestion d'enchantements",
        explanation:
          "En Pauper, les enchantements dominants (Pestilence, Tortured Existence, Armadillo Cloak, Ancestral Mask, Pillory of the Sleepless) décident souvent de la partie. Jouer 1 à 2 créatures/sorts anti-enchantements en deck principal est un énorme avantage.",
        cards: [
          "Disenchant",
          "Kor Sanctifiers",
          "Qasali Pridemage",
          "Wickerbough Elder",
          "Orim's Thunder",
        ],
      },
      {
        threat: "Contre Guardian of the Guildpact (Protection contre le monocolore)",
        advantage: "Sorts multicolores & Artefacts",
        explanation:
          "Presque tous les bloqueurs et removals du cube sont monocolores et rebondissent sur le Gardien. Les cartes multicolores (Terminate, Agony Warp, Pillory of the Sleepless, Qasali Pridemage) et les créatures artefacts sont ses seules vraies kryptonites.",
        cards: [
          "Terminate",
          "Agony Warp",
          "Pillory of the Sleepless",
          "Qasali Pridemage",
          "Fire // Ice",
        ],
      },
      {
        threat: "Contre White Weenie, Dimir Ninjas & Go-Wide (Sprout Swarm)",
        advantage: "Sweepers noirs",
        explanation:
          "Pestilence, Crypt Rats et Evincar's Justice nettoient les créatures à 1–2 d'endurance (Faerie Seer, Dauthi, Saprobiontes, Silhana Ledgewalker) sans avoir besoin de cibler.",
        cards: ["Pestilence", "Crypt Rats", "Evincar's Justice"],
      },
      {
        threat: "Contre Red Deck Wins & Gruul Stompy",
        advantage: "Gain de vie & Bloqueurs 2-pour-1",
        explanation:
          "Lone Missionary, Armadillo Cloak, Gray Merchant of Asphodel, Aven Riftwatcher et l'Extorsion cassent les calculs de burn de Red Deck Wins.",
        cards: [
          "Lone Missionary",
          "Aven Riftwatcher",
          "Armadillo Cloak",
          "Gray Merchant of Asphodel",
          "Prismatic Strands",
        ],
      },
    ],
  },
};

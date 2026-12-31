# DraftMaster & LMCDEU Domain

Canonical vocabulary of DraftMaster, the site of the LMCDEU (_Les Magiciens : Cube Digital Extended Universe_). Drafting and playing vocabulary belongs to Veillée.

## Product Scope

**LMCDEU**:
_Les Magiciens : Cube Digital Extended Universe_. The umbrella of the community cubes (Titou Tribal, Nico's Candyshop, Hugues Pauper…), their players, and the applications that serve them.

**DraftMaster**:
Le site : la vitrine des cubes, les comptes des joueurs, la collecte de leurs parties et le référentiel des cubes et des cartes. On n'y drafte pas et on n'y joue pas.
_Avoid_: application, jeu, simulateur

**Veillée**:
L'application où l'on drafte et où l'on joue, avec ses adversaires, son coach et Lumen. Elle vit dans son propre dépôt et recopie les cartes depuis DraftMaster.
_Avoid_: client web, MTGClient

**Lumen**:
Le compagnon Magic Arena du joueur, livré avec Veillée. Il observe ses parties, le conseille en direct et peut les envoyer à DraftMaster.
_Avoid_: MTGCompagnon, bot, tracker

**Mes matchs**:
L'espace du site où un joueur retrouve les parties et les drafts envoyés par Lumen et Veillée, avec ses statistiques. Privé par défaut.
_Avoid_: Mur des Records, qui garde les anciens drafts du site

**Cube d'Arena**:
Un cube publie par Wizards sur Magic Arena, documente pour le coach de Lumen et jamais presente sur le site.
_Avoid_: Arena Peasant Plus, qui est un cube de la communaute

**Calibration**:
Les réglages nommés et versionnés de la note pour le deck, par exemple `community-cubes@1` et `arena-powered@1`. Le calcul et ses réglages vivent dans Veillée ; le site ne fait que publier le paquet signé.
_Avoid_: moteur, algorithme

**Draft homologué**:
An archived draft completed on the former site without coaching. It remains eligible for the Mur des Records, which no longer accepts new entries.
_Avoid_: Expert draft, competitive draft, Certified Draft

**Score de deck**:
The five-axis evaluation stored with an archived draft. The site displays it and never recomputes it.
_Avoid_: Draft score, match score, global score

**Axes de deck**:
The five dimensions of a Score de deck: Puissance, Synergie, Courbe, Mana, and Interaction.
_Avoid_: Kiviat metrics, performance stats

**Affinité d'archétype**:
The cube-specific association between a card and a supported game plan. A card may have several affinities, but raw power alone never creates one.
_Avoid_: Card archetype when referring to a universal property of the card

**Rôle d'archétype**:
The function a card serves inside one Affinité d'archétype. A Carte clé is a build-around, major payoff, or combo piece worth three Synergy points; a Carte support is an enabler, tribal body, bridge, or required resource worth one point.
_Avoid_: Objective card role, tier, power role

## Cubes and Archives

**Snapshot de cube**:
An immutable, versioned copy of a cube list. Every Session de draft is tied to exactly one snapshot so its card pool remains reproducible.
_Avoid_: Live cube, current cube list

**Liste physique**:
The versioned list of exact printings the guild actually owns for a cube, edited in Cartes.
_Avoid_: Shared cube, workshop list

**Proposition de cube**:
A complete cube drawn up from a member's idea: name, one archetype per color pair, card list, figures and reserves. It is not saved, and becomes a Cube de guilde only when a member confirms it.
_Avoid_: Draft cube, generated cube

**Cube de guilde**:
A cube created in the app from a Proposition de cube. It is shown like a published cube, but its archetypes were written by the AI and never reviewed.
_Avoid_: Custom cube, AI cube, published cube

**Session de draft**:
One archived execution of a draft on the former site, tied to a fixed Snapshot de cube and seed.
_Avoid_: Game, run

**Journal de draft**:
The immutable record kept with an archived Session de draft.
_Avoid_: Debug log, activity log

**Pick du jour**:
One first pick from a 15-card pack shared by the whole guild for one calendar day in Paris, played without starting a draft. A member's pick is final once recorded.
_Avoid_: Draft solo, quiz, mini draft

**Take**:
The short reason a member gives for a pick, in their own words. It is never generated and never attributed to someone who did not write it.
_Avoid_: Commentaire du Coach, analyse

**Voix**:
A French summary of what a renowned player publicly said about a card or a drafting principle, tied to that player's own dated video or article. It is never a quote, an imitation or an endorsement.
_Avoid_: Citation, Take, avis de l'IA

**Quiz**:
A ten-question round about the cards of one cube: recognise an illustration, find the card behind an effect, give a mana cost, or guess a recorded Voix. Missed questions return in later rounds; progress stays in the browser.
_Avoid_: Examen, Pick du jour

# Mindset de draft Cube dans MTGCoachDraft

Ce document décrit la couche portable de principes et de signaux tactiques de draft Cube ajoutée au moteur partagé **MTGCoachDraft** (ADR 0001 et ADR 0002), sans modifier les notes numériques ni les calibrations existantes (`community-cubes@1`, `arena-powered@1`).

## Principes directeurs (`CUBE_DRAFT_PRINCIPLES`)

Source de référence : `src/domain/coaching/draft-mindset.ts`.

1. **S’engager sur un plan et fermer la fenêtre** (`commit-to-plan`) — En cube, rester ouvert trop longtemps dilue le deck ; mieux vaut verrouiller un plan cohérent et dérouler sa stratégie que courir deux plans à la fois.
2. **Valoriser les cartes gratuites** (`free-cards`) — Cartes à 0 mana, sorts alternatifs gratuits et terrains utilitaires fluidifient le deck, nourrissent les synergies et facilitent le double sort.
3. **Privilégier l’interaction à 1 mana** (`one-mana-interaction`) — Un removal ou une défausse à 1 mana surclasse souvent un tour 3 ou 4 ordinaire ; commencer à agir seulement au tour 3 coûte cher.
4. **Respecter la courbe pour faire double sort** (`multi-spell-curve`) — Baisser la courbe pour lancer deux sorts par tour, surveiller les créneaux saturés (surtout 2 et 3 manas) et ne pas surpayer les tours 3 remplaçables.
5. **Pas de haut de courbe sans accélération** (`heavy-without-ramp`) — Ne pas empiler de sorts à 4 manas ou plus sans accélération de mana précoce.
6. **Assurer le mana des deux couleurs d’abord** (`mana-before-splash`) — Sécuriser les fetchlands et bilands non engagés des deux couleurs principales avant tout splash.
7. **Équilibrer menaces, réponses et recharge** (`threats-vs-answers`) — Combiner pression active, interaction peu chère et moyens de recharger la main.
8. **Éviter les combos étroites et pièges conditionnels** (`avoid-narrow-traps`) — Ne pas prendre une carte faible pour en améliorer une seule autre ; se méfier des combos fragiles.
9. **Prendre l’universel, faire tourner le spécifique** (`wheel-discipline`) — En début de booster (picks 1 à 7), sécuriser ce que toute la table veut (mana rapide, fetchlands, cartes gratuites, interactions à 1 mana) et laisser tourner les cartes lourdes ou de niche.

## Contrat ABI v1 (rétrocompatible)

Le paquet `MTGCoachDraft` (`src/mtgcoachdraft/index.ts`, distribué via `GET /api/mtgcoachdraft/v1`) conserve exactement ses entrées existantes et ajoute :

- `CUBE_DRAFT_PRINCIPLES` : liste immuable des 9 principes en français.
- `analyzeDraftMindset({ priorPool, offeredCards, evaluated?, packNumber, pickNumber })` : renvoie `{ primaryCue, signals }`.
- `tableMindset(cube)` : même signature que `table(cube)` pour **MTGClient (Veillée)**. `const advise = MTGCoachDraft.tableMindset(cube); const { primaryCue, signals } = advise(prior, pack);`
- `answerDraftRequest(request, findGuide)` : inchangé par défaut. Quand `request.mindset === true`, chaque élément de `items` contient en plus `mindset: { primaryCue, signals }` (avec `cardIds` mappés sur les identifiants Arena).

## Diffusion par client

- **DraftMaster** : calculé dans `src/coach-advice/draft-coach-service.ts`, injecté dans `src/coach-advice/draft-advice-prompt.ts` et affiché dans le panneau de coaching du Solo Draft (`src/web/solo-draft.js`, bloc « Réflexe Cube »).
- **Lumen** : principes dans `data/arena-cubes/arena_powered/guide.json` et les consignes IA (`src/lumen/coach.ts`, `src/lumen/texts.ts`) ; signaux demandés via `companion/moteur.py` (`mindset=True`), relayés dans `companion/lecture.py` et `companion/commentaire.py`. Dégradation silencieuse tant que le paquet signé `mtgcoachdraft/v1.json` n’a pas été republié.
- **MTGClient (Veillée)** reçoit le titre du signal dans le champ facultatif `cue` du rang 1 de `table(cube)(prior, pack)`. Le panneau reste utilisable sans signal. L’API `tableMindset` expose aussi le détail pour les consommateurs qui le souhaitent. Installer le client compatible une première fois pour voir ce titre. Les mises à jour signées suivantes reprennent ce contrat.

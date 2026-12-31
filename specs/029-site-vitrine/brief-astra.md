# Brief : retirer le jeu du site DraftMaster

Tu travailles dans une copie git isolée. Lis d'abord `docs/adr/0003-roles-du-site-et-de-l-application.md` et
`specs/029-site-vitrine/spec.md` : les exigences E1 à E7 sont le contrat. Lis `AGENTS.md`.

## À supprimer (fichiers, routes, écrans, styles, tests, fixtures, scripts, commandes npm)

- Drafts : `src/solo-draft`, `src/multiplayer-draft`, `src/draft`, `src/bots`, `src/simulation`, `src/coach-advice`,
  `src/cli/simulate-draft.ts` et ce qui ne sert qu'à lui, `src/web/solo-draft.js`, `src/web/multiplayer-draft.js`.
- Tournois : `src/tournaments`, `src/lumen/tournament-results.ts`, `src/web/tournaments.js`, `src/web/tournament-print.*`.
- Deck Lab et photos : `src/deck-lab`, `src/deck-photos`, `src/web/deck-lab.js`, `src/web/deck-photo-upload.js`.
- Ancien compagnon TypeScript : `src/companion/server.ts`, `companion-state.ts`, `log-watcher.ts`, `coach-prompts.ts`,
  `web/`. Garde `llm-router.ts` et `card-resolver.ts`.
- Dans `src/cube-workshop`, `src/random`, `src/storage`, `scripts/`, `package.json`, `vitest*.config.ts`,
  `.github/workflows` : tout ce qui n'a plus aucun appelant. Vérifie chaque cas par recherche, ne devine pas.

## À garder intact

- `mtgcoachdraft/`, `src/mtgcoachdraft/`, `src/cli/draft-engine.ts`, `src/domain/coaching/`, `companion/` et leurs tests :
  un autre agent s'en occupe juste après. **N'y touche pas**, sauf pour retirer un test qui importe un module supprimé.
- `src/lumen` (hors tournois), `src/veillee`, `src/daily-pick`, `src/cube-creation`, `src/cubes`, `src/cards`,
  `src/proxy-scans`, tout `data/`, toutes les migrations de `supabase/`.
- Les blocs `home-cube-card` de `src/web/index.html` et `src/web/cube-art.js` : un export externe les lit.
- Les imports de listes, le Quiz, le Pick du jour, les cubes de guilde (création, consultation, proxies).

## À adapter

1. **Records en lecture seule.** `/api/leaderboard`, `/api/deck/:id`, `/api/magiciens`, `/api/reports`, `/reports/*` et la
   lecture des drafts dans Admin continuent. Déplace dans `src/storage/` les seuls types nécessaires de `solo-draft-types.ts`,
   et supprime les fonctions d'écriture sans appelant. La fenêtre qui montre un deck partagé (`openDeckShowcaseModal`,
   aujourd'hui dans `solo-draft.js`) devient un petit module à elle.
2. **Menu** : retire Draft Solo, Draft Multi, Tournois, Deck Lab (barre et menu mobile). « Les 8 Bots » devient
   « Les Magiciens » : ce sont les personnages que l'on affronte dans Veillée.
3. **Anciennes adresses** `/draft`, `/multi`, `/tournaments`, `/deck-lab` (chemin et ancre) : vue Accueil, adresse remplacée par `/`.
4. **Routes d'API retirées** : 404 en JSON, comme les autres routes inconnues.
5. **Accueil** : remplace le bouton « Drafter ce cube en solo » et les autres appels au draft. Ajoute, juste après le booster
   d'ouverture, une section sobre « Veillée » : on drafte contre les Magiciens, un coach explique chaque choix, on joue la
   série ensuite ; l'application se demande à Tristan pour l'instant. Pas de lien de téléchargement, il n'y en a pas.
   Reprends les classes et variables existantes, aucun nouvel effet. Lisible à 360 px.
6. **Boutons « Drafter » ailleurs** (fiche d'un cube, cubes de guilde, cartes, admin) : retirés. Un cube de guilde garde
   « Voir et modifier les cartes » et les proxies.
7. **Mes matchs** : retire le panneau des tournois et son appel, côté client et serveur.
8. `styles.css` : retire les blocs dont aucune classe n'existe plus dans `index.html` ni dans un module JS restant.
   Vérifie par recherche avant chaque retrait ; dans le doute, garde.

## Tests

- Supprime les tests des fonctions retirées. N'affaiblis aucun test d'une fonction gardée : adapte-le à la nouvelle réalité.
- Ajoute un test d'intégration : routes retirées en 404 JSON, `/draft` et ses semblables servent la page, records lisibles,
  aucune méthode d'écriture acceptée sur le classement.
- Commandes : `npx tsc --noEmit`, `npx eslint .`, `npx prettier --check ...` (voir `package.json`), `npx vitest run`.
  Les parcours navigateur seront lancés par l'orchestrateur : adapte les fichiers `tests/browser` sans les exécuter.

## Règles

- Pas de commit, pas d'écriture git, pas de réseau, aucun fichier hors de ce dossier.
- Pas de code mort, pas de commentaire « supprimé », pas de drapeau de désactivation.
- Ne touche ni à `AGENTS.md`, ni à `CONTEXT.md`, ni à la constitution, ni aux `docs/`.
- Termine par un compte rendu : ce qui a été retiré, ce que tu as gardé par doute, le résultat exact de chaque commande.

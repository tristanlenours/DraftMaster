# QA Evidence — Socle transversal et Solo Draft Coach

**Date**: 2026-09-09
**Statut**: gate automatisé vert ; couverture navigateur minimale sur toutes les surfaces produit.

## Couverture produit minimale

| Module | Preuve automatisée | Niveau actuel |
| --- | --- | --- |
| Accueil | Ouverture de `/` dans Chromium, vue visible, aucune erreur navigateur | Smoke |
| Les Cubes | Ouverture de `/cubes`, vue visible, aucune erreur navigateur | Smoke |
| Card Explorer | Ouverture de `/cards`, filtre `Ancient Tomb`, score 31, modale et fallback image Scryfall après 404 local | Parcours critique |
| Les 8 Bots | Ouverture de `/bots`, vue visible, aucune erreur navigateur | Smoke |
| Draft Solo | Ouverture de `/draft`, lancement, 15 images françaises chargées après 404 local, voisin qui fournit le prochain booster, zoom mobile refermable, sélection et validation du premier pick | Parcours critique |
| Mur des Records | Ouverture de `/records`, vue visible, aucune erreur navigateur | Smoke |
| Administration | Ouverture de `/admin`, vue visible, aucune erreur navigateur | Smoke |
| Draft Multi | Ouverture de `/multi`, vue visible, aucune erreur navigateur | Smoke |
| Tournois | Ouverture de `/tournaments`, vue visible, aucune erreur navigateur | Smoke |
| Moteur, bots, coaching, cubes, CLI, rapports, stockage | 322 tests unitaires, contractuels, intégration et E2E Vitest | Comportemental |

## Garde-fous ajoutés

- `npm run check` exécute désormais les tests navigateur après le formatage, le lint, le typage, Vitest, la couverture et l'audit des rapports.
- La CI exécute les parcours navigateur dans Chromium sur Ubuntu et vérifie explicitement les rapports générés.
- Les seuils globaux bloquent une régression sous 80 % de statements, 65 % de branches, 85 % de fonctions ou 80 % de lignes.
- Le flux d'intégration Draft Solo injecte des chemins temporaires pour les rapports, les drafts admin et le leaderboard. Il prouve aussi que `data/admin-drafts.json` reste inchangé.
- Les artefacts Playwright locaux sont ignorés par Git.

## Commandes et résultats

```text
npm run check
  Prettier: OK
  ESLint: OK
  TypeScript: OK
  Vitest: 56 fichiers, 322 tests passés
  V8: 86.56 % statements, 72.43 % branches, 91.33 % functions, 87.68 % lines
  Rapports seed 42: 24 boosters, 21 bombes, 360 décisions tracées
  Playwright Chromium: 14 tests passés

npm run test:performance
  1 fichier, 2 tests passés

git diff --check
  Aucune erreur
```

## Limites restantes assumées

- Accueil, Cubes, Bots, Records, Admin, Multi et Tournois n'ont pour l'instant qu'un smoke navigateur ; leurs interactions détaillées ne sont pas encore couvertes de bout en bout.
- Les fichiers JavaScript client sont exercés par Playwright mais ne contribuent pas au pourcentage V8, qui mesure actuellement `src/**/*.ts`.
- Le fallback hors-ligne Supabase est testé, mais aucun environnement Supabase distant n'est sollicité par cette QA locale.
- L'installation initiale de Chromium reste nécessaire avec `npx playwright install chromium`; la CI l'installe automatiquement avec ses dépendances système.

## Navigation entre cubes et cartes — 20 décembre 2026

Archify 3.4 a identifié les cycles d'import `app.js` ↔ `cubes-view.js` et
`card-explorer.js` ↔ `card-modal.js`. Après délégation de la navigation du
panneau Cubes, seul le second subsistait. Après extraction de `card-ranking.js`
et transfert des actions de la fiche vers `app.js`, le contrôle ne relève
plus de cycle dans les 43 modules web. Une seconde vérification des imports
et réexports statiques par l'API TypeScript confirme ce résultat.

```powershell
node "$HOME/.codex/skills/archify/bin/archify.mjs" code-analysis check src/web --language ts --fail-on error
npm run test:browser -- tests/browser/cube-card-navigation.spec.ts --workers=1
```

Les deux parcours ajoutés passent avant et après la modification sous Edge.
Le premier vérifie le passage de la fiche du cube Nico à son explorateur.
Le second ouvre Mother of Runes, change de cube puis revient au premier
et lance une recherche en cliquant sur le nom d'une carte partenaire.

Sur 67 tests Playwright, 63 ont réussi au premier passage avec trois workers
et deux ont été ignorés. Les deux tests restants, galerie et atelier de proxies,
ont réussi en série sans changement de délai.

Vitest avec couverture et quatre workers a validé 1 038 tests et en a ignoré
trois. Les deux échecs concernaient `draft-facts.test.ts`, en cours de
modification pendant la vérification. Les 19 tests de ce fichier ont ensuite
réussi isolément. TypeScript, les contrôles de données et les rapports passent.
Le contrôle global reste incomplet sur un état unique du dépôt, avec des
signalements ESLint et Prettier dans les fichiers de coaching `draft-facts`.

## Vérification des explications du coach du 20 décembre 2026

Le [rapport de contrôle](../../docs/research/coach-facts-2026-12-20.md) documente deux drafts complets en direct, les rejeux à choix constants et les erreurs restantes. Les 203 tests ciblés de coaching, Companion et régression du premier booster passent, dont 20 tests de contrôle des faits. TypeScript, ESLint et Prettier vérifiés sur le périmètre concerné. La revue humaine reste ouverte.

## Coûts simultanés et signaux de roue du 20 décembre 2026

Le [rapport de séquençage](../../docs/research/coach-sequences-2026-12-20.md) détaille un draft complet en direct et deux rejeux de 45 picks sans changement de carte. Les 209 tests ciblés de coaching, Companion et régression du premier booster passent, ainsi que TypeScript et ESLint sur le périmètre concerné. La revue humaine reste ouverte.

## Validation structurée des interactions du 21 décembre 2026

Le [rapport de validation](../../docs/research/coach-interactions-2026-12-21.md) documente 45 picks en direct, neuf comparaisons à pool constant et le rejeu complet après correction du faux positif sur Bayou. Les 223 tests ciblés de coaching, Companion et régression du premier booster passent. La revue humaine reste ouverte.

## Mana et synergies tribales du 21 décembre 2026

Le [rapport de contrôle](../../docs/research/coach-mana-tribes-2026-12-21.md) documente deux drafts complets, trois comparaisons à pool constant et deux rejeux sans changement de pick. Les 231 tests ciblés passent, ainsi que TypeScript et ESLint sur les fichiers concernés. La revue humaine reste ouverte.

## Coûts et zones du 21 décembre 2026

Le [rapport de contrôle](../../docs/research/coach-costs-zones-2026-12-21.md) documente trois comparaisons à pool constant, un draft complet et deux rejeux de 45 picks. Les 241 tests ciblés passent, ainsi que TypeScript et ESLint sur les fichiers concernés. La revue humaine reste ouverte.

## Terrains engagés et routage du 21 décembre 2026

Le [rapport de contrôle](../../docs/research/coach-land-entry-2026-12-21.md) documente le diagnostic sur six picks, un draft complet, quatre cas appariés et deux rejeux sans changement de pick. Les 247 tests ciblés passent, ainsi que TypeScript et ESLint sur les fichiers concernés. La revue humaine reste ouverte.

## Sorts à coût X du 21 décembre 2026

Le [rapport de contrôle](../../docs/research/coach-free-x-2026-12-21.md) documente deux appels à pool constant, un draft complet et deux rejeux de 45 picks. Les 253 tests ciblés passent, ainsi que TypeScript et ESLint sur les fichiers concernés. La revue humaine reste ouverte.

## Choix imposés et fetchlands du 21 décembre 2026

Le [rapport de contrôle](../../docs/research/coach-forced-fetch-2026-12-21.md) documente un draft complet, deux appels à pool identique et deux rejeux de 45 picks. Les trois derniers picks sont traités sans requête. Les 262 tests ciblés passent, ainsi que TypeScript et ESLint sur les fichiers concernés. La revue humaine reste ouverte.

## Valeur de mana des cartes citées du 22 décembre 2026

Le [rapport de contrôle](../../docs/research/coach-mana-value-2026-12-22.md) détaille les comparaisons à pool constant, un draft complet et deux rejeux de 45 picks. Les 269 tests ciblés passent, ainsi que TypeScript et ESLint sur les fichiers concernés. La revue humaine reste ouverte.

## Correctifs d'audit — 2026-12-22

Chaque correctif a d'abord un test rouge, puis vert.

- Deck : un même exemplaire drafté ne peut plus être soumis plusieurs fois (`solo-draft-result.test.ts`).
- Résultat : deux soumissions simultanées donnent un seul résultat verrouillé et un seul jeu de rapports (`solo-draft-result.test.ts`).
- Sauvegarde : 8 écritures simultanées de la même session réussissent et gardent la dernière (`solo-draft-store.test.ts`).
- Mur des Records : 10 ajouts simultanés sont tous conservés ; un fichier illisible est mis de côté en `.corrupt-<date>` au lieu d'être écrasé (`leaderboard.test.ts`).
- Serveur : un cookie, une URL ou un en-tête `Host` invalide n'arrête plus le processus (`server-malformed-requests.test.ts`).
- Reprise : la sauvegarde contient la liste du cube distribuée et les picks des bots. Une partie en cours reprend donc à l'identique après la publication d'une autre liste ou d'autres scores (`solo-draft-restore.test.ts`). Une sauvegarde qui ne peut pas être rejouée répond 409 `SESSION_NOT_RESTORABLE` et reste sur disque (`solo-draft-http.test.ts`).
- Archive admin : ajouts simultanés conservés, fichier illisible mis de côté en `.corrupt-<date>` (`admin-drafts.test.ts`).
- Connexion : corps limité à 16 Kio, 10 échecs par client sur 15 minutes puis 429, cookie `Secure` en HTTPS (`login-protection.test.ts`).
- Coach : les accents coupés entre deux paquets réseau sont conservés, pour Gemini, OpenRouter et JEV (`llm-router.test.ts`).

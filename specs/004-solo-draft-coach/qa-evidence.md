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

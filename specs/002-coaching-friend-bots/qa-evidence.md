# Suppression du cycle entre score et explication

## Architecture

Le 20 décembre 2026, Archify 3.4 a détecté le même cycle au niveau des
imports et des modules entre `dynamic-score.ts` et `coaching-explainer.ts`.
Après extraction de `color-profile.ts`, les 16 fichiers de `src/domain/coaching`
ne présentent plus de cycle. Les huit avertissements restants concernent
la complexité de fonctions déjà présentes avant la modification.

Commande de contrôle depuis la racine du dépôt, avec Archify installé dans le profil Codex

```powershell
node "$HOME/.codex/skills/archify/bin/archify.mjs" code-analysis check src/domain/coaching --language ts --fail-on error
```

Le contrôle étendu à la copie de travail de `src`, `scripts` et `tests` retrouve
les deux cycles web connus, entre `app.js` et `cubes-view.js`, puis entre
`card-explorer.js` et `card-modal.js`.

## Non-régression

- Les 16 déclarations des deux fichiers d'origine sont identiques après déplacement, hors imports et réexports. Les chemins d'import publics restent disponibles.
- La sortie de `node scripts/demo-coaching-pack.ts` est identique avant et après pour les 11 cartes du booster de démonstration (P1P5), classement, scores et explications compris.
- `npm run reports:verify` valide les 360 décisions du draft de référence (graine 42).
- `npm run test:coverage -- --maxWorkers=4` termine avec 1 021 tests réussis, 3 ignorés et 84,67 % des lignes couvertes. Le premier passage en parallèle avait rencontré quatre dépassements de délai et une connexion interrompue.
- Sous Edge, 62 tests Playwright ont réussi au premier passage, 2 ont été ignorés et le test de galerie `tests/browser/proxy-gallery.spec.ts:35` a réussi en relance isolée, sans modification du délai.
- TypeScript, ESLint et Prettier ont validé les fichiers concernés. Les contrôles ont été vérifiés en plusieurs passes pendant que le service de conseil, le routeur IA et leurs tests évoluaient dans le dépôt.

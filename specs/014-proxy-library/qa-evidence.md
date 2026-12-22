# Studio Proxy et maybeboards

## Parcours vérifié le 12 décembre 2026

- Ouvrir /proxies sur la maybeboard du cube actif. Rechercher sans accents dans la bibliothèque globale, puis ajouter au panier ou à la liste locale du cube. La liste manuelle est distincte du rapport IA et accessible depuis Cartes. Le panier reste lié à la session.
- La recherche Scryfall par nom utilise le nom anglais en cas d’ambiguïté. Ouvrir Prints, filtrer par code et numéro, contrôler le texte FR et choisir le rendu. Certaines cartes sans texte imprimé FR nécessitent une correction manuelle.
- Pour Lotus Petal, choisir Originale (MPS 15, Scryfall b2279cb1-089f-4c41-ae96-41837ed57822). Le catalogue local a été ajusté manuellement. Une recuration complète peut changer cette sélection. Le texte d’ambiance est une adaptation française propre à cette illustration.
- Le test de traduction échouait avant l’ajout de la formulation Oracle moderne. Vitest ciblé sur proxy-scans, rendu web, HTTP et intégration des suggestions, 110 tests réussis. TypeScript et ESLint ciblé vérifiés.
- Playwright, tests/browser/proxy-*.spec.ts. Le cas optionnel utilise PETAL_QA (dm-mps15.png et dm-t.svg locaux) et PETAL_OUTPUT. Contrôle du PNG et du PDF généré par Chromium, une page A4 avec image intégrée de 1490 × 2080 px. La source est le scan 745 × 1040, le texte est recomposé. Imprimer à 100 % en taille réelle. Pas de test papier.

## Option Gemini

Le processus serveur doit recevoir SITE_PASSWORD, GEMINI_API_KEY et PROXY_GEMINI_ENABLED=1. Redémarrer avec ces variables et l’authentification active. Les utilisateurs authentifiés peuvent alors déclencher une génération payante après confirmation. Limite d’une requête par minute par processus. Ne pas exposer cette option sur un site ouvert.

Le recto est envoyé à Gemini 3 Pro Image en mode édition 4K. Relire l’épreuve, notamment les symboles et crédits. La validation affecte le PNG, le ZIP et la planche pour cette édition et ce texte durant la session. Le retour à la source reste possible. Tests avec réponses simulées uniquement. Accès au modèle, facturation et fidélité réelle restent à valider.

## Netteté du Canaliseur d’Éther, DMU 42

Commande de reproduction et de contrôle : `npx playwright test tests/browser/proxy-mana.spec.ts`. Un scan réel optionnel en cache et deux cas synthétiques exercent le sélecteur français et le téléchargement PNG.

Avant correction, les symboles de mana du scan réel étaient agrandis sans recomposition. L’effacement touchait 2 457 pixels du cartouche de force/endurance et 737 pixels de l’emblème d’édition dans les zones comparées. Les trois scénarios échouaient.

Après correction, les deux cartouches sont conservés pixel pour pixel sur le scan réel. Le PNG 1490 × 2080 contient les aplats des deux SVG. En cas de symbole manquant, le coût entier est conservé. La recomposition vise les coûts simples et les cadres M15 alignés. Les mises en page spéciales conservent le coût imprimé.

92 tests Vitest Proxy et 10 scénarios Playwright Proxy réussis, avec les deux scans réels locaux. TypeScript, ESLint ciblé et contrôle des espaces réussis. Vérification visuelle de l’aperçu et du coût à taille native. Pas de tirage papier.

## Routage HTTP des proxies — 20 décembre 2026

Archify 3.4 a mesuré la copie de travail, y compris les routes de l’atelier
déjà présentes localement. La complexité cyclomatique de
`createProxyScansHttpHandler` passe de 270 à 8 et sa taille de 1 068 à 34
lignes. Le maximum dans les modules `http-*.ts` est de 22 pour
`handlePrints` et `parseChange`. Le seuil d’avertissement est de 25.

Le routeur distingue 14 chemins exacts et 3 préfixes. Les caches du catalogue,
des impressions et de MPC, ainsi que les verrous de traduction et
d’agrandissement, sont créés par instance du gestionnaire.

### Vérifications reproductibles

```powershell
node "$HOME/.codex/skills/archify/bin/archify.mjs" code-analysis check src/proxy-scans --language ts --fail-on error --out "$env:TEMP/archify-proxy"
npm run test -- tests/integration/proxy-scans-http.test.ts tests/unit/proxy-scans tests/unit/cube-workshop tests/unit/web/proxy --maxWorkers=4
```

- Les 109 tests ciblés initiaux passent avant extraction. Les cinq nouveaux
  cas de chemins inconnus passent avant et après. Les 114 tests ciblés
  passent après extraction.
- Les 22 tests HTTP passent également après ajout des assertions sur les
  rejets de variantes et de texte français invalides. Ces trois rejets
  conservent le catalogue à l’octet près.
- Une comparaison locale ponctuelle entre l’ancien et le nouveau gestionnaire
  a donné les mêmes résultats sur 328 cas, avec et sans autorisation
  d’écriture. Elle compare la prise en charge, le statut, les en-têtes, le
  corps hors horodatages et les appels simulés au réseau et à la sauvegarde.
- Sous Edge, 65 scénarios Playwright ont réussi au premier passage avec deux
  workers. Deux scénarios optionnels ont été ignorés (galerie Scryfall en
  direct et scan MPS réel).
- TypeScript, les contrôles de données, les rapports de référence et les
  contrôles ESLint et Prettier ciblés passent. Le dernier passage global
  Vitest avec couverture a donné 1 058 réussites, 3 tests ignorés et un
  échec dans `draft-interactions.test.ts`. Les 7 tests de ce fichier ont
  ensuite réussi seuls. Le coaching évoluait pendant la vérification.
  ESLint et Prettier ont signalé les fichiers `draft-interactions` lors de
  leur dernier passage global. Le contrôle global reste donc non validé
  sur une version unique du dépôt.

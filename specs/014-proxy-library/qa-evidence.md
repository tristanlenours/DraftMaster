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

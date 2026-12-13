# Vérification du 12 décembre 2026

Sur la branche locale feat/proxy-retexture-fr, sans déploiement.

- 146 tests Vitest réussis dans 18 fichiers. Périmètre tests/unit/cube-workshop, tests/unit/web/proxy, tests/unit/proxy-scans, intégrations proxy-scans-http, web-upgrade-advisor et web-navigation-mobile-qa.
- 27 tests Playwright réussis avec deux workers sur les suites proxy, deck-lab et upgrade-switcher. Les épreuves facultatives utilisent des scans locaux. Vérifications à 360 et 375 px.
- TypeScript, ESLint ciblé sur les fichiers TypeScript concernés et git diff --check ciblé réussis. La suite complète npm run check n’a pas été exécutée.
- Géométrie testée avant correction avec une marge de 12 mm sur A4 et un verso vide intermédiaire. Deux colonnes et 42 mm de marge réelle. Relecture du PDF natif et vérification d’un déplacement de 1 mm, contrôle du blocage hors feuille. Classement testé avec quatre profils de résolution, langue et contours.
- Vérification indépendante du PDF du Pétale de lotus MPS 15 via pdfinfo et pdftoppm. Une page A4 de 595,276 × 841,89 points. Image de 2980 × 4160 pixels, matrice de placement de 178,583 × 249,449 points, soit 63 × 88 mm. Rendu visuel vérifié à 600 et 1200 ppp.
- Deux sessions privées et répertoire temporaire. Refus sans authentification, rejet d’un projet incomplet, publication d’un Lotus noir français, ouverture dans une autre session et restauration du format A5, de la luminosité à 112 % et de l’image partagée.
- Import depuis Deck Lab de 2 Lingering Souls, 5 Island et 1 Lightning Bolt en réserve. Le test vérifie huit exemplaires puis neuf après ajout du jeton. L’appel réel au service Scryfall pour Lingering Souls a retourné Spirit, zéro référence manquante. Écart de collection vérifié sur 544 exemplaires fournis pour 545 attendus. La suggestion de remplacement peut être envoyée au panier sans modifier la liste.
- Les réponses Gemini sont simulées. Les raccourcis des decks solo et multijoueur ne disposent pas de test de bout en bout dédié dans cette passe. L’impression physique, la tenue en mémoire de très gros lots et la persistance sur l’hébergement restent à valider.

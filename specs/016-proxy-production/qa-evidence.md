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

# Corrections d’impression du 22 décembre 2026

Sur la branche locale codex/018-cartes-cubecobra, sans commit ni déploiement.

- Coûts de mana : 67 fiches de `data/cards/items` étaient en notation Arena (`oW`, `o1oR`) et le symbole imprimé était effacé. Fiches réparées, seul `manaCost` change. `cards:facts:verify` refuse désormais cette notation. Le moteur remet aussi dans l’ordre les coûts écrits à l’envers (`{W}{1}`) et ne traite plus un coût illisible comme un coût nul.
- Recto-verso : dos DraftMaster, image du membre ou aucun dos. Les cartes double face gardent leur propre verso.
- PDF : images JPEG qualité 95, option sans perte conservée.
- Panier, éditions, langues, décalages et projet partagé ouvert conservés au rechargement. Ouvrir un projet demande donc confirmation quand le panier restauré n’est pas vide.
- Repères par carte : coins ou contour arrondi, couleur et épaisseur réglables, dans l’aperçu et le PDF.

Export réel de 45 cartes de Titou Tribal, 600 ppp, recto-verso, Chrome, un seul essai avant et après :

| Mesure | Avant | Après |
| --- | --- | --- |
| Poids du PDF | 181,6 Mo | 32,2 Mo |
| Création du PDF | 11,5 s | 5,1 s |
| Aperçu | 25,6 s | 20,9 s |
| Pages de verso vides | 4 | 0 |
| Panier après rechargement | vide | 45 cartes |

« Inspectrice de Thraben » a été relue à l’œil : le symbole blanc est présent. Les autres cartes réparées n’ont pas été relues une à une. L’impression sur papier, l’alignement réel du recto-verso et les lots de plusieurs centaines de cartes restent à valider.

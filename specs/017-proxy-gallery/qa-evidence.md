# QA du 13 décembre 2026

- Tests rouges avant implémentation sur la présence des six illustrations puis sur la réservation d’une place historique.
- 147 tests Vitest réussis sur 19 fichiers des suites proxy, atelier, navigation et recommandations. Tests du remplacement de vote, de deux confirmations simultanées, du rejet sans mutation d’un lot partiellement invalide et de la persistance après réouverture.
- 19 scénarios Playwright réussis sur les suites proxy et upgrade-switcher, dont les preuves facultatives de Foudre, du Pétale de lotus et du Canaliseur d’Éther. Deux sessions isolées ont vérifié l’accès privé, les votes, le retrait, la sélection persistante, les favoris indépendants, le classement des exemplaires déclarés et la largeur de page à 360 px.
- Vérification visuelle de six illustrations de Foudre à partir des données réelles Scryfall. La sélection inclut l’illustration de 1993. La capture hors connexion à la guilde présente les favoris locaux. Pour reproduire la capture, définir GALLERY_PROOF sur un dossier local et lancer npx playwright test tests/browser/proxy-gallery.spec.ts.
- Revue de la version précédente et des changements de l’atelier dans [le rapport d’audit](audit.md). Les tests de régression couvrent le changement global d’illustration dans le PDF, l’usage du clavier, le décalage d’une carte personnalisée après partage et le refus d’écriture sans protection du site.
- Contrôle final dans une copie isolée de 4190fde1 avec les seuls changements de l’atelier et le scan DMU local. `npm run check` réussi avec Node 26.13.1 et trois workers Vitest. 1 001 tests Vitest réussis, trois ignorés, 85,07 % de lignes couvertes et 64 scénarios Playwright réussis. Le formatage, ESLint, TypeScript, les données et les rapports de draft ont passé les contrôles du dépôt.
- Gemini simulé. Pas d’impression physique, de déploiement ou de test multi-instance.

## Livraison du 13 décembre 2026 après synchronisation avec main

Le [ticket de suivi #122](https://github.com/tristanlenours/DraftMaster/issues/122) a été ouvert après l’implémentation. La version vérifiée associe `ad785fb4` à `main` au commit `5fce442d`. Les arbres Git de `4190fde1` et de la fusion de la PR #120 (`321cffbe`) sont identiques. Les dix fichiers en conflit ont conservé la version de décembre. Le fichier de verrouillage et les quatre fichiers du Coach sont identiques à ceux de `main`.

- Dans une copie isolée avec Node 26.13.1 et npm 11.19.0, `npm run check` réussit. Vitest avec trois workers compte 1 004 réussites et trois tests OCR réels ignorés. Couverture de 85,07 % des lignes et de 71,67 % des branches sur le périmètre configuré.
- Chromium compte 62 scénarios réussis et deux ignorés (galerie Scryfall en direct et épreuve MPS facultative). Le scan local DMU est inclus dans la vérification.
- `npm run test:performance` réussit sur les quatre tests isolés. `git diff --cached --check origin/main` ne signale aucun écart.

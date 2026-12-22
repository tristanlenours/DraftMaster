# Audit de Cartes et de la maybeboard · 14 décembre 2026

Base de comparaison sur `origin/main` à `ac3de43d40dbd2b8105c646c3d0a2cf8422df4c1`. Les deux relectures indépendantes ont porté sur les mêmes modifications locales avant correction. Pour vérifier le périmètre livré depuis la branche dédiée, utiliser `git diff ac3de43d40dbd2b8105c646c3d0a2cf8422df4c1...HEAD`.

## Standards

Quatre écarts aux règles du dépôt ont été corrigés.

1. **Accessibilité des lignes** (constitution V). La couleur et le survol ne suffisaient pas pour identifier la rareté sur écran tactile ou en lecture seule. La ligne affiche une lettre et le nom de carte comporte une description accessible de la rareté, du coût et du tirage. Le focus revient au crayon quand la ligne reste visible après édition. Vérification dans `cards-workshop.spec.ts`.
2. **Contraste** (constitution V). Sur une ligne cochée, le crayon se distinguait mal du fond. Dans `cards-workshop.css`, le crayon et la lettre utilisent maintenant `#e7efff` sur `#38496a`.
3. **Refus sans mutation** (constitution II et AGENTS.md). Les tests manquaient pour le masquage d’une proposition partagée et le retrait d’une proposition absente. `workshop.test.ts` couvre les refus et `cards-workshop.spec.ts` compare l’état complet de l’atelier après trois refus HTTP.
4. **Traçabilité** (constitution I et étape 7). Le plan et l’analyse omettaient le critère 8. Ils précisent maintenant les priorités entre sources, les actions personnelles et les preuves de séparation des deux listes.

Deux observations de conception ont aussi été traitées. Cartes et Proxies partagent la fonction `maybeCards` pour réunir les propositions. La sélection du tirage et les commandes CSV sont isolées du contrôleur de sauvegarde dans `cards-workshop.js`.

## Spec

Quatre écarts à la [spécification](spec.md) ont été corrigés. Aucun ajout hors périmètre relevé.

1. **« Le visuel choisi doit suivre la carte jusque dans le panier »** (4 et 8). Rouvrir Proxies remplaçait le tirage de Fiery Confluence par celui du catalogue. Le tirage explicite reste prioritaire à la réouverture et dans le panier. Les ajouts personnels ordinaires de Proxies conservent leur sélecteur d’illustration. Vérification dans `cards-workshop.spec.ts` et `proxy-library.spec.ts`.
2. **« La maybeboard reste unique par identité Oracle et exclut les cartes déjà présentes dans le cube »** (8 et clarifications). Annuler un échange pouvait restituer un autre tirage ou laisser la même carte dans les deux listes. L’historique retient le tirage précédent et la restauration vérifie les exemplaires restants. Une suggestion retirée exige un nouvel ajout explicite. Les anciens échanges dépourvus de tirage antérieur utilisent le tirage enregistré dans l’échange.
3. **« Liste compacte par couleur »** (1 et 8). Certaines cartes recto verso sans couleurs globales apparaissaient en incolore. La recherche et l’import utilisent les couleurs du recto quand le champ global est absent. Le test `csv.test.ts` reproduit le cas.
4. **« Raretés des tirages »** (1). Cinq tirages spéciaux de Nico apparaissaient parmi les valeurs inconnues. Le filtre S les isole et le test navigateur vérifie le nombre de résultats et la lettre.

Les [preuves de vérification](qa-evidence.md) distinguent les tests locaux des contrôles externes. La CI et l’approbation humaine avant fusion restent à vérifier.

**Bilan** — Standards, quatre écarts et deux observations traités, dont le principal concernait l’accès à la rareté. Spec, quatre écarts corrigés, dont le plus grave pouvait substituer une autre illustration à l’impression.

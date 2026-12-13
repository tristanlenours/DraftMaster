# Cartes, impression et Draft solo

## Prise en main

Dans Cartes, choisir un cube puis Courbe de mana. Les barres mènent aux groupes de cartes. La case de chaque exemplaire alimente une sélection conservée entre filtres. Imprimer la sélection ouvre le panier en scans bruts. Le code d’extension, le numéro et la langue identifient le tirage. La préférence FR/EN reste utile pour les intitulés. L’image du tirage ne dépend pas de ce réglage.

L’ajout et le changement d’édition utilisent le sélecteur Scryfall EN/FR. Les écritures partagées nécessitent la protection de guilde existante (SITE_PASSWORD) et un volume persistant pour CUBE_WORKSHOP_DIR. Les anciennes révisions restent sur ce volume. Les opérations portent sur un exemplaire à la fois. Après suppression ou import, les anciens échanges restent visibles mais leur annulation est fermée car les emplacements ont changé.

## Échange de fichiers

Exporter CSV télécharge toute la liste principale. Pour revenir de CubeCobra, utiliser son export CSV, vérifier le nombre de lignes puis confirmer le remplacement de la liste du cube actif. Chaque exemplaire occupe une ligne. Les autres plateaux sont comptabilisés à part. Les images personnalisées déclenchent un refus pour éviter une substitution. Une ancienne carte sans numéro d’édition demande un choix dans Courbe de mana avant export.

Le format reprend les colonnes du [CSV public de Titou](https://cubecobra.com/cube/download/csv/6ht). La colonne finale Scryfall ID conserve notamment la langue lors d’un aller-retour DraftMaster. Un logiciel qui omet cet identifiant conserve le couple extension et numéro, sans garantie de langue. Le transfert se fait par fichier. Aucune écriture automatique sur CubeCobra.

## Images et résilience

Lancer `npm run cards:cache-workshop` sur le serveur qui héberge le volume des images, avec le même CUBE_WORKSHOP_DIR. La commande remplit `data/cards/images/proxy-cache` avec les JPEG et PNG des rectos et versos manquants. Les noms utilisent la même empreinte que la route d’impression. Utiliser `-- --cube titou_tribal` pour un seul cube, `-- --dry-run` pour compter les fichiers ou `-- --refresh` pour remplacer aussi les images déjà présentes. Garder ce dossier sur un disque persistant. Aucune tâche planifiée. Les données de catalogue et les images de draft existantes restent intactes.

Dans Cartes, les visuels sont chargés à la demande depuis le CDN Scryfall. En cas d’échec le navigateur demande la même impression au serveur. Celui-ci doit rester joignable. Les [consignes Scryfall](https://scryfall.com/docs/faqs/i-m-having-trouble-accessing-the-scryfall-api-or-i-m-blocked-17) distinguent le CDN des requêtes API. Les nouvelles éditions du CSV sont résolues par lots.

## Draft solo

La liste publiée est sélectionnée par défaut. Pour tester une révision, cocher « Tester la liste physique en entraînement ». Au moins 360 exemplaires identifiés sont nécessaires. Le contexte de coaching doit être disponible et chaque carte doit être couverte par le catalogue. Le profil utilisé est celui du cube publié. Le moteur ne crée pas de nouveaux rôles d’archétype pendant le draft.

L’atelier enregistre un Snapshot de cube dérivé avec sa provenance, son empreinte et la révision. La reprise utilise cet instantané. Le résultat ne peut être publié au Mur des records. Titou Tribal, Nico et Cédric disposent d’un profil utilisable. Hugues possède 354 exemplaires dans sa source publiée, et Arena Peasant Plus attend un instantané correspondant aux substitutions de terrains.

## Vérifications locales

`npm run check` réussi avec Node 26.13.1 et npm 11.19.0. Vitest compte 1 008 réussites et 3 tests ignorés. Playwright compte 63 réussites et 2 tests ignorés. `git diff --check` est propre. Les captures du parcours sont régénérées dans `test-results/cards-desktop.png` et `test-results/cards-mobile.png`.

- Lecture en mémoire de 545 exemplaires du CSV public 6ht. Aller-retour des cinq listes du dépôt avec conservation des identifiants, de l’ordre et des doublons. Cas de CSV malformé, visuel personnalisé et édition incohérente.
- Vitest vérifie les changements par exemplaire, l’atomicité des refus et l’historique. Une session d’entraînement de 360 cartes reprend après un pick, termine 45 picks, valide 40 cartes et refuse les deux voies de publication.
- Chromium vérifie la navigation clavier, le parcours à 1 280 et 360 px, l’ajout d’un deuxième tirage, la sélection des deux, les URL PNG demandées pour la planche, le démarrage de l’entraînement, le remplacement par CSV et le démarrage du cube de Nico. Les réponses Scryfall de ce parcours sont simulées.
- Simulation de la préparation du cache pour 4 926 images sur les cinq listes, dont 1 148 sur Titou Tribal. Le téléchargement de masse n’a pas été lancé.

## À confirmer

Réimport dans l’éditeur CubeCobra externe, reproduction sur papier à 100 %, stockage de production et revue humaine. Aucune donnée partagée de production n’a été modifiée.

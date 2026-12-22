# Cartes, impression et Draft solo

## Prise en main

Dans Cartes, la vue Liste s’ouvre par défaut pour le cube et la maybeboard. Les colonnes indiquent le nombre de cartes par couleur. Chaque groupe est trié par valeur de mana puis nom. Le survol montre le visuel, le nom ouvre la fiche et le crayon donne accès aux éditions et au retrait. Sur téléphone, les symboles de mana permettent de rejoindre directement une couleur.

Combiner la recherche et le type avec plusieurs coûts et raretés. Les choix d’un même groupe s’additionnent. Le filtre 0 vise les sorts à zéro, les terrains sont accessibles dans Type. Une lettre complète le liseré de rareté du tirage. « S » désigne les éditions spéciales et « ? » regroupe les autres raretés et les données manquantes. Pour les suggestions IA sans tirage choisi, la rareté provient du catalogue de parution quand l’extension correspond.

La maybeboard commune conserve les éditions choisies et les retraits dans la révision partagée. Réajouter une carte retirée permet de la retrouver. Cocher « Garder dans ce navigateur uniquement » enregistre un ajout personnel. Les modifications d’une ligne « Personnel » restent locales.

Le bouton Sélection affiche les cases des exemplaires imprimables. La sélection est conservée entre filtres. Imprimer la sélection ouvre le panier en scans bruts. Le code d’extension, le numéro et la langue identifient le tirage. La préférence FR/EN reste utile pour les intitulés. L’image du tirage ne dépend pas de ce réglage.

L’ajout et le changement d’édition utilisent le sélecteur Scryfall EN/FR. Les écritures partagées nécessitent la protection de guilde existante (SITE_PASSWORD) et un volume persistant pour CUBE_WORKSHOP_DIR. Les anciennes révisions restent sur ce volume. Les opérations portent sur un exemplaire à la fois. Après suppression ou import, les anciens échanges restent visibles mais leur annulation est fermée car les emplacements ont changé.

## Échange de fichiers

Exporter CSV télécharge toute la liste principale. Pour revenir de CubeCobra, utiliser son export CSV, vérifier le nombre de lignes puis confirmer le remplacement de la liste du cube actif. Chaque exemplaire occupe une ligne. Les autres plateaux sont comptabilisés à part. Les images personnalisées déclenchent un refus pour éviter une substitution. Une ancienne carte sans numéro d’édition demande un choix via le crayon avant export.

Le format reprend les colonnes du [CSV public de Titou](https://cubecobra.com/cube/download/csv/6ht). La colonne finale Scryfall ID conserve notamment la langue lors d’un aller-retour DraftMaster. Un logiciel qui omet cet identifiant conserve le couple extension et numéro, sans garantie de langue. Le transfert se fait par fichier. Aucune écriture automatique sur CubeCobra.

## Images et résilience

Lancer `npm run cards:cache-workshop` sur le serveur qui héberge le volume des images, avec le même CUBE_WORKSHOP_DIR. La commande remplit `data/cards/images/proxy-cache` avec les JPEG et PNG des rectos et versos manquants. Les noms utilisent la même empreinte que la route d’impression. Utiliser `-- --cube titou_tribal` pour un seul cube, `-- --dry-run` pour compter les fichiers ou `-- --refresh` pour remplacer aussi les images déjà présentes. Garder ce dossier sur un disque persistant. Aucune tâche planifiée. Les données de catalogue et les images de draft existantes restent intactes.

Dans Cartes, les visuels sont chargés à la demande depuis le CDN Scryfall. En cas d’échec le navigateur demande la même impression au serveur. Celui-ci doit rester joignable. Les [consignes Scryfall](https://scryfall.com/docs/faqs/i-m-having-trouble-accessing-the-scryfall-api-or-i-m-blocked-17) distinguent le CDN des requêtes API. Les nouvelles éditions du CSV sont résolues par lots.

## Draft solo

La liste publiée est sélectionnée par défaut. Pour tester une révision, cocher « Tester la liste physique en entraînement ». Au moins 360 exemplaires identifiés sont nécessaires. Le contexte de coaching doit être disponible et chaque carte doit être couverte par le catalogue. Le profil utilisé est celui du cube publié. Le moteur ne crée pas de nouveaux rôles d’archétype pendant le draft.

L’atelier enregistre un Snapshot de cube dérivé avec sa provenance, son empreinte et la révision. La reprise utilise cet instantané. Le résultat ne peut être publié au Mur des records. Titou Tribal, Nico et Cédric disposent d’un profil utilisable. Hugues possède 354 exemplaires dans sa source publiée, et Arena Peasant Plus attend un instantané correspondant aux substitutions de terrains.

## Vérifications locales

`npm run check` réussi le 14 décembre 2026 avec Node 26.13.1 et npm 11.19.0 dans la copie isolée de la branche. Vitest compte 1 011 réussites et 3 tests ignorés. Playwright compte 62 réussites et 3 tests ignorés (scan DMU local, galerie en ligne et scan MPS optionnel). Les captures sont régénérées dans `test-results/` pour le cube à 1 280, 1 920 et 360 px et pour la maybeboard à 360 px.

Le test Playwright du scan DMU a ensuite réussi séparément avec l’image du cache local. La galerie en ligne et le scan MPS restent non vérifiés.

- Chromium vérifie 545 exemplaires de Titou sur huit colonnes, dont 274 rares et 373 rares ou mythiques. Il combine type, coût, rareté et recherche, distingue les deux tirages de Champion of the Parish et vérifie le changement d’édition, l’annulation du retrait et sa confirmation.
- Sur la maybeboard, le même parcours change la rareté de Fiery Confluence en sélectionnant une impression simulée, la retire, recharge, l’ajoute à titre personnel, recharge, la retire puis la réajoute à la liste commune. La réponse de l’atelier reste identique avant et après les opérations personnelles. Après les opérations partagées et le retrait d’une suggestion IA, l’export CSV du cube est identique à celui de départ.
- Après réouverture de la maybeboard dans Proxies, l’image de Fiery Confluence conserve l’identifiant choisi jusque dans le panier. Le test vérifie aussi la description accessible, le retour du focus au crayon après une modification et les 5 tirages spéciaux du cube de Nico.
- Les trois commandes de modification ou retrait sur une suggestion déjà retirée renvoient HTTP 400 et la même révision. L’annulation d’un échange rétablit le tirage précédent uniquement si la carte a quitté le cube. Voir [le rapport d’audit](audit.md).

## Vérifications antérieures de l’atelier

- Lecture en mémoire de 545 exemplaires du CSV public 6ht. Aller-retour des cinq listes du dépôt avec conservation des identifiants, de l’ordre et des doublons. Cas de CSV malformé, visuel personnalisé et édition incohérente.
- Vitest vérifie les changements par exemplaire, l’atomicité des refus et l’historique. Une session d’entraînement de 360 cartes reprend après un pick, termine 45 picks, valide 40 cartes et refuse les deux voies de publication.
- Chromium vérifie la navigation clavier, le parcours à 1 280 et 360 px, l’ajout d’un deuxième tirage, la sélection des deux, les URL PNG demandées pour la planche, le démarrage de l’entraînement, le remplacement par CSV et le démarrage du cube de Nico. Les réponses Scryfall de ce parcours sont simulées.
- Simulation de la préparation du cache pour 4 926 images sur les cinq listes, dont 1 148 sur Titou Tribal. Le téléchargement de masse n’a pas été lancé.

## À confirmer

Réimport dans l’éditeur CubeCobra externe, reproduction sur papier à 100 %, stockage de production et revue humaine. Aucune donnée partagée de production n’a été modifiée.

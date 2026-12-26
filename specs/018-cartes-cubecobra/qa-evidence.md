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

## Papayou Cube · 26 décembre 2026

Le [mainboard 1itq2](https://cubecobra.com/cube/list/1itq2?view=mainboard) de Papayou correspond à la révision 153 du 12 décembre 2026. Le [JSON CubeCobra](https://cubecobra.com/cube/api/cubeJSON/1itq2) et le [CSV CubeCobra](https://cubecobra.com/cube/download/csv/1itq2) donnent chacun 817 lignes principales, avec 817 couples édition et numéro distincts. Winternight Stories (TDM 336) figure une fois dans ces deux listes malgré un champ `quantity` à 2. Les 251 lignes de maybeboard sont exclues.

- L’archive locale retient le mainboard et les informations du cube. Elle exclut les données de compte, les prix et les tags d’illustration. Les 249 finitions omises du JSON ont été complétées d’après le CSV. Le total est de 584 non-foil, 230 foil et 3 etched.
- Vérification par identifiant de tirage dans Scryfall, en lots de 75. Les 817 tirages correspondent aux identités Oracle, éditions, numéros et langues du JSON, avec 221 codes d’édition, 30 cartes recto verso et 18 noms alternatifs. Time Warp (STA 85) est en japonais. La révision initiale `2026-12-12.1` conserve les 77 écarts de finition et les 19 tirages numériques.
- Le catalogue associe 669 cartes existantes et 148 nouvelles fiches. Le profil de coaching compile 19 archétypes. Le tour pivot estimé à T3 est une hypothèse de jeu fondée sur le Power Nine, la réanimation et les accélérateurs. La liste contient 291 sorts de valeur de mana inférieure ou égale à deux. Les 246 sorts portant un tag de gestion, de contre, de défausse adverse ou de renvoi expliquent les 30,1 % d’interaction estimés.
- `npm run cube:validate -- --file data/cubes/papayou_cube/2026-12-12.1.json` valide les 817 instances. La simulation à huit avec la graine 42 retrouve les 360 identifiants de tirage des boosters et le draft solo conserve les 45 tirages choisis dans le pool.
- Chromium vérifie la sélection au clavier et à 360 px, les 817 lignes, la recherche par nom Oracle et le lien proxy de Mina Harker (VOW 331). Les images sont simulées dans ce test. Les contrôles hors ligne comparent les éditions du snapshot, de l’atelier, du CSV réexporté et des cartes préparées pour l’impression.

### Empreintes SHA-256 de la collecte

| Document | Empreinte |
| --- | --- |
| Réponse JSON originale | `7eaef34cb64e6c6d626fe30f0406c1a23de50e375217840f06f7f5797f9d0019` |
| Export CSV original | `ccd4d025ca3a9ecc9d238456056e46e47c7e9ee2bc4d1fb3d1bb687e75a0fc2a` |
| Archive du mainboard initial (révision 2026-12-12.1) | `3c19bd262637d670223a7058570d3ce80e61e992fb43ce882ddf4576cec0e326` |

### Résultats des contrôles

- Formatage, ESLint, TypeScript, contrôle des faits, profils de synergie, intégrité du coach, rapports de référence et `git diff --check` validés. Les 295 tests ciblés sur le catalogue, les cubes, le coaching, l’atelier et le Deck Lab passent.
- La commande globale `npm run check` n’a pas abouti en une passe. Le terminal utilisait Node 24 et plusieurs tests ont dépassé leurs délais sous charge. Les 21 fichiers Vitest concernés et le test Papayou ont été rejoués sous Node 26.13.1 avec deux workers et un délai par défaut de 25 secondes. Les 102 tests passent. Le seuil global de couverture V8 reste à confirmer.
- Chromium a validé 75 scénarios sur plusieurs exécutions, avec deux scénarios ignorés. Après suppression du rendu initial des vues masquées, les quatre tests des fichiers `cards-workshop.spec.ts` et `cube-card-navigation.spec.ts` repassent ensemble avec un seul worker.

### Révision papier locale `2026-12-12.2`

- Les [19 substitutions validées](papayou-finitions.md) ont les mêmes identifiants Oracle et d’illustration Scryfall que les PRM. Les 9 foils et 10 non-foils sont disponibles en papier dans la langue et la finition sélectionnées. Abrade PHOU 83 résout un écart. Les 76 autres écarts restent à vérifier.
- Les 817 références actives sont disponibles en papier. Les 798 autres exemplaires sont identiques à la révision initiale, hormis le préfixe de révision de leur identifiant. Le snapshot initial reste disponible pour la relecture.
- SHA-256 du mainboard local `dfdb2f02ff33eb53e58ed9a6c738dc40d1e05dcbbf3e2254ed49d3fb5df5d978`. Empreinte canonique du snapshot `8c84b81e928543d380563bc08ece3e9209e34e92e273afc1f68f3294ca13a3cf`.
- Sous Node 26.13.1, la validation du snapshot, les profils de synergie, le contrôle du coach, ESLint sur le test Papayou et TypeScript passent. Les 260 tests ciblés passent dans 34 fichiers, dont la comparaison des deux révisions, les contrôles de l’atelier, des proxies et du draft solo.

### Finitions papier · révision locale `2026-12-12.3`

- Le contrôle des finitions a d’abord échoué sur la révision précédente. Après correction, 75 changements de finition et un changement de tirage correspondent aux 76 lignes approuvées. Les 741 autres exemplaires restent identiques hors préfixe de révision.
- Les 817 tirages de l’atelier correspondent au snapshot validé et proposent la finition retenue dans Scryfall. Les 847 identifiants d’illustration restent identiques, y compris les deux faces de Nicol Bolas SLD 1158 foil. Les 13 tirages grand format hors sélection restent inchangés. Le CSV réexporté contient 518 non-foils, 294 foils et 5 etched.
- SHA-256 du mainboard local `53b221c2e0123d9c4ab8e7962e134bdd4e900a3fb8a37cc62bec679b9c9c6222`. Empreinte canonique du snapshot `fc1e7f0d6a5844c8230ed4bd30c14e12f81c8039f79575eadcfd0194a8b9fcf2`.
- Les 273 tests ciblés passent dans 38 fichiers sous Node 26.13.1. Les profils de synergie, le contrôle du coach, ESLint sur le test Papayou et TypeScript sur le code source et ce test passent. Le contrôle TypeScript global signale TS2353 dans `tests/browser/daily-pick.spec.ts` à la ligne 26 sur `dailyPickNow`.

### Lecture de la liste

| Règle                                                                                      | Preuve                                     |
| ------------------------------------------------------------------------------------------ | ------------------------------------------ |
| Un seul coût par groupe, séparé du suivant                                                 | `tests/browser/cube-color-columns.spec.ts` |
| Filtre par couleur, combiné aux autres filtres, réinitialisé, sans effet sur le Classement | `tests/browser/cube-color-columns.spec.ts` |
| Une couleur de fond par identité, contraste du nom d’au moins 4,5                          | `tests/browser/cube-color-columns.spec.ts` |
| Largeur partagée entre les types, aucun type perdu, ordre de lecture gardé                 | `tests/unit/web/type-columns.test.ts`      |
| Une seule colonne sur téléphone, barre collée sous l’en-tête, aucun débordement            | `tests/browser/cube-color-columns.spec.ts` |

Reste au relecteur : juger les teintes et l’empilement des petits types sur son écran.

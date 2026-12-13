# Atelier des cubes partagés

## Règles retenues

Tout membre connecté via le mot de passe de guilde peut modifier les cinq cubes. Les opérations portent sur la liste physique partagée dans DraftMaster. Le serveur lit le mainboard CubeCobra local au premier accès, en conservant chaque exemplaire, y compris les doublons de Titou et les 354 cartes du cube d’Hugues. Les échanges ne publient rien sur CubeCobra. Les snapshots de draft et les analyses précompilées gardent leur version publiée.

Dans Proxies, choisir une maybeboard puis « Accepter et imprimer ». Choisir la sortie obligatoire parmi les suggestions justifiées ou le reste de la liste. La confirmation remplace exactement cet exemplaire et prépare le panier personnel. « + Imprimer » permet de tester sans échange. « Actualiser » récupère les modifications des autres sessions. Le bouton des entrées permet de reconstituer un panier à partir des entrées encore présentes. Une annulation restaure le dernier échange actif. Les paniers restent personnels.

L’export texte contient une ligne par exemplaire. L’historique est collectif, sans identité individuelle garantie par le mot de passe commun. Les critères de notation, tiers et candidats IA proviennent encore du dernier traitement hors ligne. Une nouvelle analyse est nécessaire pour les réaligner.

## Exploitation

- Configurer SITE_PASSWORD. Sans protection, les écritures partagées et les appels IA sont désactivés.
- Monter un volume persistant pour CUBE_WORKSHOP_DIR. Le dossier par défaut est .cube-workshop dans le projet. Un fichier JSON par révision contient la liste et son historique. Le système de fichiers doit accepter les liens physiques. Utiliser une instance ou un volume réellement partagé. Ne pas utiliser un disque éphémère pour la production.
- Chaque requête porte la révision lue et une empreinte de la liste de départ. Le serveur refuse une version périmée par HTTP 409. Après un changement des données CubeCobra, redémarrer puis réconcilier la liste hors ligne en cas de divergence. Aucune réécriture automatique des sources.
- Configurer GEMINI_API_KEY pour la traduction du recto et PROXY_GEMINI_ENABLED=1 pour l’édition d’image. PROXY_TRANSLATION_ENABLED=0 désactive la traduction. Les frais sont portés par le compte serveur. Les symboles, nombres et sauts de ligne de la proposition sont contrôlés, la validation humaine reste nécessaire. Le texte est enregistré localement, avec partage explicite dans la bibliothèque de la guilde. L’épreuve image doit être validée avant export. La sélection reste dans la session et les versions partagées sont conservées sous CUBE_WORKSHOP_DIR/library.
- La langue peut être choisie par carte. Les feuilles A3, A4, A5, Letter, 10 × 15 cm ou personnalisées (80 à 600 mm par 100 à 900 mm) conservent le format de carte 63 × 88 mm. Sélectionner la même taille dans le pilote et imprimer à 100 %.

## Vérification locale initiale

140 tests Vitest ciblés réussis, typecheck et ESLint ciblé. Sept scénarios Playwright Proxy avec la preuve optionnelle du Pétale de lotus. Serveur de test isolé, deux sessions, écriture partagée, échange à 375 px, refus de révision obsolète, annulation, changement de cube, ajout commun, traduction de Black Lotus sans impression FR dans le catalogue et retour au rendu français après enregistrement. Réponses Gemini simulées. Pas de validation des crédits, des sorties Gemini réelles, de l’impression papier ou de la persistance en hébergement.

## Extension du 12 décembre 2026

- Contrôle avant impression. Le zoom affiche les dimensions décodées et la densité à 63 × 88 mm. L’alerte sous 300 ppp mesure la définition, sans garantir la netteté. Les tests comparent des pixels du mana, de l’illustration, des règles et du cartouche pour les cadres DraftMaster et 2015 standard. Sur les cadres spéciaux non reconnus, une alerte signale la retouche potentielle du recto entier.
- Bibliothèque privée. Deux sessions ont partagé puis récupéré la traduction et l’image validée. Un test sépare les éditions, déduplique un texte identique et rejette un PNG incomplet et une traduction invalide. Les clés de rendu incluent l’impression, le mode, le moteur et le texte applicable.
- Suivi des essais. Un avis est lié à un échange actif. Les pseudonymes sont déclaratifs. L’annulation conserve l’historique. Une révision obsolète est refusée.
- Analyse. Le retrait d’une carte modifie les effectifs et les tiers. Les sorties critiques sont écartées des conseils, les cartes intégrées quittent les suggestions. Les affinités des entrants issues de la maybeboard restent à confirmer et ne valident aucun minimum. Les profils stratégiques et les snapshots de draft publiés restent inchangés.

143 tests Vitest ciblés dans 17 fichiers et 10 scénarios Playwright proxy réussis. Typecheck et ESLint ciblé réussis. Contrôle visuel du coût du Canaliseur d’Éther DMU 42 et du PNG français du Pétale de lotus MPS 15, avec génération du PDF A4. Les deux scans proviennent du cache local. Gemini simulé, sans appel payant. Impression physique et hébergement persistant à valider.

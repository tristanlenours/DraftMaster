# Atelier d’impression de la guilde

## Impression

Dans Proxies, ouvrir Impression avancée, régler le papier dans le panier et charger ou enregistrer un profil nommé. Les profils sont propres au navigateur. Les planches appliquent luminosité, contraste, saturation et netteté. Les fichiers PNG individuels et le ZIP conservent les visuels sans correction d’imprimante. La résolution des compositions vaut 300, 600 ou 1200 ppp. Les scans bruts et les épreuves validées conservent leurs pixels.

Le format de coupe Magic reste de 63 × 88 mm. Les marges minimales déterminent le nombre de cartes sur la feuille centrée. Le verso est retourné sur le bord long. Les décalages de calibration concernent tout le verso, y compris les repères. Dans l’aperçu, sélectionner une carte pour modifier X et Y en millimètres. Les repères de la grille restent fixes lors d’un déplacement individuel. Une superposition ou un dépassement de feuille bloque les boutons d’export.

Télécharger le PDF crée un document PDF 1.7 dans le navigateur, avec les images RVB compressées sans perte et les repères vectoriels. Imprimer à taille réelle, sans ajustement automatique. Les gros lots à 1200 ppp peuvent exiger plusieurs gigaoctets de mémoire.

## Choix des images

Le sélecteur propose automatiquement une impression à partir des métadonnées, en privilégiant une impression française haute définition. La comparaison approfondie, lancée à la demande, télécharge jusqu’à quatre scans et deux images MPC. Elle classe les fichiers décodables selon leur définition (40 points plafonnés à 600 ppp), un indice de contours à échelle commune (40), la langue française (15) et la présence d’une épreuve partagée de cette impression (5). L’indice est sensible à la texture de l’illustration. La définition du fichier ne prouve pas sa résolution optique d’origine. La validation visuelle reste nécessaire. La comparaison ne lance aucun traitement Gemini.

## Projets privés

Chaque partage enregistre une version indépendante, avec les images des faces activées, les textes, les éditions, les quantités, les décalages et le profil. Le serveur stocke les images PNG par empreinte SHA-256 et les manifestes JSON dans `CUBE_WORKSHOP_DIR/projects`. Prévoir un volume persistant, des sauvegardes et une surveillance de l’espace disponible. L’échec d’une publication après envoi d’images peut laisser des fichiers sans manifeste. Aucun nettoyage automatique n’est effectué.

L’API privée `/api/proxy-scans/projects` liste les projets par GET, lit un manifeste avec le paramètre id ou un PNG avec asset, et accepte les images puis le manifeste par POST JSON. Les utilisateurs connectés au site partagent le même accès. Les visuels rouverts sont figés pour que le rendu survive aux changements de catalogue. On peut revenir à une édition locale, ajuster la mise en page et publier une autre copie.

## Préparation de soirée

Les fiches, suggestions, Deck Lab et decks de draft permettent d’envoyer des cartes au panier. Les imports MTGA prennent en compte la réserve et les terrains de base. Les noms non résolus restent visibles. Le panneau Préparer la prochaine soirée propose les suggestions et les entrées non imprimées. Le suivi des impressions est déclaré manuellement et local à cet appareil, par cube et par identité Oracle. Les cartes manquantes sont calculées par différence avec une liste possédée collée au format MTGA, doublons compris.

Les jetons utilisent uniquement les relations de Scryfall via des lots de 75 identifiants. Le studio propose un exemplaire par identité, à ajuster selon la partie. Les cartes sans relation documentée peuvent nécessiter un ajout manuel. La préparation en français utilise le mode hybride et signale les textes à revoir. Elle ne dépense pas de crédits Gemini.

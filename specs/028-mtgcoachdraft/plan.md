# Plan
Conserver evaluatePack et les deux calibrations de 027. Extraire le classement déterministe de draft-coach-service. Livrer la même source TypeScript à Node sur le site et sous forme de module autonome signé Ed25519 aux deux applications Windows. Contrôler sa reproductibilité en CI. Garder les caches hors dépôt. Déclencher le téléchargement anonyme indépendamment du calcul. Réutiliser les assistants de Lumen et le compte appareil de Veillée. Aucune clé fournisseur dans le client.

## Critères vérifiables

- Vérifier le sélecteur d'assistant nommé, accessible par clavier et sans débordement horizontal à 360 et 457 px, puis les quatre choix sur ordinateur. Contrôler Veillée à 1600 × 900.
- Viser un p95 à chaud inférieur à 50 ms sur les 1 076 choix. Couper un échange bloqué à 500 ms à chaud, démarrage borné à 3 s. En cas de panne, continuer les envois de parties par lots de dix.
- Paquet signé de 1 Mio au plus, GET anonyme limité à 6 s en arrière-plan. Figer les octets signés avant mise à jour, les revérifier à chaque relance et tester l'activation dans une nouvelle session. Vérifier la trace moteur, révision, calibration et données sur les deux sorties.

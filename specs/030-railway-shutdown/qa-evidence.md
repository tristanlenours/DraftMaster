# Arrêt du serveur Railway

Le 31 décembre 2026 à 10 h 38 (Paris), Railway a arrêté le conteneur 26d605b7.
npm a signalé SIGTERM et GitHub a brièvement marqué cet ancien déploiement en échec.
Le statut final de cette instance dans Railway était Removed.

## Vérification locale

- Avant correction, sous Linux avec Node 26.13.1, SIGINT termine le processus par signal et SIGTERM interrompt une requête déjà acceptée (ECONNRESET).
- Après correction, `node --test tests/railway-shutdown.mjs` lance la commande de railway.json. SIGINT au repos et SIGTERM pendant un POST aboutissent au code 0. Le client reçoit la réponse JSON complète. Un POST qui ne se termine jamais est coupé après 10 secondes avec un code de sortie 1, même après deux signaux.
- Le schéma Railway accepte la commande directe et les 15 secondes accordées au serveur. Les 5 secondes de marge évitent de compter sur un arrêt forcé par la plateforme.
- 736 tests Vitest réussis. Cinq délais dépassés dans Playwright lors de npm run check. Relance complète avec npm run test:browser -- --workers=2 après copie du scan DMU local, 69 réussites et deux preuves facultatives ignorées (galerie en ligne et scan MPS).

## Contrôle en production à réaliser

1. Au déploiement du correctif, vérifier la reconstruction du catalogue et le démarrage du nouveau serveur. La version sortante utilise encore npm et peut émettre la même alerte.
2. Au remplacement de la première instance corrigée, chercher « Received SIGTERM » puis « HTTP server closed » dans ses logs. Vérifier aussi les statuts GitHub de cette instance et la disponibilité de la suivante.
3. Si GitHub affiche encore un échec, corréler son horodatage avec les événements Railway. Un arrêt propre ne garantit pas la traduction du statut par l’intégration. Le volume persistant peut toujours imposer une courte interruption.

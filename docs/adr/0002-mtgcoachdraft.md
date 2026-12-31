# ADR 0002 — Distribuer MTGCoachDraft aux clients locaux

Proposé dans #145, suite de l’ADR 0001. Sa partie « construction » est remplacée par l’ADR 0003 : le paquet se construit et se signe dans Veillée. La distribution décrite ici reste valable.

Le paquet MTGCoachDraft est construit dans DraftMaster. Le site exécute directement les sources TypeScript. La CI reconstruit ces mêmes fonctions et compare le code au paquet signé, y compris les calibrations. Lumen et Veillée exécutent ce paquet dans un processus Node local. Ce choix évite un second portage de la formule en Rust. Veillée inclut le runtime et ses licences.

Les réglages Arena et les départages sur les valeurs non arrondies restent dans l’adaptateur Arena. Le classement du site et de Veillée applique le même filtre tribal et la même exclusion des autres exemplaires du premier choix. Le fournisseur d’un avis facultatif ne modifie pas les notes. MTGCoachPlay reste distinct.

## Mise à jour
1. Modifier les sources, tester les références de 027 et les deux adaptateurs. Sur le poste de publication, exécuter `npm run coach:sign`. La clé privée Ed25519 est hors dépôt, dans `~/.mtgcoachdraft/signing.pem`. Sauvegarder la clé hors ligne. Une rotation demande de distribuer une racine de confiance aux deux clients.
2. Versionner `mtgcoachdraft/v1.json` avec le changement, puis exécuter `npm run check`. La CI refuse la dérive. Après approbation et déploiement, le serveur expose uniquement le paquet via GET /api/mtgcoachdraft/v1.
3. Lumen connecté et Veillée en mode arcade vérifient la publication au lancement, sans jeton ni choix. Le calcul ne dépend jamais du réseau. Le cache partagé est dans %LOCALAPPDATA%/MTGCoachDraft. Seule une révision plus récente, signée, de même ABI et testée localement peut le remplacer. Les processus déjà ouverts ne se rechargent pas. Une correction de retour arrière est republiée avec une révision supérieure.
4. Le paquet de base accompagne chaque installation. Les anciennes installations sans chargeur nécessitent une première mise à niveau. Dans MTGClient `node factory/engine.mjs ../DraftMaster` renouvelle ce socle. Le canal ne remplace ni les données de cube, ni le lanceur, ni les assistants IA.

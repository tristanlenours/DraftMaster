# Suivi du transfert

- [x] T01 Extraire /data et comparer les SHA-256 hors Git.
- [x] T02 Restaurer les deux révisions et refuser les fichiers inconnus.
- [x] T03 Importer en PostgreSQL, restreindre les droits et éprouver les images dans un bucket privé.
- [x] T04 Vérifier les conflits, les compteurs, les cartes, les projets et les picks avec deux clients.
- [x] T05 Tester l’application locale et documenter la commande de bascule.
- [ ] T06 Après les revues et les contrôles de la PR, activer explicitement la commande sur le service Railway.
- [ ] T07 Vérifier le manifeste au démarrage, les révisions et les écritures cloud, puis détacher sans effacer.
- [ ] T08 Vérifier le nouveau déploiement, les statuts et la continuité du trafic lors du remplacement suivant.

## Analyse et convergence

La comparaison entre spec.md, plan.md et le code a relevé un risque de démarrage en mode fichier après détachement. Le drapeau figure désormais dans railway.json. Le serveur refuse le mode fichier sans volume lorsque Railway fournit le répertoire de l’atelier. L’activation dans le tableau de bord reste une tâche distincte car le service utilise sa propre commande. Les tests de signaux isolent le stockage réseau.

T01 à T05 correspondent au code de cette branche et aux preuves locales. T06 à T08 se contrôlent sur le service actif. L’analyse a été formalisée après la première implémentation. La validation humaine de la fusion conditionnelle a été donnée par le mainteneur.

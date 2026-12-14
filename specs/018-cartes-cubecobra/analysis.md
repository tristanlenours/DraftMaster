# Cohérence avant réalisation

Séparer explicitement la provenance de l’entraînement et les listes publiées, conserver le contexte analytique d’origine et vérifier sa version à la reprise. La liste physique ne modifie aucun fichier du cube source.

Extension au Draft solo. Le serveur accepte déjà le cube, le client doit le fournir. La liste physique ne doit jamais être présentée comme homologuée.

L’identité Oracle seule ne distingue pas deux visuels. Conserver l’identifiant d’impression et l’emplacement. Un changement d’ordre par import ferme les échanges précédents pour éviter une annulation sur une autre carte. La mise à jour des images reste manuelle. Le cache et les tests utilisent des répertoires distincts des données versionnées.

## Confrontation aux exigences après réalisation

Les contrôles locaux couvrent les critères 1 à 8. Le test Chromium suit deux impressions jusqu’aux requêtes PNG de la planche. La version d’entraînement reste distincte du cube publié et ne peut pas produire de record. Les tests de reprise et de finalisation complètent ce parcours.

Pour le critère 8, la liste compacte partage les filtres et les actions d’édition avec le cube. Le test navigateur compare l’état partagé avant et après les actions personnelles et le CSV du cube avant et après la modification de la maybeboard. Il vérifie aussi le tirage en rouvrant la maybeboard dans Proxies. Les tests du domaine couvrent les refus et la restauration de l’édition après annulation d’un échange. Les vérifications externes et la revue humaine restent ouvertes dans tasks.md.

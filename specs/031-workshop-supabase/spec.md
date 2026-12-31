# Stockage partagé de l’atelier

[Issue #151](https://github.com/tristanlenours/DraftMaster/issues/151)

## Critères

- Sauvegarder /data en dehors du volume avant l’import. Comparer les empreintes des fichiers restaurés, révisions et historiques compris.
- Stocker les révisions, projets, fiches, votes, picks et cubes de guilde dans PostgreSQL. Réserver les images utilisateur à un bucket privé. Les caches des images distantes restent reconstructibles.
- Accepter une seule publication par révision et réappliquer les modifications concurrentes de compteurs ou de bulletins sur une version fraîche. Une panne de lecture ne doit jamais provoquer de repli sur le disque.
- Conserver le fonctionnement local sur fichiers. En production, vérifier le manifeste de l’import, le volume encore monté et la disponibilité du stockage privé avant de servir du trafic.
- Garder le volume attaché jusqu’à validation de la restauration et de la production sous Supabase. Détacher sans effacer et contrôler une nouvelle bascule.

# Preuves de migration

31 décembre 2026. Sauvegarde hors Git et comparaison des empreintes sur Railway et après extraction. Deux fichiers de révision de Titou, aucun autre fichier. Lecture de la révision 2, 545 cartes et deux entrées d’historique. Import identique octet par octet. Accès anonyme à la table refusé (401).

Sur le projet Supabase réel, la vérification isolée a couvert deux écritures concurrentes sur une révision, le cumul de deux impressions, un pick, une fiche de traduction, un projet et son image privée, la reconstruction du cache de guilde. Après nettoyage, seules les deux révisions et le manifeste subsistent dans la table. Le serveur local authentifié avec ces données a retourné 200 sur les routes atelier, projets, cubes de guilde et pick du jour (15 cartes).

Les preuves de bascule et de détachement sont à relever dans les déploiements Railway après fusion.

Relance Playwright avec deux workers après cinq délais dépassés sur la première passe. 71 réussites, trois preuves facultatives ignorées. Tests du manifeste, de la relecture concurrente et des conflits exécutés sous Vitest.

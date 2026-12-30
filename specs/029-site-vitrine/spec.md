# 029 : le site devient vitrine, comptes, collecte et référentiel

Décision : ADR 0003. Demande de Tristan, 30 décembre 2026.

## Ce que voit un visiteur

1. L’accueil présente les six cubes et **Veillée**, l’application où l’on drafte et où l’on joue. Aucun bouton ne propose de drafter sur le site.
2. Le menu contient Accueil, Pick du jour, Quiz, Cubes, Cartes, Magiciens, Records, Mes matchs, Proxies, et Admin pour qui y a droit.
3. Records et decks partagés restent consultables, sans rien pouvoir y ajouter.
4. Mes matchs reçoit toujours les parties d’Arena et de Veillée.
5. Une ancienne adresse de draft, de tournoi ou de Deck Lab mène à l’accueil sans erreur.

## Exigences

- **E1** Aucune route ne crée, reprend ou joue un draft, un salon ou un tournoi, ni n’analyse un deck. Elles répondent 404 en JSON.
- **E2** `/api/lumen/*`, `/api/mtgcoachdraft/v1`, les envois de Veillée, le Pick du jour, les cubes de guilde et les proxies gardent leur contrat.
- **E3** `GET /api/leaderboard`, `/api/deck/:id`, `/api/magiciens`, `/api/reports` et les rapports déjà écrits restent lisibles. Rien ne les écrit plus.
- **E4** Aucune donnée en base ni aucun fichier du volume n’est effacé. Aucune migration destructive.
- **E5** Le code qui ne sert plus est supprimé, pas désactivé, avec ses tests, ses styles et ses scripts.
- **E6** `src/web/index.html` garde les blocs `home-cube-card` : l’export de Veillée y lit la présentation des cubes.
- **E7** `npm run check` et les parcours navigateur passent.

## Hors périmètre

Les notes de puissance des cartes, les listes de cubes et l’apparence générale du site.

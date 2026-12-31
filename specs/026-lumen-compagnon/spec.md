# Lumen, le compagnon Arena

Coacher les parties Magic Arena d’un joueur et lui rendre son historique, avec Lumen sur son PC et DraftMaster comme serveur.

1. Lumen vit dans `companion/`. Il lit les journaux d’Arena, conseille en direct et garde sa base locale. Sans compte DraftMaster, il continue d’enregistrer les parties mais ne montre que la connexion.
2. Un compte est obligatoire pour le site comme pour Lumen. Le propriétaire du site le crée et lui donne accès à DraftMaster ; le site n’en crée aucun. Le joueur se connecte avec son adresse et son mot de passe, ou par un lien reçu par e-mail, puis choisit un nom unique. Le compte remplace le mot de passe de guilde, qui n’est plus demandé.
3. Lumen se connecte avec un lien à coller, affiché dans « Mes matchs ». Le code sert une seule fois et expire après dix minutes.
4. Une fois connecté, Lumen envoie les parties et drafts terminés, avec leur replay et le bilan du joueur, puis les renvoie s’ils changent. Rien ne part pendant une partie, et un échec est retenté.
5. Le pseudo adverse, les identifiants Arena et les archives brutes ne quittent jamais le PC.
6. Les données sont dans Supabase, lisibles par le serveur seul. Sans stockage configuré, le site le dit et ne garde rien en mémoire.
7. Chacun ne voit que ses parties. Le partage avec la guilde est un choix du joueur : résultats, decks et replays. Les notes restent toujours privées.
8. Le menu « Mes matchs » donne les victoires, le bilan en commençant et en second, la série, puis le détail par jour, format, couleurs et adversaire, avec des filtres par période, format et joueur.
9. Une partie s’ouvre sur son replay tour par tour, sa main de départ, son deck et le bilan. Un draft s’ouvre sur chaque booster et la carte choisie.
10. Le joueur peut changer son mot de passe, ce qui ferme ses autres navigateurs, déconnecter ses PC et effacer toutes ses données du site.
11. DeepSeek V4.1 est le coach de Lumen. La question passe par DraftMaster, sans clé d’API sur le PC, dans la limite de 200 demandes par jour. En partie, si un modèle de secours répond, il est nommé.
12. Le Powered Cube d’Arena est documenté dans `data/arena-cubes/arena_powered/` : liste, douze archétypes, cartes clés, besoins et pièges. Tous les assistants de Lumen reçoivent l’extrait utile au pool et au booster.
13. Cette fiche affiche un plan possible et le rôle des cartes, sans changer le classement calculé par Lumen.
14. Le cube d’Arena n’apparaît nulle part sur le site : ni dans les cubes, ni au pick du jour, ni dans les tournois, ni par une adresse publique.
15. Pour un draft, DeepSeek est le seul modèle : questions, récit du draft, brief du deck, bilan de partie. Sans réponse de sa part, Lumen garde ses calculs. Les consignes sont sur le serveur, Lumen n’envoie que des faits.
16. JEV choisit les cartes des bots, en solo et à plusieurs, y compris pour un joueur en retard. Sans réponse en deux secondes, le bot local choisit.
17. Drafts en solo et à plusieurs portent le nom du compte, quel que soit le nom envoyé par le navigateur.
18. « Mes matchs » montre les tournois de la guilde joués sous le nom du compte : deck, victoires, défaites, rang.
19. Retirer l’accès d’un compte ferme le site et Lumen en une minute au plus, même si une session est ouverte. Ses parties sont gardées.
20. Le propriétaire voit le jour et l’heure de la dernière visite de chaque compte, rien de plus. Un journal indisponible ne ferme jamais le site.
21. Veillée, le jeu de cube, demande le même compte. Elle se connecte avec le code affiché dans « Mes matchs », puis envoie parties, drafts, notes et pannes. Le joueur l’apprend avant de se connecter. Ces envois servent à améliorer le jeu. Depuis la spec 030, ses parties finies et ses drafts apparaissent aussi dans « Mes matchs », et le filtre Jeu les sépare d’Arena.

## Écart assumé

La constitution demande des bots déterministes. JEV ne l’est pas : le propriétaire du projet l’a choisi le 30 décembre 2026. Chaque choix de JEV est enregistré et marqué, donc un draft terminé se rejoue à l’identique, mais la même graine ne donne plus deux fois le même draft.

## Limites connues

- Sans serveur SMTP, seuls les membres du projet Supabase reçoivent un lien. En cas de mot de passe oublié, le propriétaire en donne un nouveau.
- Les comptes servent aussi à d’autres sites : changer de mot de passe ici le change partout.
- L’adresse de retour des liens vient de `SITE_URL`.
- « Supprimer mes données » efface le profil, les parties et les replays. L’adresse e-mail reste dans Supabase Auth, partagé avec d’autres sites : elle s’y retire à la main.
- Le deck adverse est déduit des cartes vues. Il peut rester inconnu.
- Les tournois sont reliés au compte par le nom. Changer de nom détache les tournois déjà joués.
- `ACCOUNT_REQUIRED=0` revient au seul mot de passe de guilde, le temps que chaque joueur ait un compte.
- Le compteur de questions repart à zéro au redémarrage du serveur.
- Lumen demande Python 3.11, Windows et Arena installé. Il n’a pas encore d’installateur.

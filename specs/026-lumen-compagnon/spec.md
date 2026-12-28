# Lumen, le compagnon Arena

Coacher les parties Magic Arena d’un joueur et lui rendre son historique, avec Lumen sur son PC et DraftMaster comme serveur.

1. Lumen vit dans `companion/`. Il lit les journaux d’Arena, conseille en direct et garde sa base locale. Sans connexion, il fonctionne comme avant.
2. Un joueur ouvre son compte par un lien reçu par e-mail, sans mot de passe. Le mot de passe de guilde reste demandé pour voir le site.
3. Lumen se connecte avec un lien à coller, affiché dans « Mes matchs ». Le code sert une seule fois et expire après dix minutes.
4. Une fois connecté, Lumen envoie les parties et drafts terminés, avec leur replay et le bilan du joueur, puis les renvoie s’ils changent. Rien ne part pendant une partie, et un échec est retenté.
5. Le pseudo adverse, les identifiants Arena et les archives brutes ne quittent jamais le PC.
6. Les données sont dans Supabase, lisibles par le serveur seul. Sans stockage configuré, le site le dit et ne garde rien en mémoire.
7. Chacun ne voit que ses parties. Le partage avec la guilde est un choix du joueur : résultats, decks et replays. Les notes restent toujours privées.
8. Le menu « Mes matchs » donne les victoires, le bilan en commençant et en second, la série, puis le détail par jour, format, couleurs et adversaire, avec des filtres par période, format et joueur.
9. Une partie s’ouvre sur son replay tour par tour, sa main de départ, son deck et le bilan. Un draft s’ouvre sur chaque booster et la carte choisie.
10. Le joueur peut déconnecter ses PC et effacer toutes ses données du site.
11. DeepSeek V4.1 se choisit comme coach dans Lumen, sur le site local comme dans le panneau en direct. La question passe par DraftMaster, sans clé d’API sur le PC, dans la limite de 200 questions par jour. Si un modèle de secours répond, il est nommé.
12. Le Powered Cube d’Arena est documenté dans `data/arena-cubes/arena_powered/` : liste, douze archétypes, cartes clés, besoins et pièges. Tous les assistants de Lumen reçoivent l’extrait utile au pool et au booster.
13. Cette fiche affiche un plan possible et le rôle des cartes, sans changer le classement calculé par Lumen.
14. Le cube d’Arena n’apparaît nulle part sur le site : ni dans les cubes, ni au pick du jour, ni dans les tournois, ni par une adresse publique.

## Limites connues

- L’e-mail intégré de Supabase n’écrit qu’aux membres du projet. Inviter des amis demande un serveur SMTP.
- L’adresse de retour des liens vient de `SITE_URL`.
- « Supprimer mes données » efface le profil, les parties et les replays. L’adresse e-mail reste dans Supabase Auth, partagé avec d’autres sites : elle s’y retire à la main.
- Le deck adverse est déduit des cartes vues. Il peut rester inconnu.
- Le commentaire automatique du draft utilise toujours l’IA locale (Ollama), pas DeepSeek.
- Le compteur de questions repart à zéro au redémarrage du serveur.
- Lumen demande Python 3.11, Windows et Arena installé. Il n’a pas encore d’installateur.

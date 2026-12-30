# Lumen, compagnon personnel de Magic Arena

## Ambition

Aider le joueur à devenir autonome dans ses décisions et rendre ses sessions solitaires plus chaleureuses. Lumen parle français, tutoie le joueur et adopte le ton d’une coach experte, bienveillante et enthousiaste. Pendant les choix du draft, elle reste discrète : repères visuels seulement, sans audio ni texte d’IA. Le bilan vient après.

- En draft, proposer un choix, son intérêt pour le pool actuel et une alternative crédible. Expliquer les arbitrages entre puissance, synergies, courbe, couleurs et mana. À terme, proposer plusieurs constructions à partir de chaque pool. Cette dernière fonction reste à généraliser.
- En partie, donner une priorité lisible en quelques secondes. Dire quelle information pourrait changer le plan. Le premier deck de construit pris en charge est Azorius Auras en Historique BO1.
- Après la partie, relier un moment précis du replay à une question, au choix historique et à une piste de progression. Une victoire ne démontre pas qu’un choix était optimal. Laisser le joueur expliquer son raisonnement avant de dévoiler la décision passée.

## Parcours principal sous Windows

Lancer **Lumen.lnk** (créé par `creer-raccourcis.ps1`) ou `python bureau.py` depuis ce dossier. Le lanceur retrouve Arena ou demande son ouverture en mode fenêtré. Il dispose le jeu à gauche et le compagnon à droite sur l’écran principal. Edge ouvre deux fenêtres avec un profil dédié. Le site d’analyse reste derrière le jeu. **Analyse** et **Retour à Arena** changent la disposition. **Quitter** laisse Arena ouvert.

Le [site local](http://127.0.0.1:17436/) et le [panneau](http://127.0.0.1:17436/direct) partagent le même historique. La navigation comprend Accueil, Parties, Drafts, Ladder, Exercices et Carnet. Consulter [DIRECT.md](DIRECT.md) pour les prérequis, les imports et les limites.

## Où intervenir

| Fichiers | Rôle |
| --- | --- |
| bureau.py | Placement des fenêtres Win32, lancement d’Edge et d’Arena, instance unique et restauration des anciens panneaux |
| studio.py, studio.html, studio.js, studio.css | Serveur HTTP local, API, panneau en direct, site et navigation. Conserver les accès SQLite sur le thread propriétaire et les appels au modèle hors de la boucle de suivi |
| tracking.py, parcours.py | Lecture incrémentale, rotation des journaux, reconstruction des sessions, déduplication, archivage, notes et bilans |
| capture.py | Archive brute compressée par match, sans pseudo, réponses du joueur et relecture après évolution du moteur |
| extract.py, coach.py | Lecture seule de la base de cartes Arena, noms français et anglais, coût, familles et note de base estimée. Aucun calcul de note pour le deck |
| moteur.py | Note pour le deck, raisons chiffrées, couleurs et cartes jouables, demandées au moteur commun du site (`../src/cli/draft-engine.ts`) dans un processus Node sans fenêtre. S’il manque, note brute seulement, annoncée. Ne jamais écrire de calcul de secours ici : les réglages sont dans `../src/domain/coaching/pack-calibration.ts` |
| import17.py, lands.py, stats/ | Agrégats 17Lands par extension et format, provenance et pondération. Import manuel avec par exemple `python import17.py FRA.PremierDraft` |
| notes.py, stats/notes/ | Note brute du Powered Cube, réunie hors ligne à partir des relevés de `../data/power-rankings` et du catalogue |
| banc.py | Banc d’essai du conseil sur les drafts notés par Draftsmith dans `../data/untapped_history`. À lancer avant et après tout changement de note brute ou de calibration, puis `--export` pour la donnée de test du site |
| flux.py, stats/flux/ | Lecture de table en cube : retours, cartes tardives, couleur qui passe. Indices affichés sans effet sur le classement |
| commentaire.py | Commentaire calculé du draft, réactions, bilans et dossier de faits remis à l’IA. Ne regarde que les boosters et choix déjà passés |
| lecture.py | Lecture d’ensemble du draft pour le bandeau. Une remarque au plus par choix, jamais répétée, fondée sur le passé seulement |
| construction.py | Listes possibles et tri du pool : cartes à retirer avec leur raison, note brute. Un Mox des couleurs du deck compte comme un terrain |
| extract.py | Base de cartes d’Arena en lecture seule. Noms en anglais partout, comme le client du joueur, règles en français. Card.fr garde le nom français pour le site et la lecture d’écran |
| guide.py | Brief du deck validé dans Arena (tracking.Tail.course) : calcul local, demande à DeepSeek, contrôle point par point, rappels en partie |
| revue.py | Bilan d’une partie finie : relevé tour par tour, faits calculés, demande à DeepSeek, contrôle point par point. Aucune erreur à revoir est une réponse normale. Les conseils du coach viennent d’echanges.during ; ne jamais reprocher au joueur d’avoir suivi l’un d’eux |
| coupes.py | Notes brutes et repères sur la liste du deck et le pool dans Arena. Copie des deux zones par PrintWindow, lecture par l’OCR de Windows dans un processus PowerShell, sans envoi |
| narration.py | Récit du draft terminé, écrit par DeepSeek à travers nuage.py, et contrôle des textes. Dossier et contrôle sur le thread propriétaire, appels réseau sur un thread à part. Les consignes données au modèle sont sur le serveur, dans `../src/lumen/texts.ts` |
| incrustation.py, medaillon.py, ruban.py | Notes posées sur les cartes du draft et bandeau. Dessin GDI+ sans dépendance. Fenêtre transparente aux clics, ordre du booster d’après la base de cartes, calage en deux clics. Aucune lecture de la mémoire d’Arena |
| cube.py, resume_cube.py, stats/cube/ | Main de départ et risques par famille en partie de Powered Cube. resume_cube.py refait le résumé et demande numpy |
| construit.py, vigilance.py, ladder.py | Reconnaissance du deck joué, main initiale, pile et combat, hypothèses adverses, résultats par version, matchups et suggestions |
| replay.py, exercices.py | États successifs par tour, alternatives, exercices, tentatives et révisions |
| serveur.py | Site DraftMaster de ce PC : lancé sans fenêtre pour DeepSeek, arrêté avec Lumen. Ne jamais arrêter un site que Lumen n’a pas lancé, ni appeler ensure depuis la boucle de suivi |
| nuage.py | Lien avec DraftMaster : connexion par code, envoi des parties sur un thread à part, coach et textes de DeepSeek V4.1. Sans lien, studio.py ne montre que la connexion. Réglages dans `%LOCALAPPDATA%\Lumen-MTGA\draftmaster.json` |
| archetypes.py | Fiche du Powered Cube lue dans `../data/arena-cubes/arena_powered/`. Plan affiché et transmis à tous les assistants. Il départage des cartes proches, 0,3 point au plus |
| contexte.py | Situation complète remise aux assistants : PV, phase, pile, mana, plateau, cimetières, actions proposées, deck, textes. S’arrête à l’instant affiché, en direct comme en relecture |
| echanges.py | Journal local de chaque échange avec un assistant dans `%LOCALAPPDATA%\Lumen-MTGA\echanges` : question, contexte, capture, réponse, durée. Les 300 derniers sont gardés |
| discussion.py | Contexte de la discussion, réponses locales immédiates et questions libres via Ollama local avec qwen2.5-coder:14b |
| overlay.py, atelier.py, classement.py, vision.py, Lumen.pyw | Interfaces Tk historiques. Préserver leur compatibilité avec les moteurs communs |
| index.html, app.js, draft.js, lessons.js, style.css | Démonstration pédagogique statique du draft initial, distincte du site servi par studio.py |

## Règles de travail

- Lire les journaux détaillés Player.log et Player-prev.log sous `%USERPROFILE%\AppData\LocalLow\Wizards Of The Coast\MTGA`. Ne pas jouer de carte ni modifier les fichiers du jeu. Pendant un test réel, éviter toute prise de focus ou relance en cours de partie.
- Préserver `%LOCALAPPDATA%\Lumen-MTGA\parcours.sqlite3` et les notes existantes. Tester les écritures sur une copie en mémoire. Seul nuage.py envoie des données, et seulement après connexion du joueur à DraftMaster : parties et drafts terminés, replays, bilans, dossier du draft terminé, deck validé après un clic sur « Analyser le deck », relevé d’une partie après un clic sur « Bilan de la partie », questions au coach DeepSeek avec la situation et, en partie ou en draft, une capture de la fenêtre Arena. Le joueur choisit explicitement son assistant de draft et de partie. DeepSeek par défaut via le site, ou Claude, Codex et Antigravity via leur CLI dans assistants.py. La mise à jour anonyme de MTGCoachDraft est déclenchée par nuage.py après connexion. Éviter les journaux bruts, identifiants et captures personnelles dans les tests. Garder le serveur sur la boucle locale et les contrôles d’origine.
- En direct, utiliser uniquement les informations connues à cet instant. Ne jamais exploiter la main cachée adverse, les tours futurs, le résultat final ou une correction de matchup faite après la partie. Deux cartes distinctes dont une signature sont nécessaires à une hypothèse. Si les preuves manquent ou sont à égalité, indiquer l’incertitude.
- Distinguer une carte déjà vue d’un permanent présent et d’un sort encore sur la pile. Les terrains dégagés ne donnent pas le mana exact. Les journaux peuvent sauter une fenêtre de réponse. Le replay reconstitue les observations disponibles et ne simule pas toutes les règles.
- Pour les questions tactiques fréquentes, préférer une réponse déterministe fondée sur le texte local des cartes. Les réponses libres peuvent contenir des erreurs. Le conseil de base doit rester disponible sans Ollama ni données 17Lands. Afficher la source et la taille de l’échantillon quand elles existent. Un taux de victoire observé ne prouve pas un effet causal.

## Vérification

Depuis ce dossier avec Python 3.11, l’installation locale de MTGA et sa base Raw_CardDatabase disponible, exécuter les contrôles concernés.

~~~powershell
python -m unittest test_moteur test_reactivite test_contexte test_assistants test_capture test_flux test_incrustation test_commentaire test_lecture test_guide test_revue test_noms test_cube test_live test_stats test_parcours test_replay test_exercices test_ladder test_vigilance test_azorius test_sessions test_nuage test_serveur
python verifier_studio.py
~~~

Certains tests dépendent du contenu des deux derniers journaux et peuvent être ignorés après rotation. Rapporter séparément les réussites et les tests ignorés. Le second contrôle nécessite Playwright, Edge et un historique suffisamment fourni. Il utilise une copie en mémoire sur le port 17438 et réécrit analyse.png et panneau.png. Le script test_ui.py concerne la démonstration statique.

Pour un test en jeu, comparer la main de départ, le tour, le plateau visible et le conseil réellement affiché. Vérifier ensuite que la partie n’est comptée qu’une fois et que le replay est consultable. Distinguer ce qui a été observé en direct de ce qui a été vérifié après coup.

## Cas de régression Azorius

- « Je garde ou pas ? » doit reprendre le conseil de mulligan local. Avec un unique porteur, signaler son exposition au retrait. Kor Spiritdancer gagne +2/+2 par aura attachée et peut faire piocher au lancement d’une aura. Ce bonus ne donne pas de PV.
- Utopia Sprawl seule suggère une accélération possible. Avec Outcaster Trailblazer, le profil Vert · accélération devient plausible. Portable Hole ne doit être conseillé contre cette aura que si elle est encore en jeu.

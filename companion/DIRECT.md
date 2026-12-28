# Lumen en direct

## Bureau de jeu recommandé

Double-clique sur **Lumen.lnk**. Si Lumen est bloqué ou vient de changer, double-clique sur **Relancer Lumen.bat** : il ferme Lumen puis le rouvre, et demande confirmation si une partie est en cours. Le lanceur retrouve Arena ou le démarre en mode fenêtré. Il réserve la droite de l’écran principal au compagnon et ouvre le site en arrière-plan dans deux fenêtres Edge avec un profil dédié. Relance le raccourci pour rétablir la disposition.

- Les journaux détaillés d’Arena alimentent le panneau. Le conseil de draft, les conseils en partie de Powered Cube et le coaching Azorius Auras en Historique apparaissent automatiquement quand la session est reconnue. Les statistiques 17Lands dépendent des fichiers déjà importés. Les questions libres passent par l’assistant sélectionné. Ollama reste désactivé par défaut.
- **Analyse** ouvre le site. Les raccourcis des parties récentes ouvrent leur replay. Enregistre ton bilan dans la fiche de la partie ou du draft. Tu le retrouveras dans **Carnet**. **Retour à Arena** réaffiche le jeu et le panneau.
- Le site est accessible sur [cet ordinateur](http://127.0.0.1:17436/) pendant la session. Les bilans et exercices utilisent la base locale existante dans `%LOCALAPPDATA%\Lumen-MTGA`. Pense à enregistrer les notes avant de changer de page.
- **Quitter** ferme le panneau et le site et laisse Arena ouvert. Les anciennes fenêtres Lumen masquées au lancement réapparaissent. **Anciens panneaux** les réaffiche aussi pendant la session si elles étaient déjà ouvertes.

## Bilan de session

Dans **Analyse → Sessions**, sélectionne une série ou utilise **Mon style** entre deux parties pour résumer la dernière. Le bilan sépare les files, les changements vers ou depuis Azorius Auras et les intervalles d’au moins une heure entre deux fins de partie. Les autres listes d’une même file peuvent être regroupées. La comparaison porte sur la dernière série du même événement et de la même catégorie Azorius ou autre.

Les départs actifs comptent les sorts depuis la main. Les chiffres d’attaque et de blocage portent sur les décisions individuelles reconstituées. Ils dépendent du plateau et de la couverture du journal. Les annotations du carnet orientent le prochain objectif. **Moments à revoir** ouvre un état du replay et **Rejouer les décisions de la session** lance une série de cinq exercices au maximum.

## Powered Cube de décembre 2026

**Drafts → Guide du Powered Cube** ouvre la fiche locale cube.html. Elle décrit le Cube classique et le draft archivé du 19 décembre. Les chiffres 17Lands locaux sont historiques. Vérifier la liste officielle à chaque rotation.

## Jumeau numérique expérimental

Les exercices du site couvrent aussi le premier mulligan Azorius, les terrains proposés et la réserve de mana pour protéger une créature. Le bouton **Travailler** permet de revoir les observations même quand aucune prédiction n’est possible. Les votes de deux parties antérieures avec la même hypothèse adverse prennent priorité. Faute de précédents, la tendance générale est indiquée. La main de départ est étudiée sans hypothèse adverse.

Une réserve est estimée une fois par tour personnel suivi du tour adverse. Lumen cherche la première situation de phase principale où une créature, une réponse et une source compatible sont visibles. Elle vérifie en fin de tour que la réponse et au moins une des créatures restent visibles. Elle suit Sauvetage du fragmage, Percesort, Dîme de mana et l’Alséide. Les sources sont estimées par couleur et engagement. Les trésors, le mana flottant et les restrictions particulières peuvent modifier ce résultat. Les lancements sont comptés séparément sans inférer leur cible. Les choix de terrain sont comparés à options identiques, au premier tour personnel ou après.

Dans **Sessions**, utilise **Me mesurer à mon jumeau** quand des exemples sont disponibles. Choisis si tu attaques avec la créature proposée. La validation révèle la prédiction, les situations antérieures comparables et ton action historique. Tu peux suivre un lien vers un précédent pour comparer les plateaux.

Le prototype hors ligne utilise les attaquants proposés par Arena dans le journal et la présence de créatures adverses dégagées. Il compare la force de la créature à celle des autres attaquants proposés. Il écarte les parties de même date et heure exacte ou postérieures, sépare les files et distingue Azorius Auras des autres listes. Chaque partie donne une voix majoritaire par situation, sans voix en cas d’égalité. Sur les douze dernières voix, il en faut deux au minimum et une majorité. Un combat sans attaquant déclaré est actuellement absent des exemples.

La référence « toujours attaquer » est évaluée sur les mêmes décisions. Les résultats servent à tester l’imitation, pas à mesurer la qualité du jeu. Après ajustement du modèle sur un replay, privilégier de nouvelles parties pour juger ses progrès. Aucun duel autonome ni contrôle du client Arena.

## Choisir une IA en ligne

Dans le panneau, choisis Codex, Claude ou Antigravity (Gemini Neon High). La liste conserve le dernier choix dans le profil Edge. **Envoyer** partage avec ce service la question, le contexte de jeu affiché (dont la main ou le pool) et jusqu’à deux échanges récents. Les réponses s’affichent sous le libellé de la situation de départ. Elles peuvent arriver après le pick. Aucun envoi automatique ni changement automatique de fournisseur. Les raccourcis utilisent les calculs sur le PC, sans quota externe. Ne partage pas de données sensibles dans les questions.

Codex utilise le programme livré avec l’application Codex, sans installation à part. DeepSeek passe par le site DraftMaster. Si Lumen est relié à http://localhost:3000, il lance ce site lui-même, sans fenêtre, quand tu choisis DeepSeek ou lui poses une question, puis l’arrête à sa fermeture. Un site que tu as lancé toi-même est utilisé tel quel et reste ouvert.

Les commandes de connexion sont codex login, claude auth login et agy login dans un nouveau terminal. Les comptes des applications et des CLI peuvent être distincts. Pour les quotas Antigravity, utilise agy usage. Le chat du lanceur normal ne sollicite pas Ollama, réservé au commentaire du draft. Le paramètre --ollama est réservé à un lancement exceptionnel de l’ancien chat.

## Pendant et après le draft

En draft actif, le bandeau sous Arena n’apparaît que lorsque le jeu ou le panneau a le focus et que 74 pixels sont disponibles. Il lit le draft dans son ensemble : booster riche ou maigre, carte revenue après un tour, couleurs que la table prend, équilibre du deck, synergies trop longues pour une étiquette. Le niveau d’un booster vient de 117 boosters relevés à chaque choix. Quand rien n’est utile à dire, il disparaît. Quand la sélection est terminée, ouvre Drafts, sélectionne la session et utilise Construire le deck. Les listes sont des hypothèses à valider, notamment pour les combos et les terrains conditionnels. Le bouton Copier ne modifie pas Arena.

## Ancien overlay indépendant

Ouvre **Lumen Direct.lnk** dans le dossier `companion` de DraftMaster. Le raccourci utilise le Python 3.11 local et ne nécessite aucune clé API. La fenêtre lit le journal détaillé d’Arena environ trois fois par seconde. Elle ne pilote pas le jeu. Si tu ne la vois pas en plein écran, passe Arena en mode fenêtré.

- Déplace la barre Lumen à la souris. La position reste dans le profil Windows, sous AppData/Local/Lumen-MTGA.
- Utilise **–** pour replier la fenêtre, **+** pour la rouvrir et **×** pour quitter. Aucun démarrage automatique.
- En attente, **Essayer sur le draft enregistré** ouvre une démo. Le premier booster détecté dans le journal actuel reprend la priorité.
- **Conseil** présente trois options au maximum. Clique sur un nom pour lire la face principale, puis sur **Conseil** pour revenir. **Booster** donne le classement complet. **Pool** montre les picks suivis.
- Le replay pédagogique dans index.html reste celui du draft d’origine. Le site local du bureau consulte les nouvelles sessions archivées dans le parcours.

## Interpréter le conseil

Hors Powered Cube, les priorités combinent des repères manuels pour certaines cartes et une estimation d’après les coûts, les types et le texte anglais local. Les deux couleurs les plus représentées parmi les sorts guident le classement. Un symbole hybride se paie avec l’une ou l’autre couleur, le mana phyrexian avec des points de vie. Les contresorts comptent comme des réponses. Les synergies restent approximatives. Les capacités des versos et les stratégies combo complexes peuvent échapper à l’analyse.

Le suivi repose sur les événements Draft.Notify et EventPlayerDraftMakePick dans Player.log. Les demandes de pick sont prises en compte dès l’envoi puis retirées en cas de refus. Un journal tronqué ou une reconnexion peuvent laisser le pool incomplet. Les événements de draft contre bots sont expérimentaux. La démo fonctionne avec les seules cartes enregistrées dans draft.js.

## Tests

Depuis le dossier, lance `python -m unittest -v test_live`. Le test avec Player-prev.log est ignoré lorsque le journal de référence a été remplacé. Les autres tests utilisent des données locales ou simulées. Les modules du direct utilisent la bibliothèque standard de Python avec Tk et la base locale d’Arena en lecture seule.

## Statistiques et discussion

Clique sur **Discuter** ou **Discuter avec Lumen**. La fenêtre reste ouverte entre les picks. Les raccourcis Pourquoi, Comparer et GIH répondent immédiatement à partir des données locales. Seulement avec le paramètre --ollama, Lumen utilise Ollama avec le modèle installé `qwen2.5-coder:14b` via 127.0.0.1. Si le service est arrêté, ouvre Ollama. Le chargement initial peut prendre une minute. Le modèle reçoit le pool, les noms et des extraits de texte du booster, les conseils, les chiffres disponibles et les trois derniers échanges. Les réponses peuvent contenir des erreurs. Le changement de draft efface la discussion. Aucune conversation n’est enregistrée par Lumen sur disque.

Les [archives publiques 17Lands](https://www.17lands.com/public_datasets) sont sous [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Lumen a agrégé les fichiers Game Data pour Powered Cube (Premier et Traditionnel, novembre 2025), FRA et TRK (Premier ou Premier combiné, Traditionnel, Pick Two, automne 2026). Chaque fichier local dans stats indique le lien source, les dates observées et le nombre de parties. La date affichée correspond au dernier mois couvert. Le suivi des événements Pick Two reste à valider. Sans correspondance, le classement local continue seul.

Le [GIH WR](https://www.17lands.com/metrics_definitions) est recalculé par occurrence en main initiale ou piochée, hors cartes cherchées. Une partie avec deux exemplaires compte deux fois. Une corrélation ne prouve pas l’effet causal d’une carte.

En Powered Cube, chaque carte a deux notes sur 10. La **note brute** dit ce que vaut la carte seule : moyenne des résultats de parties (17Lands de novembre 2025 et relevé LimitedGrades de septembre 2026, compté double) et du score Untapped relevé dans tes anciens drafts. À défaut, Lumen prend l’Elo CubeCobra du catalogue DraftMaster, puis une estimation d’après le texte, signalée par ≈. 5 correspond à la moyenne. `python notes.py` refait ce fichier sans réseau.

La **note pour ton deck** part de la note brute et détaille chaque écart en points. Une carte hors de tes couleurs perd un tiers de sa valeur au début, la moitié quand le deck est formé. Un biland dans tes deux couleurs gagne jusqu’à 0,5. Rôle, courbe, plan et synergies ajoutent au plus 0,5 en tout : ils départagent des cartes proches. Le détail des mesures est dans `docs/research/lumen-draft-audit-2026-12-27.md`. Le GIH mélange la force de la carte et celle des decks qui la jouent.

Pour les autres formats, Lumen compare le taux à la moyenne pondérée des occurrences. Sous 100 occurrences, le bonus est nul. Sinon, l’écart en fraction est multiplié par n/(n+600), puis par 32 et limité à ±1,6 point de score. Ce réglage empirique est propre à Lumen. Clique sur la carte pour voir la contribution au classement.

### Lecture de table en cube

Le dossier stats/flux résume 48 152 drafts publics du Powered Cube Premier 2025. Lumen s’en sert de trois façons, sans modifier le classement.

- **Revient X %** · chance de revoir la carte huit choix plus tard si tu la laisses. Sur 9 545 drafts mis de côté, les pourcentages annoncés correspondent aux retours observés. Rien n’est affiché sous 200 cas.
- **Retour inattendu** · aux choix 9 à 12, cartes qui reviennent alors qu’elles partent d’habitude dans au moins 70 % des cas.
- **Couleur qui passe** · affichée aux trois premiers choix du deuxième booster, car le voisin du premier te sert aussi au troisième. Le lien mesuré est faible, avec une corrélation de 0,15. À n’utiliser que pour départager.

Ces repères supposent huit joueurs et un choix à la fois. La liste de décembre 2026 a changé, les nouvelles cartes n’ont donc pas de repère. Pour les recalculer, `python flux.py Cube_-_Powered.PremierDraft` télécharge environ 93 Mo et prend quelques minutes. Tests avec `python -m unittest test_flux`.

### Bilan du draft

Pendant les choix, Lumen se tait. Les repères sont sur les cartes, la lecture d’ensemble dans le bandeau, et le panneau garde le plan et le pool. Il n’y a plus de lecture à voix haute.

Le draft terminé, le panneau affiche le bilan jusqu’à ta première partie : le deck en deux couleurs avec sa courbe, les cartes à retirer et leur raison, et jusqu’à quatre moments à revoir. **Revoir les choix** ouvre le draft complet. Lumen calcule tout cela sur le PC. Claude ajoute un court récit, par son CLI, à partir d’un dossier calculé par Lumen. Il ne modifie ni les notes, ni le classement, ni les coupes.

- **Connexion** · une seule fois, lance `claude auth login` dans un terminal. Sans connexion, le panneau l’indique et garde le bilan calculé.
- **Ce qui part** · rien pendant les choix. À la fin, le dossier du draft (cartes, choix, notes) est envoyé à Anthropic avec ton compte et décompté de ton quota. Aucun pseudo, aucune capture, aucun outil.
- **Autres choix** · dans **Réglages du récit** : Claude, IA locale (Ollama, rien ne quitte le PC) ou Sans IA.
- **Contrôle** · un récit qui cite une carte absente du dossier, un coût ou un chiffre faux est refusé. L’IA a droit à un second essai, puis le bilan calculé reste seul. Ce contrôle ne repère pas toutes les erreurs.
- **Carte graphique** · l’IA locale recommandée est gemma4-26b-16GB-VRAM, avec 22 couches sur 30 sur la carte graphique pour laisser environ 4 Go à Arena. Lumen libère cette mémoire dès que le récit est écrit ou qu’une partie commence. Il ne ferme Ollama en quittant que s’il l’a lancé lui-même.

### Noms des cartes

Lumen nomme les cartes en anglais, comme ton client Arena. Leur texte et les conseils restent en français. Les parties et les bilans déjà enregistrés sont affichés avec les noms anglais.

### Analyser le deck

Une fois ta liste prête, clique sur **Done** dans Arena puis sur **Analyser le deck** dans le panneau. Si tu cliques avant Done, l’analyse attend. Le brief porte sur la liste que tu as validée : pièges, synergies, forces, faiblesses, conseils de jeu et sources de mana. Si tu changes la liste, le bouton revient.

- **Tout de suite** · un premier brief calculé sur ce PC.
- **Environ une minute après** · le brief de Claude, écrit à partir du texte exact des cartes, relu une seconde fois, puis contrôlé par Lumen. Un point qui cite une carte absente ou un chiffre inconnu est retiré. Une erreur d’interprétation reste possible.
- **Ce qui part** · le deck et le texte de ses cartes, envoyés à Anthropic avec ton compte, seulement après ton clic. Avec l’IA locale ou sans IA, seul le brief calculé s’affiche.
- **En partie** · le panneau rappelle un piège ou une synergie dès que les cartes citées sont dans ta main ou sur ton champ. Le brief entier reste dépliable et accompagne tes questions au coach.

Les briefs sont gardés avec les bilans de partie dans `%LOCALAPPDATA%\Lumen-MTGA\guides.json`, les soixante derniers textes seulement. Tests avec `python -m unittest test_guide`.

### Bilan de la partie

Une fois la partie finie, clique sur **Bilan de la partie** en haut du panneau. Le bouton existe aussi sur la page d’analyse de chaque partie. Rien ne part sans ton clic.

- **Tout de suite** · les faits calculés sur ce PC : résultat, abandon, dégâts, sorts adverses vus, terrains ou couleur manquants.
- **Environ une minute après** · le bilan de Claude : ce qui explique le résultat, un à trois bons choix, zéro à deux choix à revoir, la part de l’adversaire et de la pioche, une idée à retenir. S’il n’y a rien à revoir, il le dit.
- **À revoir** · seulement une action possible à ce moment-là et qui aurait vraiment compté. « Visible seulement après coup » signale un choix raisonnable que seule la suite a rendu mauvais.
- **Tes défausses et les conseils reçus** · le bilan compare ce que tu as joué au texte entier des cartes et aux conseils du coach pendant cette partie. Un bonus manqué ou un bon conseil non suivi est signalé s’il a coûté cher. Si le conseil était mauvais, Lumen le prend pour lui.
- **Refaire le bilan** · remplace le texte de Claude par une nouvelle lecture.
- **Abandon** · Arena signale qui a quitté la partie. Le bilan dit si la position était encore jouable.
- **Ce qui part** · le relevé des tours, le texte des cartes, tes questions au coach avec ses réponses et ta note sur la partie, sans pseudo ni capture, envoyés à Anthropic avec ton compte. Avec l’IA locale ou sans IA, seuls les faits calculés s’affichent.

Le relevé d’Arena peut manquer une étape et ne montre jamais la main adverse. Un bilan demandé continue si tu relances une partie. Tests avec `python -m unittest test_revue`.

### Repères pour construire le deck

Sur l’écran de construction d’Arena, Lumen affiche la note brute de chaque carte et signale celles à retirer.

- **Note brute** · la valeur de la carte seule, comme pendant le draft. Dans la liste, elle prend la place du « 1x ». Dans le pool, à gauche, elle est posée au-dessus du titre. **≈** signale une estimation, sans résultat de parties.
- **Rouge ✕** · hors de tes deux couleurs.
- **Orange ✕** · jouable mais en trop, avec sa note pour ton deck.
- **Bleu ⇄** · un terrain de base fait mieux que ce terrain.
- **Jaune ?** · les deux dernières places, à discuter.
- **En bas** · le nombre de cartes encore à retirer pour arriver à 40.

Le journal d’Arena n’indique pas où en est la liste. Lumen copie donc la liste et le pool et les lit avec la reconnaissance de texte de Windows, sur ce PC, environ deux fois par seconde. L’image va dans `%LOCALAPPDATA%\Lumen-MTGA\liste.bmp`, effacée à la sortie de l’écran, et n’est jamais envoyée. Un nom mal lu ou caché laisse la carte sans repère. Les terrains de base n’ont pas de note. Le bouton des notes de draft coupe aussi ces repères.

Le tri garde les 23 sorts les mieux notés dans tes deux couleurs, pour 17 terrains. Un Mox Pearl, Sapphire, Jet, Ruby ou Emerald de tes couleurs compte comme un terrain : 24 sorts avec lui, et 16 terrains. Il ne compte pas l’équilibre de la courbe et ne propose pas de troisième couleur.

Tests avec `python -m unittest test_commentaire test_lecture`, sans Claude ni Ollama.

### Notes sur les cartes du draft

Dans le panneau, ouvre **Notes sur les cartes** pendant un draft. Choisis la même vue que dans Arena (5 × 3 ou 8 × 2), puis **Caler en 2 clics** : Lumen te demande de cliquer sur le coin haut gauche de deux cartes. Ces clics n’atteignent pas Arena. Le calage est gardé par vue et par format d’écran, et suit la taille de la fenêtre.

L’**écusson** porte la note pour ton deck : gris sous 3,3, bronze, argent dès 4,6, or dès 5,8, en flammes dès 7. À gauche, la note **brute**. À droite, la chance de retour.

- **Meilleur choix**, cadre vert · le conseil de Lumen pour ton deck.
- **Presque à égalité**, cadre doré · la deuxième carte, à 0,3 point ou moins.
- **Plus forte seule**, cadre violet · la meilleure note brute, quand ton deck préfère une autre carte.

Ces cartes et les trois premières affichent la raison principale, en points. Le signe ≈ signale une note estimée, sans statistiques. Les notes s’effacent quand la souris s’arrête sur une carte, après ton choix et hors de l’écran de draft. Lumen ne détecte pas l’ouverture d’un menu par-dessus le draft : utilise alors **Masquer**.

L’ordre des cartes vient des colonnes de tri de la base locale : rareté, terrains en dernier, couleur, titre. Si le nom demandé pendant le calage n’est pas à la place attendue, annule par un clic droit et signale-le.

### Conseils en partie de cube

Pour le Powered Cube, stats/cube résume 266 117 parties publiques du 30 octobre au 19 novembre 2025.

- **Main de départ** · victoires estimées si tu gardes et après un mulligan, puis habitude des joueurs à 60 % et plus. L’estimation tient compte des terrains, des couleurs, des sorts jouables tôt et de la note des cartes. Vérifiée sur un cinquième des drafts mis de côté. En BO1, Arena lisse les mains : presque toutes ont deux à quatre terrains, et repartir est rarement meilleur.
- **Risques** · contre et retrait pendant ton tour selon ses terrains dégagés, balayage, réanimation et tour supplémentaire à son prochain tour. Un risque n’apparaît que s’il dépasse la moyenne.
- **Noms cités** · les sorts les plus fréquents dans ces couleurs, pas une prédiction. Une carte précise n’a qu’environ 5 % de chances d’apparaître ensuite, même en tenant compte des cartes déjà vues.

Ces fréquences ignorent les cartes ajoutées depuis 2025 et ne démontrent pas qu’un choix est le bon. Les terrains dégagés ne donnent pas le mana exact. Pour refaire le résumé, télécharge le fichier de replays indiqué dans resume_cube.py (143 Mo), puis lance `python resume_cube.py chemin\replay.csv.gz` avec numpy. Tests avec `python -m unittest test_incrustation test_cube`.

Les archives sont locales et ne s’actualisent pas automatiquement. Pour ajouter une archive publiée, reprends la clé du fichier Game Data, par exemple `python import17.py FRA.PremierDraft`, puis relance Lumen. Un format inédit peut nécessiter un ajustement de la détection dans lands.py. Tests avec `python -m unittest -v test_live test_stats`.

## Mon parcours

La fenêtre **Mon parcours** présente les drafts, les parties et un exercice. Filtre par événement Arena pour comparer des sessions proches. Sélectionne un draft pour revoir son pool et les boosters. Une partie affiche la main observée au premier tour, les terrains joués et les sorts lancés depuis ta main, puis le deck à la connexion. Les tours affichés comptent aussi les tours adverses.

**Revoir avec Lumen** ouvre un bilan calculé localement. Les questions libres du bureau utilisent le service choisi. Le chat principal reconnaît « ma progression » et « mes erreurs ». Les échanges restent temporaires. Pour conserver une réflexion, saisis-la dans la zone de bilan et clique sur **Enregistrer le bilan**.

Par défaut un signal reste à examiner. Choisis **Choix assumé** pour écarter un signal du bilan général ou indique la catégorie d’une erreur que tu reconnais. Tu peux modifier ce bilan à tout moment. Les deux confirmations d’une même catégorie parmi les 30 derniers enregistrements suffisent à déclencher un rappel pédagogique prioritaire pendant le draft. Les observations sur le mana sont approximatives et ignorent notamment certains coûts alternatifs. Un départ sans sort peut correspondre à un choix de jeu pertinent. Les résultats sont comparés par deux groupes de cinq parties. Les départs sont comparés sur dix parties suffisamment documentées.

Au démarrage, Lumen relit Player-prev.log et Player.log puis suit Player.log. Les parties terminées avec résultat individuel, siège et événement identifiables sont enregistrées, hors tutoriels NPE. Un match annulé sans résultat individuel est ignoré. Le lien au draft demande un événement identique et un unique pool terminé compatible avec le deck et la réserve. Les autres parties restent séparées. L’historique regroupe les comptes qui partagent le même journal Windows. Les anciens journaux déjà remplacés et les actions manquantes ne sont pas récupérables. Le mode démo n’ajoute aucune donnée.

La base SQLite locale se trouve dans `%LOCALAPPDATA%\Lumen-MTGA\parcours.sqlite3`. Elle contient les picks, les observations de jeu, les notes et des identifiants de déduplication hachés. Aucun pseudonyme n’est copié. Les messages de partie sont archivés à part, voir Capture complète. Pour sauvegarder le parcours, copie cette base après avoir fermé Lumen. Pour repartir à zéro, déplace-la hors du dossier après fermeture. Les deux derniers journaux seront relus au démarrage suivant.

Tests du direct, des statistiques et du journal avec `python -m unittest test_live test_stats test_parcours`.

## Capture complète

À la fin de chaque partie suivie, hors tutoriels, Lumen écrit un fichier compressé dans `%LOCALAPPDATA%\Lumen-MTGA\parties`. Il contient les messages du serveur et tes réponses, dans l’ordre. Les pseudos, identifiants de compte et de session et survols de souris sont retirés. L’identifiant du match est conservé pour relier l’archive à la partie. Les cartes cachées adverses ne sont pas écrites. Rien n’est écrit pendant la partie. Un match interrompu est enregistré quand Arena change de journal ou à la relecture suivante. Un journal tronqué ne remplace pas une archive plus complète.

Le replay de chaque tour gagne les cimetières, les exils et une liste `decisions` : actions choisies, cibles, attaques et blocages validés, y compris l’absence d’attaque. Les mulligans et les cartes remises dessous sont rangés avec le premier tour. Le site ne les affiche pas encore.

Arena propose aussi des sorts que tu ne peux pas payer. `auto` vaut 1 seulement quand il joint une solution de paiement. La valeur 0 ne prouve pas que le sort était impayable. Ne présente jamais une simple proposition comme un coup jouable.

`python capture.py` liste les archives et les décisions relues, sans rien modifier. Pour repartir de zéro, supprime le dossier parties. Les parties antérieures au 26 décembre 2026 n’ont pas d’archive brute. Tests avec `python -m unittest test_capture`.

## Tour par tour

Dans **Mon parcours**, sélectionne une partie terminée puis **Tour par tour**. Le bouton apparaît quand la base possède des états de jeu pour la partie. Les anciens bilans sont enrichis au démarrage quand les événements existent encore dans les journaux. Les replays restent ensuite dans la table replays de la même base SQLite.

- À gauche, sélectionne un tour. Au centre, clique sur le nom d’une carte pour consulter sa face principale. La molette fait défiler les zones très remplies.
- À droite, sélectionne une étape. Les flèches gauche et droite parcourent les changements observés, y compris au tour adverse.
- Les étoiles et **Décision suivante** repèrent les choix documentés. Les commentaires rapprochent les terrains proposés des cartes en main, les possibilités de combat des déclarations observées, et certains sorts de leur moment de lancement. Ce sont des pistes à examiner, sans simulation du résultat ni validation exhaustive des coûts ou restrictions.
- **Discuter de cet instant** ouvre une conversation locale avec le plateau et les actions déjà observées dans ce tour. Le changement d’étape réinitialise ce contexte. L’IA peut se tromper. Pour garder une leçon, écris-la dans le bilan de la partie.

La reconstruction emploie les états complets et les modifications envoyés par Arena. Elle suit notamment les points de vie communiqués, le contrôle des permanents, les engagements, les forces et endurances connues, les blessures, les combats et ta main. La main adverse n’est pas archivée. La pile, les coûts alternatifs, les marqueurs, les effets continus et les capacités ne sont pas intégralement reproduits. Une reconnexion ou un journal incomplet peut laisser des lacunes. Une étape peut condenser plusieurs messages.

Vérification complète avec `python -m unittest test_live test_stats test_parcours test_replay`.

## Exercices et construit

Ouvre **Lumen Entrainement.lnk** ou **Exercices et construit** dans Lumen Direct en attente. L’atelier propose des séries de cinq situations au maximum. Le bouton Exercices du replay limite la série à cette partie. Le raccourci indépendant peut aussi activer le coaching Azorius en direct. Utilise une seule fenêtre de coaching pour éviter deux conseils superposés.

L’écran de décision montre les informations disponibles au moment retenu. Clique sur les cartes pour lire leur texte. Choisis une option, note éventuellement ton raisonnement, puis valide. Le débrief compare tes deux choix et propose un autre plan. Replay ouvre la visionneuse au moment étudié. Si tu veux retravailler cette situation, clique sur À revoir. Le prochain essai actualise ce statut et affiche le précédent raisonnement après validation. Les tentatives et notes sont conservées dans la table attempts de parcours.sqlite3. Le choix passé n’est pas une note de qualité.

La sélection privilégie les révisions demandées, les décisions inédites, les thèmes de tes bilans et la diversité des situations. Le moteur rapproche les terrains proposés des terrains joués et les choix de combat des déclarations observées. Les questions portent sur une créature à la fois. Les restrictions obligatoires et les combinaisons de blocages ne sont pas toutes modélisées. Pour les auras, il faut plusieurs cibles sous ton contrôle proposées par Arena et une attache observée. Le moteur travaille sur la première main de sept cartes si la conservation ou une nouvelle demande est identifiable. Les autres cartes en main, la pile et les coûts ne garantissent pas la légalité d’une ligne alternative.

Le profil Azorius Auras utilise la dernière liste Historique de 60 cartes détectée avec Danseuse ou Svelte-patte, au moins huit auras et une composante bleue. Le bilan ne mélange pas les listes ou les événements différents. Le suivi des sources bleues inclut le verso du Passage de Porte-Cromlech. Les rappels BO1 sont des heuristiques locales pour cette stratégie. Lumen ne lance aucune partie, ne modifie aucun deck et ne joue aucun coup. Le coaching direct observe la main et le terrain via le journal détaillé. Les discussions libres utilisent Ollama et peuvent contenir des erreurs.

Tests avec `python -m unittest test_live test_stats test_parcours test_replay test_exercices`.

## Ladder Azorius

**Lumen Ladder.lnk** ouvre le suivi indépendant. Tu peux aussi y accéder par le bouton Ladder de l’atelier après relance. La fenêtre suit Player.log, relit les deux journaux disponibles au lancement et s’appuie sur la base de Mon parcours. Elle ne modifie ni ta liste ni ta collection.

Seules les parties Historic_Ladder détectées comme Azorius Auras sont retenues. Les versions regroupent les mêmes 60 cartes par nom anglais et quantité, sans tenir compte de l’ordre, des illustrations et de la réserve. Le rang construit est commun aux decks du compte. Lumen associe un relevé de rang à la partie quand le compteur de saison progresse exactement du résultat attendu entre deux relevés. Un relevé absent ou ambigu reste inconnu. L’astérisque indique une division déduite par élimination dans la grille Arena. Les filtres de saison excluent les parties sans saison vérifiée.

Les matchups sont des hypothèses basées sur les sorts et permanents visibles. Lumen demande au moins deux cartes distinctes dont une caractéristique. Les égalités et les listes inconnues restent à classer. Sélectionne une partie, saisis un nom ou choisis un archétype puis clique sur Corriger. Détection auto supprime la correction. Les modifications restent locales dans ladder_tags. Les relevés de rang sont dans ladder_rank.

Le pourcentage exclut les nulles. Si les défaites dominent, la mention À surveiller apparaît dès trois parties décisives et À travailler dès cinq. Ce sont des repères pédagogiques, pas des seuils statistiques. L’avis porte sur la dernière version de la sélection. Les suggestions tiennent compte de certains retraits répétés, départs agressifs et matchups contrôle. Les échanges proposés sont des tests d’une carte à la fois parmi les cartes déjà présentes, sans vérification des exemplaires disponibles dans la collection. Les résultats avant et après ne permettent pas d’isoler l’effet causal du changement. Le bouton Exercices crée une série à partir du groupe sélectionné.

Tests avec `python -m unittest test_live test_stats test_parcours test_replay test_exercices test_ladder`.

## Adversaire et décisions en direct

Le raccourci **Lumen Azorius Direct.lnk** démarre la fenêtre flottante dédiée. Le même conseil est disponible après relance dans **Lumen Entrainement** via le bouton de coaching et dans **Lumen Direct** pendant une partie Historique avec la liste Azorius Auras reconnue. Une seule fenêtre suffit. Les journaux détaillés doivent être actifs.

Le moteur suit les cartes adverses publiques sur le champ de bataille ou la pile, sans consulter les replays futurs ni les annotations manuelles de fin de partie. Il reprend les profils du ladder. Deux cartes distinctes dont une signature sont nécessaires. En cas d’égalité ou de preuves insuffisantes, l’archétype reste incertain. Un deck hybride peut être mal identifié. La détection recommence à chaque partie.

Le panneau sépare les cartes déjà vues, le nombre de terrains dégagés, les actions en cours et les réponses possibles. Le nombre de terrains est un indice. Il ne garantit pas la disponibilité du mana et ne compte pas les réserves, trésors, réductions ou coûts alternatifs. Le calcul offensif utilise les attaquants proposés par Arena et les créatures dégagées visibles. La force affichée est brute, sans résoudre les capacités et les restrictions de combat. Les rappels concernent une sélection de sorts et protections. Lumen ne connaît pas la main adverse.

Pendant une partie ou un draft, Lumen regarde le journal toutes les 15 ms environ et prévient aussitôt le panneau. Hors partie, toutes les 150 ms. Si plusieurs événements sont déjà résolus à la lecture, le dernier ciblage relevé ce tour peut apparaître au passé. Aucun arrêt de priorité n’est créé. Une réponse rapide peut ne jamais apparaître à temps. Le conseil de base fonctionne localement sans Ollama. Dans les anciens panneaux, le modèle local reste facultatif et désactivé par défaut.

Tests avec `python -m unittest test_live test_stats test_parcours test_replay test_exercices test_ladder test_vigilance`.

## Compte DraftMaster et coach DeepSeek V4.1

1. Sur DraftMaster, ouvre **Mes matchs** et connecte-toi avec ton e-mail.
2. Clique sur **Connecter Lumen** et copie le lien.
3. Dans Lumen, ouvre **Analyse → Mon compte** et colle-le. Le code expire après dix minutes.

Tes parties et drafts terminés partent ensuite tout seuls, avec leur replay et tes bilans. Rien ne part pendant une partie. **DeepSeek V4.1** devient disponible dans la liste des assistants. À chaque question, il reçoit ce que Lumen lit dans le journal d’Arena : points de vie, phase, pile, mana, plateau, marqueurs, cimetières, actions proposées, deck et texte des cartes. En partie et en draft, il reçoit aussi une capture de la fenêtre Arena, où les pseudos sont visibles. DraftMaster la transmet au modèle sans la conserver.

En partie, il va droit au but : l’action, puis la raison, en une quarantaine de mots. Pour la main de départ, il dit d’abord « Garde » ou « Mulligan », puis le plan des tours 1 et 2. Demande « explique » pour le détail. S’il réfléchit plus de 12 secondes, une réponse rapide, moins fiable, prend le relais ; le journal des échanges le signale.

Chaque échange est noté dans `%LOCALAPPDATA%\Lumen-MTGA\echanges`, un fichier par question avec le contexte exact, la capture et la réponse. Si un conseil est mauvais, regarde d’abord si l’information était dans le contexte : si elle manque, c’est Lumen qu’il faut corriger, sinon c’est le modèle qui a mal raisonné. **Déconnecter ce PC** arrête les envois et ne supprime rien.

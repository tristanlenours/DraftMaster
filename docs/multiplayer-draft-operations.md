# Exploitation du Draft multijoueur

## Contrat d'execution

Le serveur expose sous `/api/multiplayer` un Salon commun et autant de Salons prives que necessaire (regles : `specs/021-soirees-completes/spec.md`). Chaque Salon joue un draft a la fois et redevient disponible des la fin du 45e choix, tandis que les anciens ateliers de deck restent accessibles par leur Acces de reprise.

- `POST /salons` ouvre un Salon prive et y assied le premier joueur ; son identifiant est `state.lobbyId`.
- `GET /lobby?salon=<id>` et `salonId` dans `POST /lobby/join` designent un Salon prive ; sans identifiant, c'est le Salon commun. Un identifiant inconnu rend 404 sans rien creer.
- L'Acces de reprise d'un Salon prive commence par l'identifiant du Salon : les autres routes n'ont besoin que de lui.
- `POST /seat/hand-over` confie le siege d'un absent au Bot remplacant, `POST /seat/reclaim` le rend a son joueur.

Chaque mutation exige :

- `Authorization: Bearer <resumeToken>` sauf pour ouvrir ou rejoindre un Salon ;
- `Idempotency-Key` pour identifier la commande ;
- `expectedRevision` pour refuser une ecriture sur un etat stale, sauf pour ouvrir un Salon.

Le token est prive, stocke localement dans le navigateur et persiste uniquement sous forme de SHA-256 dans l'etat durable. Il ne doit jamais apparaitre dans une URL, un log ou une reponse publique. `MULTIPLAYER_RESUME_SECRET` doit etre une valeur aleatoire stable et secrete en production ; si elle change, les tokens derives ne sont plus reproductibles pour les nouvelles commandes de jointure.

## Stockage et reconstruction

Le runtime web actuel utilise par defaut `data/multiplayer-draft/global.json` pour le Salon commun et `data/multiplayer-draft/salons/<id>.json` pour chaque Salon prive. Quand `CUBE_WORKSHOP_DIR` est defini (a faire en production), les deux passent sous ce dossier (`multiplayer-draft/`), avec les sessions Solo (`draft-sessions/`) : un seul volume durable suffit. Les fichiers deja presents sous `data/` ne sont pas deplaces. Ces fichiers contiennent les choix des joueurs : ils sont ignores par Git. L'adapter ecrit un fichier temporaire en mode `0600`, puis le renomme atomiquement. Le journal d'evenements et les Sessions permettent de reconstruire Salon, Tour, choix, pools et ateliers apres redemarrage sur une instance unique avec disque persistant.

Pour une production multi-instance, appliquer la section multijoueur de `supabase/schema.sql` et brancher `createSupabaseMultiplayerDraftStore` sur un gateway service-role qui appelle `commit_multiplayer_lobby`. Les tables sont protegees par RLS et leurs droits `anon`/`authenticated` sont revoques ; seul le backend service-role doit pouvoir executer la transaction.

Le schema prepare :

- `multiplayer_lobbies` pour l'autorite revisionnee du Salon ;
- `multiplayer_sessions` et `multiplayer_events` pour les faits de draft ;
- `multiplayer_command_receipts` pour la deduplication transactionnelle ;
- `multiplayer_resume_access` pour les hashes de tokens ;
- `multiplayer_deck_workspaces` pour les listes individuelles.

Le gateway Supabase n'est pas encore monte par `scripts/serve-web.mjs`, et son schema ne connait que le Salon `global` : il faudra l'etendre aux Salons prives. Tant que ce raccordement et sa recette distante ne sont pas faits, le deploiement doit rester mono-instance avec volume durable. Aucune politique de purge automatique n'est livree : conserver les Sessions au moins 24 heures, puis definir explicitement la retention avant production.

## Reprise, absence et abandon

Le pseudo n'autorise jamais une reprise. Le joueur colle son Acces de reprise sur un nouvel appareil, ou le navigateur reutilise sa copie locale. Sans Chrono, aucune carte n'est choisie a la place d'un joueur present.

Un joueur est absent apres 60 secondes sans lecture authentifiee de son etat ; un onglet en arriere-plan ne lit plus. Ces signes de vie restent en memoire : apres un redemarrage, chacun dispose d'une nouvelle minute. Un autre joueur peut alors confier le siege attendu au Bot remplacant.

Avec un Chrono, le Tour est clos a la premiere lecture qui suit l'echeance, plus 3 secondes de marge reseau. Aucun minuteur ne tourne sur le serveur : une table que tout le monde a quittee attend. Deux Tours manques de suite confient le siege au Bot remplacant, si quelqu'un d'autre a joue le Tour. Le journal le garde dans `SeatHandedToBot`, `SeatReclaimed` et `DraftRoundCommitted.automaticPicks`.

Pour arreter la partie, un participant confirme l'abandon du draft pour tout le groupe ; l'ancienne Session devient terminale et un Salon neuf est ouvert sans reutiliser ses cartes.

Sauvegarder le fichier durable avant toute maintenance. Ne pas modifier manuellement sa revision ni son journal.

## Coach final DeepSeek, Gemini en secours

Le profil `final-deck-coach@2` envoie uniquement le Snapshot et les metadonnees des 45 cartes du joueur. Pseudo, token, identite de Session et cartes adverses sont exclus. Le routeur essaie DeepSeek via OpenRouter, puis Gemini ; les cles reconnues sont `OPENROUTER_PREMIUM_API_KEY` (prioritaire), `OPENROUTER_API_KEY` et `GEMINI_API_KEY*`. Le modele OpenRouter se change avec `AI_MODEL` ; `OPENROUTER_MODEL` n'est plus lu.

Les delais du profil final sont de 8 secondes par fournisseur, avec 2 400 tokens maximum. Sans cle, sur timeout ou sur JSON invalide, le recommandateur local deterministe prend le relais.

Le modele choisit les cartes, le moteur local complete a 40 (sorts restants des couleurs du deck, puis terrains de base). Toute proposition externe est revalidee localement : 40 cartes exactes, IDs et multiplicites du pool, basiques non negatifs, raisons coherentes et evaluation cinq axes. Le modele ne decide ni de la legalite ni du Score final.

Dans le Solo, le clic d'assistance est annonce et retire irreversiblement l'Homologation avant l'appel externe. Le Multi n'est jamais homologue. Les politiques de picks et de bots n'utilisent pas ce profil.

## Export Arena

L'export `/api/multiplayer/deck/export.mtga` est disponible uniquement apres finalisation. Il produit `Deck` avec 40 cartes et `Sideboard` avec toutes les cartes draftees non retenues. La compatibilite est resolue depuis les metadonnees locales CubeCobra et le catalogue lie au Snapshot.

Une carte absente, non disponible ou ambigue bloque la presentation comme liste importable et renvoie son detail. La validation automate ne remplace pas la recette manuelle dans la version courante de Magic Arena.

## Controle avant deploiement

```powershell
npm run check
npm run test:mobile
npm run test:performance
npm run test:reference
npm run test:replay
npm run test:audit
npm run test:domain-errors
npm run test:e2e
git diff --check
```

Verifier ensuite sur l'environnement cible : redemarrage avec volume durable, deux navigateurs reels, conservation des tokens, import Arena, logs sans secret, cles LLM absentes puis configurees, et abandon d'une Session interrompue.

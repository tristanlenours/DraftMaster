# Preuves

Relevé du 26 décembre 2026, sous Windows, complété le 28 décembre.

## Contrôle du 28 décembre

- Branche du site, dans un dossier neuf, sous Node 26.13.1 : 1 393 tests Vitest réussis, 3 ignorés. Deux tests qui lisent toutes les fiches de cartes ont dépassé leur délai au premier passage sur un disque froid, puis réussi.
- Playwright : 91 parcours réussis, 3 ignorés.
- Format, ESLint, types, faits des cartes, synergies, données du coach et rapports : aucune erreur.
- Projet Supabase réel : un Lumen connecté a envoyé 32 parties et drafts sans erreur.
- Lumen a servi pendant de vraies parties depuis `companion/`, avec des réponses de DeepSeek par le site local.

## Vérifié le 26 décembre

- Suite Vitest : 1 355 tests réussis, 4 échecs. L’un vient de Node 22 sur ce poste (le dépôt demande Node 26). Les trois autres passent relancés seuls, après `npm run cards:build`.
- Playwright : 92 tests réussis, dont 7 pour « Mes matchs » (1 280 et 360 px, clavier, lien expiré, menu à toutes les largeurs).
- ESLint et `tsc` : aucune erreur.
- Lumen : 17 tests ajoutés réussis. Sur les 103 existants, 2 échecs et 4 ignorés, identiques dans l’ancien dossier : ils dépendent des journaux Arena du moment.
- `companion/verifier_studio.py` : parcours complet du site local et du panneau réussi dans Edge.
- Migration : jouée deux fois sur un PostgreSQL local jetable. `anon` et `authenticated` refusés sur les cinq tables, suppression d’un joueur propagée à ses parties et replays.
- Migration appliquée au projet Supabase réel : cinq tables, RLS actif, aucun droit pour `anon` ni `authenticated`. Les sept lectures de l’adaptateur y répondent.
- Bout en bout sur une copie en mémoire de l’historique réel : connexion par code, 13 parties et 2 drafts envoyés, relus et affichés, replay compris.
- Un appel réel au coach : réponse de « DeepSeek V4.1 Flash (OpenRouter) », fondée sur la fiche du cube.
- Couleurs victoire et défaite contrôlées pour le daltonisme (ΔE 18,2 au pire cas).

## Non vérifié

- La réception de l’e-mail de connexion par une personne extérieure au projet Supabase.
- Le site déployé : les essais réels passent par le site local.
- L’effacement d’un compte sur le projet réel.

## Revue humaine

- [ ] E-mail reçu, connexion réussie
- [ ] Une partie jouée puis retrouvée dans « Mes matchs »

# Compte obligatoire, DeepSeek et JEV

Relevé du 30 décembre 2026.

## Vérifié

- Vitest : unitaires 1 061 réussis, intégration 280 réussis et 3 ignorés, contrats et ligne de commande 76 réussis. Lancés tous ensemble, deux tests dépassent leur délai de 5 s ; ils passent seuls.
- Playwright : 92 réussis, 2 ignorés.
- ESLint, `tsc` et `format:check` : aucune erreur.
- Lumen : 236 tests, dont 5 ignorés. `verifier_studio.py` : les deux fenêtres ne montrent que la connexion sans compte, puis s’ouvrent.
- Parcours réel dans un navigateur, avec des comptes simulés : mot de passe, e-mail, nom, site, déconnexion.
- Essai réel de DeepSeek par le site, depuis Lumen : récit de draft en 4 s, brief de deck en 45 s, question de draft.
- Essai réel de JEV : un draft complet, 294 choix de bots sur 294, 13 s au total. Note brute moyenne des cartes prises : 23,8, contre 23,3 pour les bots locaux avec la même graine. Un seul draft : ce n’est pas une preuve de niveau.

### Mot de passe et accès par compte

- Après l’ajout : Vitest 1 429 réussis, 3 ignorés ; Playwright 94 réussis, 2 ignorés ; ESLint, `tsc` et `format:check` sans erreur.
- Parcours dans un navigateur, à 390 px, avec des comptes simulés : mauvais mot de passe, compte sans accès, lien, connexion, nom, changement de mot de passe.
- Projet Supabase réel, en lecture : un compte sans le droit `draftmaster` est refusé, une adresse inventée aussi.
- Les requêtes SQL qui donnent et retirent l’accès, essayées sur des valeurs fictives : les autres sites du compte sont gardés.

## Non vérifié

- Une connexion par mot de passe réussie et un changement de mot de passe sur le projet Supabase réel.
- L’envoi d’e-mail réel.
- Le bilan de partie par DeepSeek avec un vrai modèle, et Lumen pendant un vrai draft Arena.

## Revue humaine

- [ ] Accès `draftmaster` donné au propriétaire puis aux joueurs, connexion réussie avec un mot de passe
- [ ] Écart des bots avec la règle de déterminisme accepté dans la constitution

### Compte seul et dernière visite

- Le mot de passe de guilde n’est plus demandé quand les comptes sont actifs, et n’ouvre plus le site. `ACCOUNT_REQUIRED=0` le rétablit.
- Vitest : 1 431 réussis, 3 ignorés. Playwright : 94 réussis, 2 ignorés ; un parcours des proxys a dépassé son délai sous charge, puis réussi seul, deux fois sur deux.
- Parcours dans un navigateur, à 390 px, avec des comptes simulés : connexion directe, refus, nom, entrée, changement de mot de passe.
- Supabase réel : table `site_visits` créée, écriture essayée puis annulée, lecture et écriture publiques refusées.

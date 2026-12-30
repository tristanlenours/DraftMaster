# Preuves

Relevé du 26 décembre 2026, sous Windows.

## Vérifié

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

- L’envoi d’e-mail et les écritures de l’adaptateur Supabase n’ont pas tourné sur le projet réel.
- Lumen n’a pas été essayé pendant une vraie partie depuis `companion/`.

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

## Non vérifié

- L’envoi d’e-mail réel et la création d’un compte sur le projet Supabase.
- Le bilan de partie par DeepSeek avec un vrai modèle, et Lumen pendant un vrai draft Arena.

## Revue humaine

- [ ] Serveur SMTP réglé, lien reçu par une personne extérieure au projet Supabase
- [ ] Écart des bots avec la règle de déterminisme accepté dans la constitution

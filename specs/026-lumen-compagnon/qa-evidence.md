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

# Vérifications de #145

- Avant implémentation, le contrôle du paquet échoue faute de chargeur. Après implémentation, `npm run coach:verify` vérifie la signature et la reconstruction, le cache absent ou corrompu, un paquet altéré ou trop gros, une panne HTTP, l’activation après redémarrage, la non-régression de version et le rejet d’un moteur incompatible. Les mises à jour simulées utilisent une clé jetable.
- `npm run check` sur Node 26.13.1, Windows. Format, lint, types, données et rapports validés. Vitest avec couverture, 1 476 réussites et 3 ignorés. Playwright, 93 réussites et 3 ignorés. Test HTTP du paquet et test du processus Lumen sans droits réseau ni écriture.
- Lumen, 250 tests lancés, 6 ignorés, aucun échec. `python banc.py` sur 1 076 choix, 57,8 % d’accord et 3,36 points perdus sur 55. Ce banc ne mesure pas un gain indépendant de la calibration. `python verifier_studio.py` dans Edge sur copie en mémoire, trois CLI simulées en draft et dans le panneau direct. Une requête annulée par le navigateur pendant la navigation a été journalisée côté serveur, les assertions passent.
- Veillée, `node factory/check-coach.mjs` sur 12 drafts du cube Titou. 540 paquets, 4 320 cartes. Égalité des notes et rangs avec le site hors IA. Le dépôt local MTGClient reste distinct. Il embarque le paquet, le chargeur et Node pour Windows.

## Limites de validation
Aucun appel facturé à une IA, aucune partie Arena réelle, aucune lecture de données de jeu par le service de mise à jour. La vérification humaine de 027 et les approbations projet restent nécessaires avant publication. Le nouveau chargeur doit être installé une première fois sur chaque client.

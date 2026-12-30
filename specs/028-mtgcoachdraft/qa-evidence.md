# Vérifications de #145

- Avant implémentation, le contrôle du paquet échoue faute de chargeur. Après implémentation, `npm run coach:verify` vérifie la signature et la reconstruction, le cache absent ou corrompu, un paquet altéré ou trop gros, une panne HTTP, l’activation après redémarrage, la non-régression de version et le rejet d’un moteur incompatible. Les mises à jour simulées utilisent une clé jetable.
- `npm run check` sur Node 26.13.1, Windows. Format, lint, types, données et rapports validés. Vitest avec couverture, 1 476 réussites et 3 ignorés. Playwright, 93 réussites et 3 ignorés. Test HTTP du paquet et test du processus Lumen sans droits réseau ni écriture.
- Lumen, 250 tests lancés, 6 ignorés, aucun échec. `python banc.py` sur 1 076 choix, 57,8 % d’accord et 3,36 points perdus sur 55. Ce banc ne mesure pas un gain indépendant de la calibration. `python verifier_studio.py` dans Edge sur copie en mémoire, trois CLI simulées en draft et dans le panneau direct. Une requête annulée par le navigateur pendant la navigation a été journalisée côté serveur, les assertions passent.
- Veillée, `node factory/check-coach.mjs` sur 12 drafts du cube Titou. 540 paquets, 4 320 cartes. Égalité des notes et rangs avec le site hors IA. Le dépôt local MTGClient reste distinct. Il embarque le paquet, le chargeur et Node pour Windows.

## Limites de validation
Aucun appel facturé à une IA, aucune partie Arena réelle, aucune lecture de données de jeu par le service de mise à jour. La vérification humaine de 027 et les approbations projet restent nécessaires avant publication. Le nouveau chargeur doit être installé une première fois sur chaque client.

## Corrections de la revue du 30 décembre 2026

- Avant correction, cinq échecs reproduits dans Lumen. Écriture bloquée 1,70 s, réponse vide non gérée, partie bloquée derrière dix drafts, plan Boros dès une carte clé, note brute hors cube sans le relevé statique. Le test de relance du paquet échouait aussi.
- Avec le paquet signé de 29 311 octets, révision `1798642748560`, une session redémarrée avec l’enveloppe initiale garde sa révision. Une session neuve utilise la mise à jour. La signature est contrôlée dans chaque processus, le chargeur refuse une version incompatible. Lumen refuse une révision inattendue et une réponse incomplète. Les clients conservent moteur, révision, calibration et empreinte des données.
- Lumen sous Windows, 257 tests, 250 réussites et 7 ignorés. Sur le banc v2, 1 076 choix, 57,8 % d’accord et 3,36 points perdus sur 55. Temps p95 à chaud de 26,51 ms. Voir [sources et conditions](../../tests/fixtures/coaching/arena-powered-choices.md). Le panneau et la justification d’Ouroboroid indiquent Blanc-vert marqueurs.
- Edge sur copie en mémoire, assistant nommé et utilisable avec Début, flèche bas puis Tab, sans défilement horizontal à 360 et 457 px. Sélection sur ordinateur et envoi simulé aux trois CLI. Le test attend désormais le remplacement du sélecteur de session avant de suivre un lien de replay.
- Veillée à 1600 × 900, p99 des images de draft de 5,97 ms et du coach de 12,65 ms lors de la visite locale. Après séparation des effets de rayons et des panneaux, les cartes et leurs explications sont lisibles sur fond sombre. Sur les 4 320 cartes, vérification des scores et des rangs contre le site sans IA, puis du motif compact contre l’adaptateur TypeScript. Aucun compte distant requis.
- T017, le draft réel, la checklist et l’approbation humaine restent ouverts.

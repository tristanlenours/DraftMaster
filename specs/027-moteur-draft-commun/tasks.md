# Tâches

Une étape à la fois. Chaque test échoue d’abord pour la bonne raison.

## 1. Filets de sécurité

- [x] T001 Créer l’issue GitHub et la branche depuis `main`.
- [x] T002 Exporter les 1 076 choix et le classement actuel de Lumen dans `tests/fixtures/coaching/`, sans date ni identifiant. (SC-001, SC-003)
- [x] T003 Comparer les résultats d’`evaluatePack` avant et après. Pas de donnée figée dans le dépôt : les notes du catalogue évoluent. (SC-002)

## 2. Moteur (P1)

- [x] T004 Extraire les constantes vers `community-cubes@1`. T003, `test:reference` et `test:replay` passent sans changement. (FR-002)
- [x] T005 Test du banc en échec, puis `arena-powered@1` et l’affinité graduée. (FR-003, SC-001)
- [x] T006 Tests des cas limites : hybride, phyrexian, terrains, bornes, doublons, pool vide.
- [x] T007 Conversion de `guide.json`, plafond du plan, mesure confirmée par le test du banc. (FR-007)

## 3. Liaison (P1, P2)

- [x] T008 Adaptateur `src/mtgcoachdraft/arena.ts` : contrat, échelle, somme des raisons, état du pool. (FR-004, FR-005, FR-006)
- [x] T009 `src/cli/draft-engine.ts` : lignes invalides, version inconnue, arrêt propre, aucune écriture ni réseau. (FR-008)
- [x] T010 `companion/moteur.py` : lancement, délai, relance, réponse tardive, Node absent. (FR-009, SC-004)

## 4. Bascule de Lumen (P1, P2)

- [x] T011 Brancher `commentaire.py`, puis `overlay.py` et `nuage.py`. Vérifier les raisons affichées, les compteurs et les noms anglais. (FR-010, FR-011)
- [x] T012 Brancher `construction.py` : cartes à retirer et listes.
- [x] T013 Retirer les formules de `coach.py` et `compass` d’`archetypes.py`. Adapter `test_moteur.py` et `banc.py`. (FR-001, SC-005)
- [x] T014 Produire la liste des conseils qui changent. (SC-003)

## 5. Preuves

- [x] T015 `npm run check` (dont l’absence du cube d’Arena sur le site, FR-012), tests de Lumen, `verifier_studio.py` et comparaison visuelle du draft rejoué.
- [x] T016 Écrire `qa-evidence.md`, mettre à jour les deux `AGENTS.md`, `CONTEXT.md` (Calibration) et créer l’ADR du processus local.
- [ ] T017 Ouvrir la PR. Relecture de SC-003 et essai dans un vrai draft par Tristan.

Dépendances : 1 → 2 → 3 → 4 → 5.

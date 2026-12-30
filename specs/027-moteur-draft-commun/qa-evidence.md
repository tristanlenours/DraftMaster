# Preuves

Relevé du 28 décembre 2026, sous Windows et Node 26.13.1, sur la branche `feat/shared-draft-engine`.

## Critères de la spec

| Critère                                                  | Résultat                                                                                                                                                          |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SC-001 : banc de 1 076 choix, 57 % et 3,5 points au plus | 57,8 % et 3,36 points. Le test `draft-engine.test.ts` le vérifie en continu                                                                                       |
| SC-002 : le site ne change pas                           | 4 320 boosters évalués avant et après sur quatre cubes : fichiers identiques à l’octet. Tests de référence et de rejeu réussis (30), valeurs attendues inchangées |
| SC-003 : conseils qui changent                           | 47 sur 1 076, dans [conseils-modifies.md](conseils-modifies.md). À relire                                                                                         |
| SC-004 : moins de 50 ms dans 95 % des cas                | Classement : 95 % sous 5 ms. Écran complet : 95 % sous 17 ms. Premier conseil, Node compris : 172 ms                                                              |
| SC-005 : plus de formule dans `companion/`               | Aucun `appraise`, `recommend` ni `compass`. `votes` ne reste que dans `jumeau.py`, sans lien avec le draft                                                        |

## Vérifications

- Vitest avec couverture : 1 424 réussis, 3 ignorés. Un premier passage avait échoué sur un dépassement de délai (relecture de toutes les fiches de cartes), pendant que d’autres suites tournaient.
- Playwright : 91 parcours réussis, 3 ignorés.
- Format, ESLint, types, faits des cartes, synergies, données du coach et rapports : aucune erreur.
- Lumen : 253 tests lancés, aucun échec. Seul fichier écarté : `test_ui.py`, qui porte sur la démonstration statique. Cinq tests ignorés : ils dépendent des journaux Arena du moment.
- `verifier_studio.py` : parcours complet réussi dans Edge, sur une copie en mémoire.
- Panneau d’un draft simulé, avant et après : même aspect. Les notes affichées bougent de 0,1 au plus.
- Processus lancé avec le modèle de permissions de Node : aucune écriture, aucun processus enfant, aucune connexion nécessaires.
- Pannes simulées : moteur muet, arrêté, Node absent, réponse tardive, demande refusée. Lumen passe en note brute, l’annonce et relance.

## Non vérifié

- Un vrai draft dans Arena.
- `hugues_pauper` et `titou_arena_peasant_plus` ne sont pas dans la comparaison avant/après : leur contexte de coaching ne se charge pas hors du site.
- La qualité du conseil dans les extensions classiques, qui n’ont pas de banc.
- Les réglages d’Arena ont été choisis sur ce même banc : le gain sur l’ancien Lumen est trop petit pour être affirmé.

## Revue humaine

- [ ] Les 47 conseils qui changent sont acceptables
- [ ] Un draft réel suivi avec Lumen

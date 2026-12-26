# Preuves de validation

Mesures du 22 décembre 2026, sous Windows, sur le cube Titou Tribal.

| Vérification | Résultat |
| --- | --- |
| Chrono, bot remplaçant et reprise de siège | `tests/unit/multiplayer-draft/coordinator-clock.test.ts` |
| Salons indépendants, lien inconnu, anciens Accès de reprise | `tests/unit/multiplayer-draft/salons.test.ts` |
| Même parcours par HTTP, avec redémarrage du serveur | `tests/integration/multiplayer-salons-http.test.ts` |
| Deux appareils, dont un écran de 360 px : invitation, chrono, choix automatique, remplacement, reprise, choix simultanés | `tests/browser/multiplayer-salons.spec.ts` |
| Huit joueurs qui confirment ensemble, 45 Tours | 360 choix sur 360, réponse la plus lente 165 ms |
| Même essai avant la correction du stockage | 112 choix refusés : Windows ne remplace pas un fichier en cours de lecture. Reproduit par `tests/integration/multiplayer-draft-store-concurrency.test.ts` |
| Contrôles statiques et données | tous réussis |
| Vitest | 1236 réussis, 3 ignorés |
| Playwright | 73 réussis, 2 ignorés |

## Redéploiement (26 décembre 2026)

| Vérification | Résultat |
| --- | --- |
| Emplacement des fichiers, avec et sans `CUBE_WORKSHOP_DIR` | `tests/unit/storage/draft-storage.test.ts` |
| Draft Solo, Salon commun et Salon privé repris après un redéploiement, avec un nouveau secret de reprise | `tests/integration/draft-storage-redeploy.test.ts`, en échec avant la correction |
| Vrai serveur arrêté brutalement puis relancé sur le même dossier | draft Solo et Salon privé retrouvés, rien écrit sous `data/` |
| Contrôles statiques et données | tous réussis |
| Vitest | 1329 réussis, 3 ignorés |
| Playwright | 77 réussis, 3 ignorés, 3 délais dépassés pendant qu’une autre suite tournait sur la machine ; ces 3 tests réussissent relancés seuls |

## Non vérifié

- Une vraie soirée avec plusieurs personnes, sur des téléphones et des réseaux différents.
- Le serveur de production et son volume durable.
- La qualité des choix du bot remplaçant : seule leur validité est testée.

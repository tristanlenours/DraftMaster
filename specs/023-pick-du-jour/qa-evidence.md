# Preuves — Pick du jour

| Règle                                                                                   | Preuve                                                        |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Même booster de 15 cartes distinctes pour tous, au moins deux Premiers choix            | `tests/unit/daily-pick/pack.test.ts`                          |
| Changement de jour à minuit, heure de Paris ; six jours rejouables                      | `pack.test.ts` (calendar), `daily-pick-http.test.ts`          |
| Rien n’est révélé avant le choix                                                        | `daily-pick-http.test.ts`, `tests/browser/daily-pick.spec.ts` |
| Choix définitif, Take modifiable, votes simultanés tous comptés                         | `daily-pick-http.test.ts`                                     |
| Booster figé quand le cube change ; numéro de navigateur jamais stocké                  | `daily-pick-http.test.ts`                                     |
| Demandes invalides refusées sans écriture                                               | `daily-pick-http.test.ts`                                     |
| Hors connexion : verdict affiché, rien d’enregistré                                     | `daily-pick-http.test.ts`                                     |
| Parcours complet à deux membres, ordinateur et mobile ; HTML d’un Take affiché en texte | `tests/browser/daily-pick.spec.ts`                            |

Reste au relecteur : juger les seuils du verdict sur quelques boosters réels, puis approuver.

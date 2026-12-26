# Preuves — Quiz

| Règle                                                                                      | Preuve                                              |
| ------------------------------------------------------------------------------------------ | --------------------------------------------------- |
| Dix cartes différentes par partie, une seule réponse juste, dans les six cubes             | `tests/unit/web/quiz.test.ts` (72 parties simulées) |
| Le nom de la carte n’apparaît pas dans l’effet ; jamais deux cartes au même texte          | `tests/unit/web/quiz.test.ts`                       |
| Avis des pros tirés des Voix existantes, « Pour » n’est pas la réponse facile              | `tests/unit/web/quiz.test.ts`                       |
| Questions ratées qui reviennent, trois au plus, jusqu’à la bonne réponse                   | `tests/unit/web/quiz.test.ts`                       |
| Partie complète sur ordinateur et mobile, score et erreurs gardés après rechargement       | `tests/browser/quiz.spec.ts`                        |
| Clavier seul, double Entrée sans réponse accidentelle, illustration indisponible remplacée | `tests/browser/quiz.spec.ts`                        |

Reste au relecteur : jouer une partie sur son cube et juger la difficulté des mauvaises réponses.

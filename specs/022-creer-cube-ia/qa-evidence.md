# Preuves de validation

Mesures du 22 décembre 2026, sous Windows.

| Vérification | Résultat |
| --- | --- |
| Quotas, couleurs, tribus, réponses illisibles de l’IA | `tests/unit/cube-creation/assemble.test.ts` |
| Proposition, enregistrement, retrait, droits, double clic, usage dans la chaîne | `tests/integration/guild-cubes-http.test.ts` |
| Écran de 390 px : idée, aperçu, enregistrement, cartes, impression, Draft solo, retrait | `tests/browser/guild-cubes.spec.ts` |
| Vraie IA (DeepSeek V4.1 Flash par OpenRouter), plusieurs idées | 3 à 7 s par proposition, toutes exploitables |
| Contrôles statiques et données | tous réussis |
| Vitest | 1260 réussis, 3 ignorés |
| Playwright | 74 réussis, 2 ignorés |

## Limites constatées avec la vraie IA

- La bibliothèque compte 2 014 cartes. Une tribu peu représentée (Pirates : 10 créatures) est refusée, et la proposition le dit.
- Une contrainte d’extension (« que Dominaria ») n’est pas appliquée. La proposition le dit.
- Un archétype sans tribu peut encore porter le nom d’un type de créature peu présent. Le nom de l’archétype n’est pas modifiable dans l’app.

## Non vérifié

- La qualité de jeu d’un cube créé : personne n’a joué avec.
- Le serveur de production et son volume durable.
- La création par plusieurs membres au même moment sur le serveur réel.

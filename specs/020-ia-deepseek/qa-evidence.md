# Preuves de validation

Mesures du 22 décembre 2026, avec les vraies clés, sur des cartes de Titou Tribal.

| Vérification | Résultat |
| --- | --- |
| Conseils de pick réels | 24 sur 24 par DeepSeek, médiane 1,4 s, maximum 2,7 s |
| Même prompt sur Gemini | 2,1 à 3,7 s sur 6 appels |
| Coût d’un conseil | environ 0,0005 $ avec le plafond de prix, 0,0018 $ sans |
| Decks de 40 cartes réels | 6 sur 8 acceptés en 1,9 à 3,2 s, environ 0,002 $ ; les refus analysés viennent de pools tirés au hasard, trop pauvres dans les couleurs choisies |
| Même deck avant correction | 0 sur 3, puis 2 sur 8 avec les seuls identifiants courts, dont un de 40 cartes sans terrain de base |
| Traductions réelles | 8 sur 8 gardent symboles, nombres et lignes ; un nom est resté en anglais (Guttersnipe) |
| Chat du Companion | premier mot en 0,7 s, réponse complète en 1,1 s |
| Clé OpenRouter refusée | Gemini répond : conseil en 2,2 s, traduction en 7,8 s |
| Contrôles statiques et données | tous réussis |
| Vitest | 1218 réussis, 3 ignorés |
| Playwright | 70 réussis, 2 ignorés |

Lors d’un premier essai chargé, un conseil sur dix a dépassé 5 secondes (DeepSeek puis Gemini trop lents) : Jev a répondu, comme prévu.

## Non vérifié

- Le serveur de production et ses variables d’environnement.
- Une photo réelle après ce changement : seuls le choix de la clé et la source du modèle y ont changé, couverts par les tests.
- La qualité stratégique des conseils, jugée seulement sur leur validité.

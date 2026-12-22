# Une seule IA pour le site : DeepSeek, Gemini en secours

1. Le conseil de pick, la proposition de deck de 40 cartes, le chat du Companion, la lecture des photos de deck et la traduction de carte interrogent d’abord OpenRouter avec le modèle de `AI_MODEL`, par défaut `deepseek/deepseek-v4.1-flash-1214`.
2. `OPENROUTER_PREMIUM_API_KEY` est la clé prioritaire, `OPENROUTER_API_KEY` son alternative. `OPENROUTER_MODEL` n’est plus lu.
3. Gemini prend le relais quand OpenRouter échoue, tarde ou rend une traduction infidèle. Un conseil de pick garde son délai global de 5 secondes, dont 2 réservées à Gemini. Une panne, un quota ou un crédit épuisé met OpenRouter de côté une minute, sauf si aucune clé Gemini n’est disponible.
4. Les appels de texte demandent les hébergeurs les plus rapides, sans réflexion cachée, sous un plafond de 0,30 $ / 1,20 $ par million de tokens (entrée / sortie) pour le modèle par défaut.
5. Pour un deck, l’IA choisit les cartes et le moteur local compte : il complète à 40 et refuse une liste qui ne choisit pas. L’explication affichée ne contredit jamais le nombre de terrains.
6. L’interface nomme le fournisseur qui a réellement répondu.

## Hors périmètre

Les décisions Jev (bots, repli du conseil) et l’amélioration d’image payante en 4K, que DeepSeek ne sait pas produire, gardent leur service. Créer un cube avec l’IA fera l’objet d’une autre spécification.

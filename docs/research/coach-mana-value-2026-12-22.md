# Valeur de mana des cartes citées — 22 décembre 2026

Le coach reçoit désormais la valeur de mana des cartes du pool et, si Up the Beanstalk est présent, des exemples de sorts de valeur cinq ou plus. Il vérifie les valeurs explicites et les listes de seuils reconnues, en excluant les coûts variables et les coûts à plusieurs faces du contrôle des valeurs fixes. Les tests distinguent la carte lancée de celle qui permet de la lancer.

## Comparaison à pool constant

Le rejeu du [draft précédent](artifacts/coach-forced-fetch-2026-12-21.json) maintient les 45 choix. Au P3P5, le filtre retire Up the Beanstalk des exemples de sorts à cinq manas ou plus et conserve Crux of Fate. Au P2P1, il préserve une explication valide sur Mana Vault et Crux of Fate.

Deux nouveaux appels avec les mêmes boosters et les mêmes choix antérieurs confirment que les réponses varient. Helium choisit Mana Vault au P2P1 et Force of Will au P3P5, où Relic of Legends devient une alternative. Il n’attribue plus une valeur de cinq à Up the Beanstalk.

## Draft complet

Titou Tribal, graine 42, sièges fixes. Le joueur suit les recommandations jusqu’à la construction du deck. Chaque choix et chaque alternative appartient au booster correspondant.

Helium répond aux 42 appels en moins de cinq secondes, avec une médiane de 2,388 s et un maximum de 4,831 s. Les trois derniers picks sont traités localement. Les temps sont ceux du routeur en préchargement. DeepSeek n’a pas été sollicité sur cette session. Cette disponibilité ne préjuge pas des sessions suivantes.

Au P3P5, Helium choisit Relic of Legends et explique correctement que son lancement ne déclenche pas la pioche. Aucune nouvelle erreur de seuil relevée dans les conseils principaux. Le rejeu final corrige quatre explications, sans changer les 45 cartes.

- P2P1 — Mana Vault inflige une blessure au début de l’étape de pioche si elle est engagée. Piocher plusieurs cartes ne multiplie pas cet effet.
- P2P3 — Jungle Hollow n’a pas les types imprimés requis par Verdant Catacombs. Son arrivée engagée n’en est pas la cause.
- P3P3 et P3P9 — Fabled Passage et Evolving Wilds cherchent une base engagée. Seul Fabled Passage la dégage ensuite si son contrôleur a au moins quatre terrains.

Le contrôle reste partiel. Une formulation générale comme « mana sécurisé » ne prouve pas qu’un sort multicolore sera lançable à temps. Les constats portent sur les explications, sans mesure du niveau final du deck.

Le [journal](artifacts/coach-mana-value-2026-12-22.json) contient le draft direct (live), les deux appels à pool constant (paired) et les écarts des rejeux de la session précédente (replay) et de la nouvelle session (after).

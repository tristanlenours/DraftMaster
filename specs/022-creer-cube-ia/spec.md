# Créer un cube depuis l’app avec l’IA

1. Un membre de la guilde décrit son idée, choisit une taille (360, 450 ou 540 cartes) et un niveau de puissance. L’app répond par une Proposition de cube : nom, présentation, un archétype par paire de couleurs, liste complète, chiffres et réserves.
2. L’IA décide des archétypes et de leurs cartes clés. Elle ne choisit que parmi les cartes que l’app lui présente. Le moteur local vérifie chaque réponse, remplit les quotas (couleurs, terrains, créatures, réponses, courbe) et signale ce que la bibliothèque ne permet pas.
3. Seules entrent les cartes de la bibliothèque de la guilde dont l’édition exacte est connue. Aucune carte n’est inventée ni cherchée sur le réseau. Aucun doublon.
4. Le niveau de puissance est un fait, pas un avis : Pauper (légale en Pauper ou tirée en commune), Peasant (communes et inco), Synergies (légale en Legacy), Vintage (toutes, Power compris).
5. Rien n’est enregistré avant la confirmation. Le Cube de guilde enregistré suit toute la chaîne : Cubes, Cartes et Liste physique, Impression, Draft solo, Draft multijoueur, Deck Lab, tournois.
6. Le profil d’archétypes d’un Cube de guilde est provisoire : choisi par l’IA à la création, jamais relu. Son `coachReadiness` est `partial`, ses preuves sont `curated_inference` en confiance D, et ses Drafts solo ne sont pas homologués.
7. Retirer un Cube de guilde le masque des listes. Les drafts et tournois déjà commencés continuent de le lire.
8. Créer et retirer demandent la connexion à la guilde, comme les modifications de la Liste physique. Une seule création tourne à la fois.
9. Sans IA disponible, la création échoue et le dit. Si l’IA ne répond pas pour un archétype, le moteur choisit seul ses cartes et la proposition le signale.

## Stockage

Un Cube de guilde a les mêmes fichiers qu’un cube publié, dans `created-cubes/<cubeKey>/` sous le dossier de l’atelier (`CUBE_WORKSHOP_DIR`), donc sur le même volume durable. Sa clé commence par `guilde_`. Il n’entre pas dans le dépôt ni dans `npm run data:sync`.

## Choix assumé

La séparation « analyse à froid, exécution à chaud » d’`AGENTS.md` reste vraie au moment du draft : le moteur lit un profil déjà écrit et ne déduit rien. Mais ce profil vient d’un modèle léger, une seule fois, à la création. Il est donc marqué provisoire et ne nourrit ni les records ni la Ligue de cubes. Un cube qui mérite mieux passe par l’analyse complète et entre dans `data/cubes/`.

## Hors périmètre

Cartes absentes de la bibliothèque, archétypes à trois couleurs, image de couverture, retouche de la proposition avant enregistrement (la Liste physique le permet après), import d’un cube CubeCobra comme nouveau cube.

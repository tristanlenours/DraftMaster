# Base de connaissance des cartes et des cubes

Ce que la guilde sait de chaque carte, où c’est écrit, et comment continuer à l’étudier.

## Ce qu’elle contient

| Savoir                                                                     | Fichier                                              | Portée                  |
| -------------------------------------------------------------------------- | ---------------------------------------------------- | ----------------------- |
| Résumé et quatre situations de jeu (départ, développement, parité, retard) | `data/cards/items/<carte>.json`, `objectiveAnalysis` | La carte, partout       |
| Rôle, conseil de jeu, partenaires, dangers, matchups                       | `data/cards/items/<carte>.json`, `cubeAnalyses`      | La carte dans un cube   |
| Verdict sur une carte du maybeboard                                        | `data/cubes/<cube>/maybeboard-notes.json`            | Un cube                 |
| Voix : l’avis public d’un grand joueur                                     | `src/web/pro-voices.js`                              | La carte ou un principe |

Les scores de puissance n’en font pas partie : ils ont leurs propres règles et leurs propres tests.

## Savoir où on en est

```
npm run cards:knowledge
```

Une ligne par cube : cartes étudiées, maybeboard commenté, cartes qui ont une Voix, et analyses à relire parce qu’elles citent une carte partie du cube. `-- --stale` nomme ces dernières.

## Étudier des cartes

1. `npm run cards:knowledge -- --next <cube> --limit 30` donne les prochaines cartes avec leur texte de règles. `shared` donne celles qui manquent dans plusieurs cubes, `pool` celles sans résumé.
2. Écrire les notes dans un fichier texte (format ci-dessous), en partant du texte de règles et jamais de mémoire.
3. `npm run cards:knowledge -- --apply notes.txt` vérifie puis écrit. Une note refusée laisse sa carte intacte. `--force` remplace une analyse déjà faite.
4. `npm run data:sync`, puis les tests.

```
# commentaire
@Goblin Bombardment
s|Transforme chaque créature en un point de dégât, sans payer de mana.
q|30 40 45 35
a|Ce que la carte apporte à ces cubes.
n|Phrase propre au cube de Nico (facultatif).
p|Phrase propre au cube de Papayou (facultatif).
h|Comment la jouer, concrètement.
+|Blood Artist|Sacrifice|Pourquoi elles vont ensemble.
-|Swords to Plowshares|Exil|Pourquoi c’est un danger.
v|storm:raison; blink:raison
d|aggro:raison
```

- `s` résumé et `q` situations (quatre nombres de 10 à 50) valent partout ; ils peuvent être écrits seuls.
- `a`, `h` et au moins un partenaire `+` sont nécessaires pour une analyse de cube. Hors terrain, il faut aussi un danger `-`.
- Un partenaire absent du cube est retiré de l’analyse de ce cube, et signalé.
- `v` et `d` sont les matchups favorables et défavorables. Les clés sont dans `scripts/lib/card-knowledge.mjs`.
- L’outil écrit les analyses de Nico et de Papayou. Celles des autres cubes se modifient dans le fichier de la carte.

## Commenter le maybeboard

`data:sync` recalcule les suggestions ; `maybeboard-notes.json` garde ce qu’on en pense, et survit quand une suggestion disparaît puis revient.

```json
{
  "notes": {
    "Nom de la carte": {
      "verdict": "tester",
      "note": "Une vraie phrase, qui dit pour quel deck et à la place de quoi."
    }
  }
}
```

Verdicts : `adopter`, `tester`, `passer`. Une suggestion peut être bien notée et mériter `passer` : le verdict juge ce cube, pas la carte.

## Ajouter une Voix

Règles dans `specs/024-voix-des-pros/spec.md`. L’essentiel : une source publique signée et datée du joueur, lue ou écoutée en entier, résumée en français sans guillemets, en précisant le cube ou le format dont il parle.

## Garder la base vivante

- **Une carte entre dans un cube** : `--next <cube>` la propose tant qu’elle n’est pas étudiée.
- **Une carte sort d’un cube** : `--stale` liste les analyses qui la citent encore.
- **Un nouveau set sort** : importer les candidates, `npm run data:sync`, puis commenter les nouvelles suggestions du maybeboard.
- **Un joueur publie un article ou une vidéo de cube** : ajouter ses Voix. Garder les avis contradictoires, l’année les départage.
- **Une analyse se révèle fausse en partie** : la corriger. C’est le meilleur moment pour apprendre.

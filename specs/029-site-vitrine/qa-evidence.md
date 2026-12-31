# Preuves 029

31 décembre 2026, branche `refactor/site-vitrine`.

- `npm run check` : code 0. 736 tests, 68 parcours navigateur, couverture 81,04 % des instructions.
- À l'écran : accueil, `/pick`, `/multi/ABCD` renvoyé à l'accueil avec ses styles, deck partagé ouvert avec ses terrains de base.
- Revue contradictoire par Neon (`gemini-4-neon-high`), quinze constats.

## Constats corrigés

| Constat | Suite |
|---|---|
| Adresse d'un deck partagé trop permissive | Identifiant simple exigé, test |
| Une ancienne adresse avec un identifiant ou une barre finale donnait une page morte | Renvoi à l'accueil par le serveur, test |
| Les records qui comptent leurs terrains par couleur les perdaient à l'écran et à l'impression | Terrains nommés à la lecture, test |
| Un draft archivé incomplet cachait toute la liste d'administration | Valeurs absentes affichées « — » |
| Textes et liens insérés sans échappement dans l'administration | Échappés, liens limités à `/reports/` |
| Impression d'un deck sans terrains, lien de record non encodé, écriture sans vidage sur disque, Échap sans effet sur un deck | Corrigés |

## Constats laissés au relecteur humain

- **Accès et administration** : trois points déjà présents avant cette branche, suivis en privé par le mainteneur.
- **Bancs Untapped** encore dans `package.json` : gardés avec les données `data/untapped_history` dont ils dépendent.
- **Accessibilité** : le deck partagé est désormais annoncé comme une fenêtre, mais les cartes fétiches des Magiciens ne s'ouvrent
  toujours pas au clavier. Déjà le cas sur `main`.
- **Gouvernance** : aucune issue n'est liée, pas de `plan.md`, et l'amendement 2.0.0 de la constitution demande sa propre PR.

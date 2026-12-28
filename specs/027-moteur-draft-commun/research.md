# Mesures

Relevé du 28 décembre 2026, sur des copies jetables. Aucun code du dépôt n’a été modifié.

## Méthode

1 076 choix de Powered Cube entièrement notés par Draftsmith (`data/untapped_history/drafts_backup.json`), soit le jeu de `companion/banc.py`. Pour chaque choix : le moteur met-il en tête la carte la mieux notée pour ce deck, et combien de points perd-il sinon ? Draftsmith est un repère, pas la vérité.

## Les deux moteurs aujourd’hui

Accord avec Draftsmith, puis points perdus sur 55.

| Note de départ    | Note brute seule | Moteur du site | Moteur de Lumen |
| ----------------- | ---------------- | -------------- | --------------- |
| Lumen             | 45,1 % · 5,56    | 52,9 % · 3,91  | 57,2 % · 3,50   |
| 17Lands seul      | 30,6 % · 9,20    | 33,6 % · 8,42  | 34,8 % · 8,52   |
| Catalogue du site | 43,3 % · 6,20    | 53,3 % · 4,03  | 55,9 % · 3,85   |

## Les réglages de Lumen dans le moteur du site

| Variante                                       | Notes de Lumen    | Notes du catalogue |
| ---------------------------------------------- | ----------------- | ------------------ |
| Actuel                                         | 52,9 % · 3,91     | 53,3 % · 4,03      |
| Engagement selon le nombre de sorts du pool    | 53,9 % · 3,87     | 53,0 % · 4,01      |
| Couleurs graduées, au lieu des deux premières  | 53,9 % · 3,91     | 51,9 % · 4,47      |
| Les deux                                       | 56,3 % · 3,67     | 53,0 % · 4,17      |
| Les deux, plancher de valeur, sans décote fixe | 56,6 % · 3,58     | 54,0 % · 4,08      |
| Idem, bonus de courbe divisé par quatre        | **57,2 % · 3,50** | 53,7 % · 4,13      |

Deux conclusions :

1. Le moteur du site peut égaler Lumen dans Arena, avec des réglages et une fonction de couleurs en plus.
2. Ces réglages n’améliorent pas nettement le site : 0,4 point d’accord gagné et 0,1 point sur 55 perdu avec la dernière variante. Sa calibration reste donc telle quelle.

## Échelle

Une note Lumen de 10 convertie par écart-type donne 66, au-delà du plafond de 55 du moteur : les meilleures cartes finiraient ex æquo. La conversion `1 + 5,4 × note` couvre exactement 1 à 55.

| Avec cette conversion                         | Tous les choix    | Dernier tiers du fichier |
| --------------------------------------------- | ----------------- | ------------------------ |
| Courbe divisée par quatre, sans fiche         | 57,2 % · 3,46     | 57,0 % · 3,51            |
| Courbe divisée par quatre, avec la fiche      | 57,9 % · 3,37     | 56,2 % · 3,66            |
| **Idem, bonus de plan plafonné à 0,3 sur 10** | **58,2 % · 3,36** | 56,5 % · 3,67            |
| Sans courbe, avec la fiche                    | 58,1 % · 3,34     | 56,2 % · 3,66            |

La ligne en gras est retenue : elle respecte FR-007 et SC-001. Les écarts entre ces variantes sont trop faibles pour les départager.

## Temps

Le moteur seul démarre en 100 ms environ et évalue un booster en moins de 0,2 ms. Le site complet peut demander jusqu’à 25 s d’attente (`serveur.py`) : il ne convient pas pour le conseil en direct.

## Limites

- Les réglages de Lumen ont été arrondis après lecture de tous ces drafts. Le résultat est donc optimiste. L’ordre chronologique du fichier n’a pas été vérifié.
- La note brute de Lumen contient des notes statiques d’Untapped, l’éditeur de Draftsmith. Une partie de l’accord est mécanique.
- Seul le Powered Cube est mesuré. Les extensions classiques (FRA, TRK) n’ont pas de repère équivalent.
- Ne plus régler les coefficients sur ce jeu : il sert désormais de garde contre les régressions.

## Après l’implémentation

Première version : 57,5 % · 3,48, mais 133 conseils changeaient. Certains venaient d’une règle oubliée : l’ancien Lumen coupait davantage un terrain hors couleurs, et le nouveau remontait donc des terrains inutiles. La règle a été reprise telle quelle, avec ses coefficients d’origine (0,35 et 0,5).

| Note de départ | Note brute seule | Moteur commun     | Ancien Lumen  |
| -------------- | ---------------- | ----------------- | ------------- |
| Lumen          | 45,1 % · 5,56    | **57,8 % · 3,36** | 57,2 % · 3,50 |
| 17Lands seul   | 30,6 % · 9,20    | 35,4 % · 8,29     | 34,8 % · 8,52 |

Il reste 47 conseils différents sur 1 076 ([liste](conseils-modifies.md)).

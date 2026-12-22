# Sorts à X lancés gratuitement — 21 décembre 2026

## Règle et validation

La [règle 107.3b de Magic](https://media.wizards.com/2024/downloads/MagicCompRules20240917.pdf#page=14) impose X = 0 pour un sort dont le coût de mana contient X, lorsque le texte ne fixe pas X et que le sort est lancé sans payer son coût de mana ni un coût alternatif comprenant X. Une simple réduction du coût ne fixe pas X à zéro.

Le coach fournit cette contrainte avant la rédaction du conseil et contrôle aussi les alternatives. Cette contrainte ne certifie pas qu’un effet autorise à lancer une carte donnée. Le classement et le routage sont inchangés.

- Bonfire of the Damned lancé gratuitement ne fait aucune blessure. Son miracle permet de payer X. Avec X = 2, le coût de miracle est {2}{R} et la valeur de mana sur la pile atteint 5 grâce aux deux X imprimés.
- Martial Coup lancé gratuitement ne crée aucun jeton et ne détruit aucune créature.
- Primal Might lancé gratuitement ne donne aucun bonus, mais permet encore un combat.

## Vérification sur les mêmes boosters

Le [journal précédent](artifacts/coach-land-entry-2026-12-21.json) contient le conseil fautif de Maelstrom Archangel au P3P10. Le rejeu de ses 45 réponses avec le nouveau contrôle modifie uniquement ce conseil par rapport à la version déjà vérifiée. Le choix reste le même.

Deux demandes supplémentaires à Helium ont repris les pools et boosters d’origine. Au P1P15, le modèle distingue le miracle et donne le bon seuil de pioche pour Up the Beanstalk, mais reste vague sur le lancement gratuit. Au P3P10, il indique spontanément que Bonfire lancé gratuitement vaut X = 0 et ne fait aucun dégât.

## Nouveau draft

Titou Tribal, graine 42, sièges fixes. Le joueur suit les recommandations jusqu’à la construction du deck. Les 45 choix et toutes les alternatives sont présents dans leurs boosters.

Helium répond aux 44 appels. La médiane mesurée au routeur est de 2,318 s et le maximum de 3,796 s. Aucun appel à DeepSeek. Au P2P15, le moteur choisit la dernière carte, Trelasarra, sans demande au modèle. Ce temps de préchargement ne représente pas nécessairement l’attente dans l’interface.

Dans ce draft, Ruinous Path remplace Bonfire au P1P15. Au P2P10, le coach indique correctement le seuil X = 4 de Primal Might pour Up the Beanstalk. Au P3P10 il indique que Maelstrom Archangel impose X = 0 pour Primal Might lancé gratuitement. Il ne précise pas dans cette réponse que le combat reste possible.

## Relecture et corrections supplémentaires

Le rejeu hors ligne conserve les 45 choix et modifie cinq explications principales.

| Pick | Correction                                                                 |
| ---- | -------------------------------------------------------------------------- |
| P1P5 | Tovolar exige des blessures de combat à un joueur.                         |
| P1P8 | Chevill exige la mort d’un permanent adverse portant un marqueur prime.    |
| P2P3 | Kolaghan’s Command renvoie la carte de créature en main.                   |
| P2P8 | Le pool contient 7 Humains avant le choix, changelins inclus, hors jetons. |
| P3P9 | Le pool en contient 11 avant le choix.                                     |

La relecture ne garantit pas l’exactitude de toutes les formulations. Le moteur présente encore Trelasarra comme une priorité pour un plan Elfes alors que la carte est imposée. L’explication de Terramorphic Expanse au P3P7 reste ambiguë sur le terrain qui arrive engagé. Le bénéfice observé porte sur les explications, sans mesure du niveau du deck final.

Le [journal de contrôle](artifacts/coach-free-x-2026-12-21.json) contient la session en direct (live), les deux nouveaux appels à pool constant (paired) et les écarts des deux rejeux (replay et after).

# 030 : « Mes matchs » remplace l’analyse de Lumen

Demande de Tristan, 31 décembre 2026 : retirer l’analyse de Lumen, et retrouver sur le site ses decks, ses résultats et ses drafts, d’Arena comme de Veillée. Très simple pour commencer.

## Ce que voit le joueur

1. Quatre onglets : **Résumé**, **Decks**, **Parties**, **Drafts**. Chacun a son adresse (`/matchs?vue=decks`).
2. Les filtres Jeu (Arena ou Veillée), période, format et joueur valent pour tous les onglets.
3. **Decks** donne une ligne par deck : couleurs, format, résultats, dernière partie. La page d’un deck montre sa dernière liste et ses parties.
4. Un draft mène à son deck et à ses parties, une partie mène à son deck et à son draft.
5. Lumen garde le conseil en direct, « Analyser le deck », « Bilan de la partie » et le bilan du draft. Ses liens ouvrent « Mes matchs » sur la bonne partie.

## Exigences

- **E1** Un deck de draft se reconnaît à son draft. Sans draft connu, les parties d’un même format et des mêmes couleurs forment un deck.
- **E2** Une partie finie ou un draft de Veillée est converti à l’arrivée dans le format des matchs de Lumen (`src/veillee/matches.ts`). Aucune migration.
- **E3** Une conversion impossible est notée dans le journal du serveur et ne fait jamais échouer l’envoi du joueur.
- **E4** Aucune note, aucun conseil n’est calculé par le site (ADR 0003).
- **E5** Un envoi répété ne compte qu’une fois.

## Limites connues

- Une partie de Veillée n’a pas de replay tour par tour, et l’on ne sait pas qui a commencé. Elle ne compte pas dans « en commençant » et « en second ».
- Les parties jouées avec une version de Veillée antérieure au 31 décembre 2026 ne sont pas reliées à leur draft.
- Les envois de Veillée reçus avant cette version restent dans `veillee_reports` sans apparaître dans « Mes matchs ».
- Les séries d’exercices, la comparaison avec soi-même et les bilans de session de Lumen n’ont pas d’équivalent ici.

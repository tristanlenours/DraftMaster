# Moteur de draft commun

Un seul moteur classe les cartes d’un booster, pour le site et pour Lumen.

**Branche** : `feat/shared-draft-engine`, à créer depuis `main` | **Rédigée le** : 28 décembre 2026 | **Statut** : à valider
**Issue** : [tristanlenours/DraftMaster#141](https://github.com/tristanlenours/DraftMaster/issues/141)
**Demande** : « J’aimerais que le moteur de coaching de draft soit commun. Toujours essayer d’aller vers de la modularité sans réinventer la roue. »

## Constat

Le site classe les cartes avec `evaluatePack` (`src/domain/coaching`). Lumen refait ce travail en Python avec `appraise` (`companion/coach.py`). Les deux règles divergent, et une correction faite d’un côté ne profite pas à l’autre. Les mesures sont dans [research.md](research.md).

## Parcours

### P1. Le même conseil qu’aujourd’hui dans Arena, donné par le moteur commun

Le joueur drafte dans Arena. Lumen envoie au moteur commun le booster, le pool et ses notes brutes, puis affiche le classement reçu.

- **Étant donné** un booster et un pool, **quand** Lumen demande un conseil, **alors** chaque carte reçoit sa note brute, sa note pour le deck et des raisons chiffrées dont la somme explique l’écart.
- **Étant donné** un premier choix sans pool, **alors** la note pour le deck est égale à la note brute.
- **Étant donné** une partie de l’écran déjà validée (écussons, cadre « Meilleur choix », bandeau, panneau), **alors** son aspect ne change pas.

Test indépendant : rejouer un draft enregistré, sans Arena ouvert.

### P1. Le site ne bouge pas

- **Étant donné** un draft solo, multijoueur ou simulé, **quand** il est rejoué après le changement, **alors** scores, picks des bots et explications sont identiques.

Test indépendant : `npm run test:reference` et `npm run test:replay`, sans modifier leurs données de référence.

### P2. Lumen reste utile quand le moteur ne répond pas

- **Étant donné** un PC sans réseau, **alors** le conseil est complet.
- **Étant donné** un moteur absent, bloqué ou arrêté, **alors** Lumen classe par note brute, l’indique clairement et ne se fige pas. Il retente au choix suivant.

Test indépendant : arrêter le moteur au milieu d’un draft rejoué.

### P2. Le tri du deck suit le même moteur

- **Étant donné** un draft terminé, **quand** Lumen montre les cartes à retirer ou propose des listes, **alors** les notes viennent du même moteur que pendant le draft.

## Exigences

- **FR-001** : `evaluatePack` est le seul code qui calcule une note pour le deck. Lumen ne garde aucune formule de couleurs, de courbe, de rôle ou de synergie.
- **FR-002** : les réglages du calcul forment une **calibration** nommée et versionnée. Sans précision, le moteur applique celle d’aujourd’hui, inchangée.
- **FR-003** : une calibration propre au Powered Cube d’Arena reprend les réglages de Lumen. Aucun cube de la communauté ne l’utilise.
- **FR-004** : chaque réponse nomme la version du moteur et la calibration (constitution, principe III).
- **FR-005** : Lumen fournit les faits et la note brute de chaque carte. Une carte absente du catalogue du site est évaluée comme les autres.
- **FR-006** : le moteur rend aussi les couleurs du deck, les cartes jouables et les couleurs manquantes de chaque carte. Les textes de Lumen s’appuient sur ces valeurs.
- **FR-007** : la fiche `guide.json` est convertie vers le format d’archétypes du site. Il n’y a pas de second calcul de plan. Le bonus de plan départage des cartes proches, 0,3 point sur 10 au plus.
- **FR-008** : le moteur tourne sur le PC du joueur. Il n’ouvre aucun port, n’envoie rien sur le réseau et n’écrit aucun fichier.
- **FR-009** : un moteur indisponible n’est jamais remplacé par un second calcul. Seule la note brute reste, annoncée comme telle.
- **FR-010** : seules les raisons qui pèsent dans la note sont affichées comme raisons. Les compteurs du deck (débuts de partie, réponses, créatures) restent visibles à part.
- **FR-011** : les noms de cartes restent en anglais, les textes en français.
- **FR-012** : le Powered Cube d’Arena reste absent du site.

## Cas limites

Booster vide ou d’une carte ; pool vide ; deux exemplaires d’une carte ; carte inconnue de la base Arena ; mana hybride et phyrexian ; terrain sans couleur ou de cinq couleurs ; notes 0 et 10 ; format Pick Two ; extension sans statistiques 17Lands ; réponse tardive à un choix déjà passé ; Node absent.

## Critères de réussite

- **SC-001** : sur les 1 076 choix du banc d’essai, avec les notes brutes de Lumen, le moteur commun place en tête la même carte que Draftsmith dans au moins 57 % des cas et perd au plus 3,5 points sur 55. Lumen fait aujourd’hui 57,2 % et 3,50.
- **SC-002** : les tests de référence, de rejeu et de domaine existants passent sans changement de leurs valeurs attendues.
- **SC-003** : tous les choix où la carte conseillée change par rapport au Lumen actuel sont listés et relus par Tristan avant la fusion.
- **SC-004** : un conseil arrive en moins de 50 ms dans 95 % des cas, moteur déjà lancé. Le démarrage ne bloque pas l’affichage.
- **SC-005** : une recherche dans `companion/` ne trouve plus `appraise`, `recommend`, `votes`, ni de coefficient de contexte.

## Hors périmètre

Chaque sujet aura sa propre spec.

- Construction du deck : `construction.py` et `deck-recommender.ts` restent deux algorithmes. Seules les notes deviennent communes.
- Signaux de table : `flux.py` et `wheel-signals.ts`.
- Retrait de l’ancien compagnon `src/companion/` et déplacement de `llm-router.ts`.
- Installateur pour les amis, qui devra fournir Node.
- Nouvelle calibration des cubes de la communauté : la mesure ne la justifie pas.

## Décisions prises

| Question                          | Décision                     | Raison                                                                             |
| --------------------------------- | ---------------------------- | ---------------------------------------------------------------------------------- |
| Quel moteur garder ?              | Celui du site                | Sept appels en dépendent déjà ; il atteint le niveau de Lumen avec les mêmes notes |
| Porter les réglages sur le site ? | Non                          | Avec les notes du catalogue, le gain est nul ou presque                            |
| Où tourne-t-il pour Lumen ?       | Dans un processus Node local | La spec 026 promet un fonctionnement sans connexion                                |
| Que faire en cas de panne ?       | Note brute, annoncée         | Une copie de secours recréerait le doublon                                         |

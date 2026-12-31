# DraftMaster, le site des Magiciens

DraftMaster est la vitrine des cubes du groupe *Les Magiciens* : leurs cartes, leurs archétypes, leurs proxies et leurs joueurs. Il tient les comptes, reçoit les parties envoyées par les joueurs et sert de référentiel aux autres programmes.

On ne drafte pas et on ne joue pas ici. Cela se passe dans **Veillée**, l'application du groupe, qui livre aussi **Lumen**, le compagnon de Magic Arena. Le partage des rôles est décrit dans [l'ADR 0003](docs/adr/0003-roles-du-site-et-de-l-application.md).

## Données et Architecture

L'organisation des données suit une architecture à **1 fichier JSON par carte** (`data/cards/items/<slug>.json`) et **1 fichier JSON par cube** (`data/cubes/<cubeKey>/cube.json`), validés par des schémas JSON Draft 2020-12 stricts.
Consultez [`data/README.md`](data/README.md) pour la documentation détaillée de l'architecture, du cycle de vie des cartes et cubes, et des règles de versioning.

Le snapshot `data/cubes/titou_tribal/2026-02-24.1.json` contient 545 instances du mainboard CubeCobra historique. Sa provenance, ses empreintes et sa méthode de reproduction sont documentées dans `data/cubes/titou_tribal/README.md`.

## Commandes

- `npm start` : lance le site sur `http://localhost:3000`.
- `npm run check` : contrôle complet, du format aux parcours dans le navigateur.
- `npm run cards:build` : régénère `data/cards/master-cards.json` à partir de `data/cards/items/`, la source de vérité. Ce fichier n'est pas versionné ; il est refait à l'installation, au build et au démarrage.
- `npm run data:sync` : synchronise les fiches et les index `cube.json`, puis refait `master-cards.json`.
- `npm run cube:validate -- --file <chemin>` : vérifie le schéma et l'empreinte SHA-256 d'une liste de cube.
- `npm run coach:verify` : vérifie la signature et le contrat du moteur de note publié pour Veillée et Lumen.

## Ce que les applications attendent du site

| Adresse | Usage |
| --- | --- |
| `/api/lumen/*` | comptes, textes du coach DeepSeek, parties et drafts envoyés par Lumen et Veillée |
| `/api/mtgcoachdraft/v1` | moteur de note signé, fabriqué dans Veillée |

Ces contrats ne changent pas sans une version qui garde l'ancienne : des applications déjà installées s'en servent.

## Gouvernance

- `CONTEXT.md` définit le vocabulaire.
- `.specify/memory/constitution.md` définit les exigences de qualité et de validation humaine.
- `docs/` conserve les décisions, recherches et consignes de contribution.
- `AGENTS.md` décrit les règles de travail applicables au dépôt.

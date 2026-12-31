# ADR 0003 : le site montre et collecte, Veillée joue

Date : 31 décembre 2026. Statut : décidé par Tristan le 30 décembre 2026, accepté à la fusion.
Remplace l’ADR 0001 et la partie « construction » de l’ADR 0002.

## Contexte

Trois programmes savaient drafter ou conseiller : le site (solo, multijoueur, Deck Lab), Lumen (Python, Magic Arena) et Veillée (Rust, dépôt `MTGClient`). Le moteur de note était commun, mais son code vivait dans le site, qui en était le consommateur le moins utile. Chaque correction demandait de penser à trois écrans.

L’audit des imports du 30 décembre montre que la coupure est nette :

- le site sans draft, sans tournois et sans Deck Lab n’appelle plus `evaluatePack` ;
- le moteur signé tient en 19 fichiers, dont 5 ne servent qu’aux types ;
- environ 31 000 lignes de TypeScript et de JavaScript ne servent qu’au draft, aux tournois ou au Deck Lab.

## Décision

| Rôle | Où | Contenu |
| --- | --- | --- |
| Vitrine et référentiel | site DraftMaster | cubes, cartes, images, notes de puissance, archétypes, Voix, proxies, Pick du jour, Quiz, anciens records en lecture seule |
| Comptes et collecte | site DraftMaster | connexion, parties et drafts envoyés, retours des joueurs |
| Relais | site DraftMaster | textes DeepSeek, parce que la clé reste sur le serveur ; publication du paquet signé MTGCoachDraft |
| Draft | Veillée | moteur de note (`moteurs/draft`), bots, table, construction du deck, bancs de mesure |
| Jeu | Veillée | règles et IA (phase), table, coach de partie, ligue de mesure |
| Magic Arena | Veillée | Lumen, dans `arena/`, lancé par Veillée ; porté en Rust morceau par morceau |

Le site ne note plus un deck ni un paquet. Il fournit des faits et des notes de cartes, que Veillée recopie par ses exports.

## Conséquences

- **Plus de draft en ligne entre amis** tant que Veillée ne le propose pas. Choix assumé.
- **Le paquet signé se construit dans Veillée** et se dépose dans `mtgcoachdraft/v1.json`. La CI du site vérifie la signature et le contrat. L’égalité avec les sources se vérifie dans Veillée, où elles sont.
- **Les adresses déjà utilisées par les applications installées ne changent pas** : `/api/lumen/*`, `/api/mtgcoachdraft/v1`, envois de Veillée.
- **Aucune donnée n’est supprimée** en base. Les tables des tournois restent, sans écran.
- Les anciennes pages (`/draft`, `/multi`, `/tournaments`, `/deck-lab`) mènent à l’accueil, qui présente Veillée.

## Voies écartées

- **Garder le moteur dans le site** : il n’y sert plus à rien, et chaque réglage demanderait deux dépôts.
- **Réécrire Lumen en Rust d’un coup** : le rendu validé serait à refaire, sans gain immédiat pour le joueur.
- **Fusionner les deux dépôts** : le site est public et déployé seul ; Veillée embarque un moteur de règles et des images locales.
- **Emporter l’évaluation de deck à cinq axes et le simulateur TypeScript dans Veillée** : Veillée a déjà sa table, ses bots et son monteur en Rust. Ce code reste dans l’historique git (`aece0d1f`) si un besoin réel apparaît.

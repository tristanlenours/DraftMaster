# Revue du 13 décembre 2026

La revue inclut la version précédente des proxies depuis `95aff5da`, le commit `4190fde1` et les changements locaux des fonctionnalités 014 à 017. Le périmètre de publication exclut les travaux indépendants sur le catalogue de cartes et le coach.

## Standards

Écarts à la constitution du dépôt, dans `.specify/memory/constitution.md`.

- § I et étapes 2 et 7. Les dossiers 014 et 015 comportent des preuves de test. Les dossiers 016 et 017 ajoutent des spécifications. Les liens vers les tickets et la séquence complète de planification, de tâches et d’analyse préalable ne sont pas établis. Cette revue ne tient pas lieu d’approbation humaine.
- § V. Les boutons d’illustration communiquaient leur sélection par la couleur. Ils affichent désormais une coche et exposent leur état avec `aria-pressed`.
- § V. Les cellules de la planche ne se comportaient pas comme des boutons au clavier. Elles ont un rôle, un nom et un état de sélection. Entrée et Espace ouvrent le réglage de position.

Deux observations de conception ont donné lieu à des corrections. Le panier stockait une seconde sélection d’illustration. Il ne conserve plus que la quantité et utilise la sélection de l’aperçu. Les projets et la bibliothèque dupliquaient les contrôles de structure PNG et la publication des fichiers. Ils utilisent désormais `asset-storage.ts`, également utilisé par les votes pour publier les fichiers.

## Spec

- Priorité haute. « Un clic sélectionne l’impression et actualise un éventuel panier » (017, spec.md, ligne 7). Le basculement global pouvait exporter une autre illustration que celle affichée. Le test du studio vérifie les dimensions de l’image dans le PDF après changement.
- Priorité haute. « Sans protection, les écritures partagées et les appels IA sont désactivés » (015, qa-evidence.md, ligne 13). L’ancien sélecteur permettait encore une écriture du catalogue. Le test HTTP vérifie le refus sans mot de passe et les opérations en session privée.
- Priorité moyenne. « Chaque partage enregistre une version indépendante » avec « les décalages et le profil » (016, spec.md, ligne 17). L’identifiant d’une carte personnalisée changeait à la réouverture. Le test de partage vérifie que le second membre retrouve le décalage de 1,5 mm. Les anciennes clés restent lisibles.

La revue n’a identifié aucun ajout hors périmètre.

Bilan — Standards, trois écarts et deux observations de conception, avec une traçabilité préalable incomplète. Spec, trois écarts corrigés, dont deux prioritaires sur l’illustration exportée et les écritures partagées.

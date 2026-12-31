# Migration de l’atelier

1. Restaurer une copie de /data dans un répertoire privé hors Git. Comparer les SHA-256 et charger la dernière révision. Cet importeur traite le contenu observé le 31 décembre 2026 et refuse tout fichier inconnu.
2. Appliquer la migration SQL et créer le bucket privé draftmaster-workshop limité aux PNG. Réserver la clé de service au serveur.
3. Depuis la racine, avec les variables Supabase dans le processus, exécuter `node scripts/workshop-volume.mjs <copie/cube-workshop> --apply`. Aucune révision existante ne doit être écrasée. Relancer sans --apply pour contrôler. Le manifeste ne contient que les chemins et empreintes des révisions initiales.
4. Exécuter `node scripts/check-workshop-cloud.mjs <copie/cube-workshop>` avant ouverture des écritures sur Supabase. Cette commande écrit dans une portée QA aléatoire et la nettoie, puis laisse les données de production intactes. Après de nouvelles révisions en production, omettre le chemin.
5. Avec le volume encore monté, lancer `node scripts/serve-web.mjs --build-cards --supabase-workshop`. Le serveur vérifie le stockage et les révisions avant son écoute. Les fichiers de cubes de guilde sont matérialisés en cache temporaire. Vérifier les logs, les lectures et la santé avant détachement. Conserver cette commande après détachement.
6. Si le contrôle échoue, conserver le volume. Tant qu’aucune écriture cloud n’a été acceptée, revenir à la commande sans option Supabase. Après ouverture, garder Supabase comme source de vérité. Ne jamais repointer vers le volume périmé sans réconcilier les nouvelles écritures.

Le service existant utilise sa commande personnalisée. Après la fusion, aligner la commande dans Railway sur railway.json, puis vérifier le journal « Supabase ready » avant tout détachement. À la suppression du montage seul, conserver le volume et la commande. Ne jamais utiliser Wipe ou Delete.

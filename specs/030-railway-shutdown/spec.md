# Arrêt du serveur HTTP sur Railway

[Incident #149](https://github.com/tristanlenours/DraftMaster/issues/149) · [Preuves de vérification](qa-evidence.md)

## Critères d’acceptation

- Railway lance directement Node et reconstruit le catalogue avant de servir la première requête.
- SIGINT et SIGTERM suspendent les nouvelles connexions. Les requêtes déjà acceptées peuvent se terminer et le processus se ferme avec le code 0 en cas de succès.
- Une requête bloquée est interrompue au bout de dix secondes. Le processus signale cet échec avant la limite Railway de quinze secondes. Un second signal ne réinitialise pas le délai.
- Les tests Linux utilisent la commande de production. Les imports du serveur pour les tests locaux ne doivent pas installer de gestionnaire de signal.

## Limites de validation

La première livraison valide le démarrage. Le remplacement suivant permettra de contrôler le signal dans les journaux et la traduction du résultat par GitHub. Le maintien du volume exclut toute garantie de disponibilité continue pendant la bascule.

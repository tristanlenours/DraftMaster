---
name: draftmaster-comptes
description: "DraftMaster · Auditer l’authentification, les profils joueurs et bots et la collecte consentie depuis Veillée et Lumen."
---

# Comptes et collecte

Relier le bon joueur, le bon bot et la bonne version à une session consentie.

1. Tracer `src/lumen`, `src/veillee` et les routes de `scripts/serve-web.mjs` face à `crates/veillee-cloud` dans MTGClient. Lister les champs réellement stockés et ceux encore absents, surtout les versions de bot.
2. Avec des données synthétiques, tester session absente, propriétaire distinct, expiration, doublon et archives. Vérifier côté client que le refus bloque l’envoi. Garder les anciennes routes lisibles.
3. Exécuter Vitest sur `tests/integration/{account-gate,site-auth-gate,lumen-http,veillee-reports}.test.ts` en donnant les quatre chemins séparés. Distinguer tests locaux et contrôle déployé. Ne jamais inclure de jeton ou de journal privé dans un rapport.

## Décision

Les tests locaux utilisent des doublures. La couverture des profils de bots et le service déployé restent à vérifier. Conserver le périmètre, la version, le résultat avant/après et la prochaine expérience. Lancer le tableau depuis MTGClient en pointant `DRAFTMASTER` sur cette copie.

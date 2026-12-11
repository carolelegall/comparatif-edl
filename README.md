# Comparatif EDL

Application web pour agences immobilières : on dépose l'état des lieux d'entrée et l'état des lieux de sortie (PDF ou photos), l'IA les lit et les compare, l'agence vérifie et ajuste les imputations (prix, vétusté, quote-part du locataire, autres retenues), puis valide le dossier et télécharge un PDF récapitulatif pour restituer le dépôt de garantie.

**Étape actuelle : phase de test.** Pas d'inscription publique ni de paiement : les comptes sont créés par un administrateur avec une commande (voir plus bas). Aucun e-mail ni document n'est envoyé au locataire par l'application.

## Ce qu'il faut avoir

- Un serveur (ou un ordinateur) avec **Docker** et **Docker Compose** (version 2). Pour la production, un hébergement situé **dans l'Union européenne**.
- Un **serveur d'envoi d'e-mails (SMTP)** : la connexion utilise un code reçu par e-mail (voir « Connexion »). Sans SMTP, personne ne peut se connecter en production.
- Une **clé d'API Anthropic** (console.anthropic.com) pour l'analyse par IA. L'organisation Anthropic doit être configurée en « rétention zéro » (démarche à faire par l'administratrice).
- Pour la production : un nom de domaine et un **reverse proxy HTTPS** (voir « HTTPS »).

## Premier démarrage

```bash
cp .env.example .env
```

Éditez `.env` (chaque variable y est expliquée) et renseignez au minimum :

| Variable | Valeur |
| --- | --- |
| `POSTGRES_PASSWORD` | un mot de passe au hasard généré avec `openssl rand -hex 32` (**pas** `-base64` : ses caractères `/`, `+`, `=` cassent l'adresse de connexion à la base) |
| `APP_SECRET` | généré avec `openssl rand -base64 48` (32 caractères minimum) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | les paramètres de votre serveur d'e-mails |
| `ANTHROPIC_API_KEY` | votre clé d'API (ou `IA_FAUSSE=1` pour une démonstration, voir plus bas) |

Puis :

```bash
docker compose up -d --build          # construit l'image et démarre base, application, travailleur, sauvegarde
docker compose exec app npm run seed  # charge la bibliothèque de prix et les catégories de vétusté (une fois ; sans danger si répété)
docker compose exec app npm run creer-compte -- --nom "Agence Exemple" --email contact@agence-exemple.fr
```

La dernière commande affiche un **mot de passe généré, une seule fois** : transmettez-le en main propre à l'utilisatrice. L'application répond ensuite sur `http://localhost:3000` (depuis la machine elle-même seulement, voir « HTTPS et reverse proxy »).

Les migrations de la base sont appliquées automatiquement à chaque démarrage de l'application.

**Contrôle au démarrage** : en production, l'application et le travailleur refusent de démarrer si `APP_SECRET` (32 caractères minimum), `DATABASE_URL`, `SMTP_HOST`, `SMTP_FROM` ou `ANTHROPIC_API_KEY` (sauf `IA_FAUSSE=1`) manquent ; le message, en français, liste ce qu'il faut corriger (`docker compose logs app`). Une variable laissée vide dans `.env` compte comme absente.

Services : `db` (PostgreSQL 16, non exposé à l'extérieur), `app` (le site, port 3000), `worker` (l'analyse en arrière-plan : sans lui, les dossiers restent « en attente »), `sauvegarde` (voir plus bas).

## Connexion

La connexion se fait en deux temps : **adresse e-mail + mot de passe**, puis **code à 6 chiffres envoyé par e-mail** (valable 10 minutes, 5 essais). Le serveur SMTP doit donc être correctement configuré ; en cas de problème, regardez les journaux : `docker compose logs app`.

Le compte se crée uniquement avec la commande `creer-compte` ci-dessus. L'identité de l'agence (nom commercial, logo, coordonnées figurant sur le PDF) se règle ensuite depuis « Paramètres de l'agence ».

## Sauvegarde et restauration

Le service `sauvegarde` écrit **chaque jour**, dans le dossier `./sauvegardes` de la machine :

- `base_AAAA-MM-JJ_HHMM.dump` : la base de données (format `pg_dump`) ;
- `fichiers_AAAA-MM-JJ_HHMM.tar.gz` : les documents et photos déposés.

Les sauvegardes de plus de 14 jours sont supprimées. **Copiez régulièrement `./sauvegardes` hors de la machine** (autre serveur, stockage chiffré dans l'UE) : une sauvegarde sur le même disque ne protège pas d'une panne du disque. Pour vérifier qu'elle tourne : `docker compose logs sauvegarde`.

**Restauration** (sur une installation neuve ou après incident) :

```bash
docker compose up -d db
docker compose stop app worker sauvegarde     # indispensable : plus personne ne doit utiliser la base pendant la restauration
# 1. la base (remplace le contenu actuel)
docker compose exec -T db pg_restore -U edl -d edl --clean --if-exists --no-owner < sauvegardes/base_AAAA-MM-JJ_HHMM.dump
# 2. les fichiers
docker compose run --rm --no-deps -v "$PWD/sauvegardes:/sauvegardes:ro" --entrypoint sh app -c "tar -xzf /sauvegardes/fichiers_AAAA-MM-JJ_HHMM.tar.gz -C /donnees"
# 3. tout redémarrer
docker compose up -d
```

Faites un essai de restauration sur une machine de test avant d'en avoir besoin.

## Mise à jour

```bash
git pull
docker compose up -d --build
```

Les migrations s'appliquent au redémarrage de `app`. Faites une sauvegarde avant : `docker compose restart sauvegarde` en déclenche une immédiatement (vérifiez-la avec `docker compose logs sauvegarde`).

## HTTPS et reverse proxy

L'application écoute en HTTP ; **en production, placez-la derrière un reverse proxy qui gère HTTPS** (Caddy, Nginx, Traefik…) **installé sur la machine hôte** et qui transmet vers `http://127.0.0.1:3000`. Le docker-compose ne publie le port que sur `127.0.0.1` : l'application n'est pas joignable directement depuis Internet. **Ne changez pas cela en `3000:3000`** : Docker contourne le pare-feu de la machine (ufw, firewalld), le port serait alors ouvert en clair à tous, ce qui permettrait d'éviter le proxy et de falsifier `X-Forwarded-For`. Le port se change avec `PORT` dans `.env`. Les cookies de session sont marqués « Secure » : sans HTTPS, la connexion ne fonctionnera pas.

Trois réglages importants :

1. **`TRUSTED_PROXY_HOPS`** : nombre de proxys de confiance devant l'application (1 s'il n'y en a qu'un). L'application s'en sert pour retrouver l'adresse IP réelle de l'internaute (limitation des tentatives de connexion).
2. **Le proxy doit écraser les en-têtes `X-Forwarded-For` et `X-Real-IP`** (et non les compléter avec ce que le client a envoyé). Exemple Nginx : `proxy_set_header X-Forwarded-For $remote_addr;` et `proxy_set_header X-Real-IP $remote_addr;`. Sans cela, un attaquant peut contourner la limitation des tentatives.

3. **Taille des envois et durée des réponses.** Un état des lieux fait souvent plus d'1 Mo, et la création d'un dossier peut envoyer jusqu'à 200 Mo ; la génération d'un PDF peut durer plusieurs dizaines de secondes. Avec Nginx, dont la limite par défaut est de 1 Mo (les envois plus gros reçoivent une erreur 413 et la création échoue), ajoutez dans le bloc `location` :

   ```nginx
   client_max_body_size 210m;    # 200 Mo de dépôt par dossier + marge ; sans cela : erreur 413 dès 1 Mo
   proxy_request_buffering off;  # transmet l'envoi à l'application au fil de l'eau au lieu de le stocker d'abord sur le disque du proxy
   proxy_read_timeout 120s;      # laisse le temps de générer un PDF (60 s par défaut, trop juste en cas de forte charge)
   ```

   Caddy et Traefik n'imposent pas de limite de taille par défaut : rien à ajouter.

L'application envoie elle-même les en-têtes de sécurité (CSP stricte avec nonce, HSTS, `X-Frame-Options: DENY`, `Referrer-Policy: same-origin`, etc.) : le proxy n'a pas à les ajouter.

## Intelligence artificielle

- `ANTHROPIC_API_KEY` : clé d'API.
- `IA_MODELE` : modèle utilisé ; par défaut `claude-opus-5-5`.
- `IA_EFFORT` : `low`, `medium` (défaut) ou `high`.
- `IA_FAUSSE=1` : **mode démonstration**. L'IA est remplacée par des réponses fictives toujours identiques ; aucun appel à l'API, aucun coût. Les dossiers créés contiennent alors des lignes d'exemple, sans rapport avec les documents déposés. À ne jamais utiliser avec de vrais dossiers.

## Tests (pour les développeurs)

Prérequis : Node 22, PostgreSQL local (`DATABASE_URL_TEST` dans `.env`), poppler-utils, un Chromium.

```bash
npm install
npm test           # tests unitaires et d'intégration (vitest)
npm run test:e2e   # parcours complet dans un navigateur (Playwright) : construit l'application, démarre un serveur d'e-mails local de capture et l'IA simulée
```

Le test e2e `parcours-complet.spec.ts` rejoue toute la chaîne : connexion avec le code reçu par e-mail, création d'un dossier avec deux états des lieux, analyse, modification d'un prix, validation, téléchargement du PDF.

## État de la phase de test et limites connues

- **La configuration Docker (Dockerfile, docker-compose.yml) n'a pas pu être exécutée dans l'environnement de développement** (pas de démon Docker). Elle a été vérifiée de façon statique (`docker compose config`), et l'installation « production seulement » a été rejouée à la main (migrations, seed, `creer-compte`, travailleur, `next start`). La construction de l'image, l'installation de Chromium dans l'image et les sauvegardes planifiées sont **à valider au premier déploiement** ; signalez toute erreur.
- **L'analyse par la vraie IA n'a pas encore été essayée** : cela demande la clé d'API de l'administratrice et deux vrais états des lieux anonymisés (entrée et sortie). Tous les tests automatiques utilisent l'IA simulée (`IA_FAUSSE=1`). La qualité de lecture sur de vrais documents (écritures, scans, mises en page variées) reste à évaluer.
- Pas d'inscription publique ni de paiement ; un seul compte par agence, pas d'espace administrateur : tout passe par la ligne de commande.
- Pas de courrier de restitution automatique ni d'envoi d'e-mail au locataire (étapes suivantes).
- Hébergeur de production en UE à choisir ; le stockage peut passer d'un disque local à un stockage compatible S3 (`STOCKAGE=s3`).
- Les styles en ligne sont autorisés par la politique de sécurité (nécessaire à l'interface et à la mise en page d'impression) ; les scripts, eux, exigent un nonce.

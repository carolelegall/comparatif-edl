#!/usr/bin/env bash
# Mise à jour de Comparatif EDL sur le serveur : récupère la dernière version, sauvegarde, reconstruit et redémarre.
# À lancer en root depuis le dossier du projet :   sudo bash deploy/mettre-a-jour.sh
set -euo pipefail

DOSSIER="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$DOSSIER"
[ "$(id -u)" -eq 0 ] || { echo "Lancez ce script avec sudo." >&2; exit 1; }

echo "==> Sauvegarde de la base avant mise à jour"
mkdir -p sauvegardes
docker compose exec -T db pg_dump -U edl --format=custom edl > "sauvegardes/avant-maj_$(date +%Y-%m-%d_%H%M).dump"

echo "==> Récupération de la dernière version"
git pull --ff-only

echo "==> Reconstruction et redémarrage (les migrations s'appliquent au démarrage)"
docker compose build
docker compose up -d

echo "==> Mise à jour de la bibliothèque (les prix déjà validés ne sont jamais écrasés)"
for i in $(seq 1 60); do
  curl -fsS -o /dev/null http://127.0.0.1:3000/connexion && break
  sleep 5
done
docker compose exec -T app node_modules/.bin/tsx prisma/seed.ts

echo "==> Nettoyage des anciennes images"
docker image prune -f >/dev/null

docker compose ps
echo "Mise à jour terminée."

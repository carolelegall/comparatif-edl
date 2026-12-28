#!/usr/bin/env bash
# Installation de Comparatif EDL sur un serveur neuf Ubuntu 24.04 (VPS, par exemple OVHcloud).
#
# À lancer en root, depuis le dossier du projet cloné :   sudo bash deploy/installer.sh
#
# Le script :
#   1. pose les questions nécessaires (nom de domaine, e-mails, serveur d'envoi d'e-mails, clé Anthropic) ;
#   2. sécurise le serveur (mises à jour automatiques, pare-feu, protection contre les essais de mot de passe, mémoire de secours) ;
#   3. installe Docker et Caddy (HTTPS automatique avec Let's Encrypt) ;
#   4. écrit le fichier .env (secrets générés, droits 600) ;
#   5. construit et démarre l'application, charge la bibliothèque de prix et crée le compte administrateur.
#
# Il peut être relancé sans danger : un .env existant est conservé (les questions ne sont plus posées).
set -euo pipefail

DOSSIER="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$DOSSIER"

etape() { printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }
erreur() { printf '\n\033[1;31mErreur : %s\033[0m\n' "$*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || erreur "lancez ce script avec sudo : sudo bash deploy/installer.sh"
grep -q 'VERSION_ID="24.04"' /etc/os-release || echo "Attention : ce script est prévu pour Ubuntu 24.04."
[ -f docker-compose.yml ] || erreur "lancez ce script depuis le dossier du projet (docker-compose.yml introuvable)."

demander() { # demander VARIABLE "Question" [défaut]
  local reponse
  read -r -p "$2${3:+ [$3]} : " reponse
  printf -v "$1" '%s' "${reponse:-${3:-}}"
}
demander_secret() { # demander_secret VARIABLE "Question" (rien ne s'affiche à l'écran pendant la saisie)
  local reponse
  read -r -s -p "$2 : " reponse; echo
  printf -v "$1" '%s' "$reponse"
}

# ---------------------------------------------------------------------------------------------------------------
etape "Questions"
if [ -f .env ]; then
  echo "Un fichier .env existe déjà : il est conservé (supprimez-le pour reposer les questions)."
  DOMAINE="$(grep -E '^DOMAINE=' .env | cut -d= -f2- || true)"
  EMAIL_ADMIN="$(grep -E '^EMAIL_ADMIN=' .env | cut -d= -f2- || true)"
else
  demander DOMAINE "Nom de domaine du site (sans https://)" "comparatif-edl.fr"
  demander EMAIL_ADMIN "Votre adresse e-mail (compte administrateur et alertes du certificat HTTPS)"
  [ -n "$EMAIL_ADMIN" ] || erreur "l'adresse e-mail est obligatoire."
  demander NOM_AGENCE "Nom affiché pour votre compte" "Administration"
  echo
  echo "Serveur d'envoi d'e-mails (SMTP) : il envoie le code de connexion à 6 chiffres."
  demander SMTP_HOST "  Serveur SMTP (exemple : ssl0.ovh.net ou smtp-relay.brevo.com)"
  demander SMTP_PORT "  Port SMTP" "587"
  demander SMTP_USER "  Identifiant SMTP (souvent l'adresse e-mail)"
  demander_secret SMTP_PASS "  Mot de passe SMTP"
  demander SMTP_FROM_ADRESSE "  Adresse d'expédition" "no-reply@${DOMAINE}"
  echo
  demander_secret ANTHROPIC_API_KEY "Clé d'API Anthropic (commence par sk-ant-)"
  [ -n "$ANTHROPIC_API_KEY" ] || erreur "la clé Anthropic est obligatoire."
fi

# ---------------------------------------------------------------------------------------------------------------
etape "Mises à jour du système et logiciels nécessaires"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get upgrade -y -q
apt-get install -y -q docker.io docker-compose-v2 caddy ufw fail2ban unattended-upgrades openssl git

etape "Mises à jour de sécurité automatiques"
cat > /etc/apt/apt.conf.d/20auto-upgrades <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
APT::Periodic::AutocleanInterval "7";
EOF
systemctl enable --now unattended-upgrades

etape "Mémoire de secours (swap de 4 Go)"
if ! swapon --show | grep -q .; then
  fallocate -l 4G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile >/dev/null
  swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
  echo "Swap activé."
else
  echo "Un swap existe déjà."
fi

etape "Pare-feu : seuls SSH, HTTP et HTTPS sont ouverts"
ufw allow OpenSSH >/dev/null
ufw allow 80/tcp >/dev/null
ufw allow 443/tcp >/dev/null
ufw --force enable >/dev/null
ufw status | sed -n '1,12p'
systemctl enable --now fail2ban

etape "Docker"
systemctl enable --now docker

# ---------------------------------------------------------------------------------------------------------------
if [ ! -f .env ]; then
  etape "Fichier de configuration .env (secrets générés automatiquement)"
  umask 077
  cat > .env <<EOF
# Généré par deploy/installer.sh le $(date '+%d/%m/%Y'). Ne jamais publier ce fichier.
DOMAINE=${DOMAINE}
EMAIL_ADMIN=${EMAIL_ADMIN}
POSTGRES_PASSWORD=$(openssl rand -hex 32)
APP_SECRET=$(openssl rand -base64 48 | tr -d '\n')
TRUSTED_PROXY_HOPS=1
SMTP_HOST=${SMTP_HOST}
SMTP_PORT=${SMTP_PORT}
SMTP_USER=${SMTP_USER}
SMTP_PASS='${SMTP_PASS}'
SMTP_FROM="Comparatif EDL <${SMTP_FROM_ADRESSE}>"
ANTHROPIC_API_KEY='${ANTHROPIC_API_KEY}'
IA_MODELE=claude-opus-5-5
IA_EFFORT=medium
STOCKAGE=local
EOF
  chmod 600 .env
  umask 022
  echo "Fichier .env écrit (lisible par root seulement)."
fi
mkdir -p sauvegardes

# ---------------------------------------------------------------------------------------------------------------
etape "HTTPS : Caddy pour ${DOMAINE}"
cat > /etc/caddy/Caddyfile <<EOF
{
	email ${EMAIL_ADMIN}
}

${DOMAINE} {
	encode gzip
	# Un dossier peut envoyer jusqu'à 200 Mo de documents.
	request_body {
		max_size 210MB
	}
	# Caddy remplace X-Forwarded-For par l'adresse réelle du visiteur (aucun proxy de confiance déclaré) :
	# l'application peut s'y fier pour limiter les tentatives de connexion (TRUSTED_PROXY_HOPS=1).
	reverse_proxy 127.0.0.1:3000 {
		header_up X-Real-IP {remote_host}
	}
}

# L'adresse avec « www » a aussi son certificat, et renvoie vers l'adresse principale.
www.${DOMAINE} {
	redir https://${DOMAINE}{uri} permanent
}
EOF
systemctl enable caddy
systemctl restart caddy
echo "Le certificat HTTPS est demandé automatiquement dès que ${DOMAINE} pointe vers ce serveur."

# ---------------------------------------------------------------------------------------------------------------
etape "Construction de l'application (10 à 20 minutes la première fois)"
docker compose build

etape "Démarrage (base de données, application, travailleur d'analyse, sauvegardes)"
docker compose up -d

echo "Attente du démarrage de l'application…"
for i in $(seq 1 60); do
  if curl -fsS -o /dev/null http://127.0.0.1:3000/connexion; then echo "Application démarrée."; break; fi
  [ "$i" -eq 60 ] && { docker compose logs --tail=60 app; erreur "l'application ne démarre pas (voir les lignes ci-dessus)."; }
  sleep 5
done

etape "Bibliothèque de prix et catégories de vétusté"
docker compose exec -T app node_modules/.bin/tsx prisma/seed.ts

if [ -n "${NOM_AGENCE:-}" ]; then
  etape "Compte administrateur"
  echo "Notez le mot de passe affiché ci-dessous : il n'est montré qu'une seule fois."
  docker compose exec -T app node_modules/.bin/tsx scripts/creer-compte.ts --nom "$NOM_AGENCE" --email "$EMAIL_ADMIN"
fi

etape "Terminé"
cat <<EOF
Adresse du site : https://${DOMAINE}
  (le cadenas HTTPS apparaît quelques minutes après que le nom de domaine pointe vers ce serveur)

Commandes utiles (depuis ${DOSSIER}) :
  État des services   : docker compose ps
  Journaux du site    : docker compose logs --tail=100 app
  Journaux d'analyse  : docker compose logs --tail=100 worker
  Mettre à jour       : sudo bash deploy/mettre-a-jour.sh
  Créer un compte     : docker compose exec app node_modules/.bin/tsx scripts/creer-compte.ts --nom "Agence" --email adresse@exemple.fr
EOF

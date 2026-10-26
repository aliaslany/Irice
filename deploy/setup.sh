#!/usr/bin/env bash
#
# One-shot bootstrap for a fresh Ubuntu 24.04 VPS: installs Postgres, Node,
# pnpm and Caddy; clones and builds Irice; generates real secrets (never
# baked into this script or typed by hand); and starts everything as a
# systemd service behind automatic HTTPS.
#
# Run as root, once, on a brand-new box:
#   DOMAIN=azdast.ir REPO_URL=https://github.com/aliaslany/Irice.git \
#     bash deploy/setup.sh
#
# DOMAIN is optional — omit it to serve plain HTTP on the server's IP while
# you're still testing (see deploy/README.md for why that's fine short-term
# and not fine for a real launch).
#
# Safe to re-run: it skips steps that already succeeded and always
# re-pulls/rebuilds/restarts the app, so it doubles as the update script —
# see deploy/deploy.sh, which is this same re-run logic on its own. Existing
# environment-file values are preserved, including gateway/SMS credentials.
set -euo pipefail
SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/environment.sh"

REPO_URL="${REPO_URL:-https://github.com/aliaslany/Irice.git}"
BRANCH="${BRANCH:-main}"
DOMAIN="${DOMAIN:-}"
ADMIN_EMAIL="${ADMIN_EMAIL:-admin@${DOMAIN:-azdast.ir}}"
APP_DIR=/opt/irice/app
ENV_FILE=/etc/irice/irice.env
CREDS_FILE=/root/IRICE_CREDENTIALS.txt

if [ "$(id -u)" -ne 0 ]; then
  echo "Run this as root." >&2
  exit 1
fi

echo "==> Installing packages (Postgres, Node, Caddy, git)"
apt-get update -qq
apt-get install -y -qq curl git gnupg ca-certificates lsb-release

# PostgreSQL 16 from the distro repo is fine for this app's scale.
apt-get install -y -qq postgresql postgresql-contrib
systemctl enable --now postgresql

# Node 22 via NodeSource — the version this app is built against.
if ! command -v node >/dev/null || [ "$(node -v | grep -oE '^v[0-9]+' | tr -d v)" -lt 22 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash - >/dev/null
  apt-get install -y -qq nodejs
fi
# Pinned global install, not corepack: package.json has no packageManager
# field, so corepack would fetch "latest" at first use (and can stop at an
# interactive download prompt), per user, into a cache the hardened systemd
# unit can't write to. pnpm 10 matches CI.
command -v pnpm >/dev/null || npm install -g pnpm@10 >/dev/null

# Caddy — automatic HTTPS with zero certbot/nginx config.
if ! command -v caddy >/dev/null; then
  # The key must be dearmored into apt's binary keyring format — writing the
  # raw ASCII-armored download straight to the keyring path (a mistake this
  # script had at first) makes every subsequent `apt-get update` fail on a
  # GPG signature error.
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' \
    | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' \
    -o /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -qq
  apt-get install -y -qq caddy
fi

echo "==> Creating the irice system user and directories"
id -u irice >/dev/null 2>&1 || useradd --system --create-home --home-dir /opt/irice irice
mkdir -p "$APP_DIR" /etc/irice
chown -R irice:irice /opt/irice

echo "==> Cloning/updating the app (branch: $BRANCH)"
# Pause scheduled source imports while dependencies and migrations change.
pause_irice_expiry
trap 'deployment_status=$?; restore_irice_expiry_on_failure "$deployment_status"; exit "$deployment_status"' EXIT
if [ -d "$APP_DIR/.git" ]; then
  sudo -u irice git -C "$APP_DIR" fetch origin "$BRANCH"
  sudo -u irice git -C "$APP_DIR" checkout "$BRANCH"
  sudo -u irice git -C "$APP_DIR" reset --hard "origin/$BRANCH"
else
  sudo -u irice git clone --branch "$BRANCH" "$REPO_URL" "$APP_DIR"
fi

echo "==> Preparing initial configuration or preserving the existing environment"
DB_NAME=irice_prod
DB_USER=irice
INITIAL_CONFIG_CREATED=false
if [ -e "$ENV_FILE" ] || [ -L "$ENV_FILE" ]; then
  if [ ! -f "$ENV_FILE" ] || [ ! -s "$ENV_FILE" ]; then
    echo "$ENV_FILE exists but is not a readable, nonempty configuration file." >&2
    exit 1
  fi
  # Never reconstruct this file: doing so dropped gateway/SMS credentials on
  # rerun, and parsing quoted values with grep could silently change them.
  # The configured database may also be remote. Leave its role/password
  # untouched and let db:migrate validate the existing connection.
  echo "==> Preserving $ENV_FILE and its configured database unchanged"
else
  DB_PASSWORD="$(openssl rand -hex 24)"
  SESSION_SECRET="$(openssl rand -hex 32)"
  ADMIN_TOKEN="$(openssl rand -hex 24)"
  SITE_URL="${DOMAIN:+https://$DOMAIN}"
  SITE_URL="${SITE_URL:-http://$(curl -s -4 ifconfig.me || echo localhost)}"

  if ! sudo -u postgres psql -tAc "SELECT 1 FROM pg_roles WHERE rolname='$DB_USER'" | grep -q 1; then
    sudo -u postgres psql -c "CREATE ROLE $DB_USER LOGIN;"
  fi
  # Pass the generated password through stdin, never a process argument.
  sudo -u postgres psql >/dev/null <<EOF
ALTER ROLE $DB_USER PASSWORD '$DB_PASSWORD';
EOF
  if ! sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname='$DB_NAME'" | grep -q 1; then
    sudo -u postgres psql -c "CREATE DATABASE $DB_NAME OWNER $DB_USER;"
  fi
  write_initial_irice_env "$ENV_FILE" "postgres://irice:${DB_PASSWORD}@127.0.0.1:5432/${DB_NAME}" "$SESSION_SECRET" "$ADMIN_TOKEN" "$SITE_URL"
  INITIAL_CONFIG_CREATED=true
fi
chown root:irice "$ENV_FILE"
chmod 640 "$ENV_FILE"

echo "==> Installing dependencies and building"
cd "$APP_DIR"
sudo -u irice pnpm install --frozen-lockfile
# Use the same environment-file parser as the app service: preserve quoted
# values with spaces and keep credentials out of command-line arguments.
systemd-run --wait --collect --pipe --property=User=irice \
  --property=EnvironmentFile="$ENV_FILE" --working-directory="$APP_DIR" \
  /usr/bin/pnpm db:migrate
systemd-run --wait --collect --pipe --property=User=irice \
  --property=EnvironmentFile="$ENV_FILE" --working-directory="$APP_DIR" \
  /usr/bin/pnpm build

echo "==> Installing the systemd service"
cp "$APP_DIR/deploy/irice.service" /etc/systemd/system/irice.service
install -o root -g root -m 644 "$APP_DIR/deploy/irice-expiry.service" /etc/systemd/system/irice-expiry.service
install -o root -g root -m 644 "$APP_DIR/deploy/irice-expiry.timer" /etc/systemd/system/irice-expiry.timer
systemctl daemon-reload
systemctl enable --now irice
systemctl restart irice
systemctl enable --now irice-expiry.timer

echo "==> Configuring Caddy"
if [ -n "$DOMAIN" ]; then
  sed -e "s/__DOMAIN__/${DOMAIN}/g" -e "s/__ADMIN_EMAIL__/${ADMIN_EMAIL}/g" \
    "$APP_DIR/deploy/Caddyfile.template" > /etc/caddy/Caddyfile
else
  # No domain yet — plain HTTP on the box's IP, so you can smoke-test before
  # DNS is pointed anywhere. Switch to the real Caddyfile.template once you
  # have a domain (see deploy/README.md).
  cat > /etc/caddy/Caddyfile <<EOF
:80 {
	reverse_proxy 127.0.0.1:3000
	encode gzip
}
EOF
fi
systemctl reload caddy 2>/dev/null || systemctl restart caddy

if [ "$INITIAL_CONFIG_CREATED" = true ]; then
  cat > "$CREDS_FILE" <<EOF
Irice admin token (for https://${DOMAIN:-<server-ip>}/admin/login):
  ${ADMIN_TOKEN}

Database password (irice role, irice_prod database):
  ${DB_PASSWORD}

Full generated config: ${ENV_FILE}
This file (${CREDS_FILE}) is for your reference only — delete it once
you've saved these somewhere safer (a password manager).
EOF
  chmod 600 "$CREDS_FILE"
fi

echo ""
if [ "$INITIAL_CONFIG_CREATED" = true ]; then
  echo "==> Done. Initial credentials written to $CREDS_FILE"
  echo "==> Site: ${SITE_URL}"
else
  echo "==> Done. Existing credentials and SITE_URL preserved in $ENV_FILE"
fi
echo "==> Run 'pnpm db:seed' from $APP_DIR (as the irice user, with the env file loaded) if you want sample catalog data."

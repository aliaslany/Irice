#!/usr/bin/env bash
# Run from the unpacked delivery folder: bash install-admin-console.sh
# Existing deployment only. No git reset, bootstrap, seeds, or Caddy rewrites.
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/irice/app}"
ENV_FILE="${ENV_FILE:-/etc/irice/irice.env}"
DELIVERY_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
PATCH_FILE="$DELIVERY_DIR/admin-console.patch"
RUNNER="$DELIVERY_DIR/run-with-env.py"
SNAPSHOT="$DELIVERY_DIR/source-snapshot.py"

test "$(id -u)" -eq 0 || { echo 'Run this installer as root.' >&2; exit 1; }
test -f "$APP_DIR/package.json" && test -f "$ENV_FILE" && test -f "$PATCH_FILE" && test -f "$RUNNER" && test -f "$SNAPSHOT" || {
  echo 'Existing Irice app, environment file, or delivery patch missing.' >&2; exit 1;
}
for binary in git tar python3 runuser pnpm pg_dump curl systemctl cmp; do
  command -v "$binary" >/dev/null || { echo "Required command missing: $binary" >&2; exit 1; }
done
git -C "$APP_DIR" apply --check "$PATCH_FILE" || {
  echo 'Patch conflicts with local source. No source changes were made; resolve the conflict first.' >&2; exit 1;
}
if test "${1:-}" = '--check'; then
  echo 'Patch and prerequisites checked. No deployment changes made.'
  exit 0
fi

STAMP="$(date -u +%Y%m%dT%H%M%SZ)-$$"
BACKUP_DIR="/var/backups/irice/admin-console-$STAMP"
STAGE_DIR="/opt/irice/admin-build-$STAMP"
install -d -m 0700 "$BACKUP_DIR"
install -d -m 0750 -o irice -g irice "$STAGE_DIR"

echo 'Backing up the existing database, source, environment and uploads.'
python3 "$RUNNER" "$ENV_FILE" --database-dump "$BACKUP_DIR/database.dump"
cp -a "$ENV_FILE" "$BACKUP_DIR/irice.env"
tar -C "$APP_DIR" --exclude='./node_modules' --exclude='./.next' --exclude='./.git' \
  -czf "$BACKUP_DIR/source-and-uploads.tar.gz" .
git -C "$APP_DIR" status --porcelain > "$BACKUP_DIR/source-status.txt"
python3 "$SNAPSHOT" "$APP_DIR" "$ENV_FILE" > "$BACKUP_DIR/source-before-build.sha256"

echo 'Building a separate copy before changing the running application.'
tar -C "$APP_DIR" --exclude='./node_modules' --exclude='./.next' --exclude='./.git' --exclude='./var' -cf - . \
  | tar -C "$STAGE_DIR" -xf -
git -C "$STAGE_DIR" apply "$PATCH_FILE"
chown -R irice:irice "$STAGE_DIR"
cd "$STAGE_DIR"
runuser -u irice -- pnpm install --frozen-lockfile
runuser -u irice -- python3 "$STAGE_DIR/deploy/run-with-env.py" "$ENV_FILE" pnpm typecheck
runuser -u irice -- python3 "$STAGE_DIR/deploy/run-with-env.py" "$ENV_FILE" pnpm build

python3 "$SNAPSHOT" "$APP_DIR" "$ENV_FILE" > "$BACKUP_DIR/source-after-build.sha256"
cmp --silent "$BACKUP_DIR/source-before-build.sha256" "$BACKUP_DIR/source-after-build.sha256" || {
  echo 'Source or configuration changed during the build. Application was not replaced; rerun after reviewing the changes.' >&2; exit 1;
}

echo 'Applying additive admin tables; existing catalog and transaction data remain intact.'
runuser -u irice -- python3 "$STAGE_DIR/deploy/run-with-env.py" "$ENV_FILE" pnpm db:migrate

APPLIED=0
STOPPED=0
restore_on_failure() {
  local result=$?
  if test "$result" -ne 0 && test "$STOPPED" -eq 1; then
    echo "Deployment failed. Restoring previous application; backup: $BACKUP_DIR" >&2
    if test "$APPLIED" -eq 1; then git -C "$APP_DIR" apply -R "$PATCH_FILE" || true; fi
    for directory in node_modules .next; do
      if test -d "$BACKUP_DIR/$directory"; then
        if test -e "$APP_DIR/$directory"; then mv "$APP_DIR/$directory" "$STAGE_DIR/failed-$directory"; fi
        mv "$BACKUP_DIR/$directory" "$APP_DIR/$directory"
      fi
    done
    systemctl start irice || true
  fi
  exit "$result"
}
trap restore_on_failure EXIT

# Re-check after the build so concurrent local edits cannot be overwritten.
git -C "$APP_DIR" apply --check "$PATCH_FILE"
systemctl stop irice
STOPPED=1
git -C "$APP_DIR" apply "$PATCH_FILE"
APPLIED=1
chown -R irice:irice "$APP_DIR/src" "$APP_DIR/deploy" "$APP_DIR/drizzle"
for directory in node_modules .next; do
  if test -d "$APP_DIR/$directory"; then mv "$APP_DIR/$directory" "$BACKUP_DIR/$directory"; fi
  mv "$STAGE_DIR/$directory" "$APP_DIR/$directory"
done
systemctl start irice
for attempt in {1..30}; do
  if curl --silent --fail --max-time 3 http://127.0.0.1:3000/admin/console -o /dev/null; then break; fi
  sleep 1
done
curl --silent --fail --max-time 10 http://127.0.0.1:3000/admin/console -o /dev/null
python3 "$RUNNER" "$ENV_FILE" python3 "$APP_DIR/deploy/admin-smoke.py"
systemctl is-active --quiet irice
STOPPED=0
echo "Admin console installed. Backup: $BACKUP_DIR"
echo 'Open https://azdast.ir/admin/console and use your existing admin token to create individual accounts.'

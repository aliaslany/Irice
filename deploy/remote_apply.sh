#!/usr/bin/env bash
# Server-side patch application script invoked by deploy/deploy_patch.sh over a single SSH session.
# Launches pnpm build + systemctl restart under systemd-run so an SSH idle drop never aborts the build.
set -euo pipefail

chown -R irice:irice /opt/irice/app/src /opt/irice/app/drizzle /opt/irice/app/deploy /opt/irice/app/package.json /opt/irice/app/pnpm-lock.yaml /opt/irice/app/next.config.ts /opt/irice/app/next.config.ts
chmod +x /opt/irice/app/deploy/setup-mail.sh /opt/irice/app/deploy/deploy_patch.sh /opt/irice/app/deploy/remote_apply.sh

echo "--> Applying DB migrations (0021, 0022 & 0023) and setting table ownership to irice..."
su - postgres -c "psql -d irice_prod -v ON_ERROR_STOP=1" < /opt/irice/app/drizzle/0021_telegram_api_url.sql
su - postgres -c "psql -d irice_prod -v ON_ERROR_STOP=1" < /opt/irice/app/drizzle/0022_admin_corporate_mail.sql
su - postgres -c "psql -d irice_prod -v ON_ERROR_STOP=1" < /opt/irice/app/drizzle/0023_wholesale_inquiries.sql
su - postgres -c "psql -d irice_prod -v ON_ERROR_STOP=1 -c 'ALTER TABLE IF EXISTS admin_mailboxes OWNER TO irice; ALTER TABLE IF EXISTS mail_messages OWNER TO irice; ALTER TABLE IF EXISTS wholesale_inquiries OWNER TO irice;'"

echo "--> Ensuring packages are installed..."
sudo -u irice bash -c '
  set -euo pipefail
  set -a
  source /etc/irice/irice.env
  set +a
  cd /opt/irice/app
  pnpm install --frozen-lockfile
'

cat >/opt/irice/do_build_and_restart.sh <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
exec > /opt/irice/build_latest.log 2>&1
echo "=== Build started at $(date -Is) ==="
sudo -u irice bash -c '
  set -euo pipefail
  set -a
  source /etc/irice/irice.env
  set +a
  export NODE_OPTIONS="--max-old-space-size=2048"
  cd /opt/irice/app
  pnpm build
'
echo "=== Restarting irice.service at $(date -Is) ==="
systemctl restart irice.service
sleep 3
systemctl status irice.service --no-pager | head -n 15
curl -s -o /dev/null -w "Home HTTP: %{http_code}\n" http://127.0.0.1:3000/
curl -s -o /dev/null -w "Category Domsiah HTTP: %{http_code}\n" http://127.0.0.1:3000/category/domsiah
curl -s -o /dev/null -w "Cart HTTP: %{http_code}\n" http://127.0.0.1:3000/cart
curl -s -o /dev/null -w "Sitemap HTTP: %{http_code}\n" http://127.0.0.1:3000/sitemap.xml
curl -s -o /dev/null -w "Admin Mail HTTP: %{http_code}\n" http://127.0.0.1:3000/admin/mail
echo "=== ALL_DEPLOY_FINISHED at $(date -Is) ==="
EOF
chmod +x /opt/irice/do_build_and_restart.sh

systemctl reset-failed irice-build.service 2>/dev/null || true
systemd-run --unit=irice-build /opt/irice/do_build_and_restart.sh
echo "--> BUILD_AND_RESTART_LAUNCHED_UNDER_SYSTEMD (log: /opt/irice/build_latest.log)"

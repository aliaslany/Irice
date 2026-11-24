#!/usr/bin/env bash
# Server-side patch application script invoked by deploy/deploy_patch.sh over a single SSH session.
set -euo pipefail

chown -R irice:irice /opt/irice/app/src /opt/irice/app/drizzle /opt/irice/app/deploy /opt/irice/app/package.json /opt/irice/app/pnpm-lock.yaml
chmod +x /opt/irice/app/deploy/setup-mail.sh /opt/irice/app/deploy/deploy_patch.sh /opt/irice/app/deploy/remote_apply.sh

echo "--> Applying DB migrations (0021 & 0022) and setting table ownership to irice..."
su - postgres -c "psql -d irice_prod -v ON_ERROR_STOP=1" < /opt/irice/app/drizzle/0021_telegram_api_url.sql
su - postgres -c "psql -d irice_prod -v ON_ERROR_STOP=1" < /opt/irice/app/drizzle/0022_admin_corporate_mail.sql
su - postgres -c "psql -d irice_prod -v ON_ERROR_STOP=1 -c 'ALTER TABLE IF EXISTS admin_mailboxes OWNER TO irice; ALTER TABLE IF EXISTS mail_messages OWNER TO irice;'"

echo "--> Installing dependencies & building Next.js..."
sudo -u irice bash -c '
  set -euo pipefail
  set -a
  source /etc/irice/irice.env
  set +a
  export NODE_OPTIONS="--max-old-space-size=2048"
  cd /opt/irice/app
  pnpm install --frozen-lockfile
  pnpm build
'

echo "--> Restarting irice.service..."
systemctl restart irice.service
sleep 3
systemctl status irice.service --no-pager | head -n 15
echo "--> Checking local health endpoints..."
curl -s -o /dev/null -w "Home HTTP: %{http_code}\n" http://127.0.0.1:3000/
curl -s -o /dev/null -w "Cart HTTP: %{http_code}\n" http://127.0.0.1:3000/cart
curl -s -o /dev/null -w "Admin Mail HTTP: %{http_code}\n" http://127.0.0.1:3000/admin/mail
echo "--> DEPLOYMENT COMPLETED SUCCESSFULLY!"

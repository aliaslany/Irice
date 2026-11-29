#!/usr/bin/env bash
# Single-SSH-connection deployment script for Irice updates:
# 1. Packages all updated files + remote_apply.sh as tar.gz
# 2. Streams directly over SSH stdin to extract & execute remote_apply.sh
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd -- "$SCRIPT_DIR/.." && pwd)"

echo "=== [1/2] Packaging & streaming updated files to VPS via single SSH session ==="
COPYFILE_DISABLE=1 tar -C "$REPO_DIR" -czf - \
  package.json \
  pnpm-lock.yaml \
  next.config.ts \
  drizzle/0021_telegram_api_url.sql \
  drizzle/0022_admin_corporate_mail.sql \
  drizzle/0023_wholesale_inquiries.sql \
  deploy/setup-mail.sh \
  deploy/deploy_patch.sh \
  deploy/remote_apply.sh \
  src/globals/config.ts \
  src/globals/errors.ts \
  src/db/schema/index.ts \
  src/db/schema/mail.ts \
  src/db/schema/settings.ts \
  src/db/schema/support.ts \
  src/modules/analytics \
  src/modules/mail \
  src/modules/wholesale \
  src/modules/seo/redirects.ts \
  src/modules/seo/structured-data.ts \
  src/modules/help/product-bridge.ts \
  src/modules/admin/access.ts \
  src/modules/admin/console-api.ts \
  src/modules/admin/console-data.ts \
  src/modules/admin/console-validation.ts \
  src/modules/catalog/queries.ts \
  src/modules/catalog/categories.ts \
  src/modules/catalog/torob-pack.ts \
  src/modules/notifications/telegram.ts \
  src/modules/notifications/telegram.test.ts \
  src/modules/settings/store-settings.ts \
  src/modules/shipping/queries.ts \
  src/components/AddToCartButton.tsx \
  src/components/AnalyticsTracker.tsx \
  src/components/FaqAccordion.tsx \
  src/components/HeaderClient.tsx \
  src/components/VarietyCardGrid.tsx \
  src/components/WholesaleSection.tsx \
  src/components/admin/AdminConsole.tsx \
  src/components/admin/ConsoleMenu.tsx \
  src/components/admin/TelegramAdminSettings.tsx \
  src/components/admin/resources.tsx \
  src/components/admin/write-payload.ts \
  src/app/layout.tsx \
  src/app/page.tsx \
  src/app/sitemap.ts \
  src/app/support/page.tsx \
  src/app/cart \
  src/app/category \
  "src/app/guides/[slug]/page.tsx" \
  "src/app/rice/[slug]/page.tsx" \
  src/app/checkout/OtpLogin.tsx \
  src/app/checkout/CheckoutForm.tsx \
  "src/app/orders/[id]/page.tsx" \
  src/app/admin/AdminNav.tsx \
  src/app/admin/mail \
  src/app/api/admin/mail \
  src/app/api/mail \
  src/app/api/torob/products \
  src/app/api/wholesale-inquiries | ssh -o BatchMode=yes -o ConnectTimeout=20 -o ServerAliveInterval=15 -o ServerAliveCountMax=6 myvps "tar -xzf - -C /opt/irice/app && bash /opt/irice/app/deploy/remote_apply.sh"

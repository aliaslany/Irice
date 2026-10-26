# Irice 2.2.0 deployment checklist

This is the checklist for the new source release, not a deployment receipt or
an archive pinned to a commit. Deploy only the reviewed release commit after
its migrations, tests and production build have passed. The historical
`1df8c99` archive deploys its older commit and does not include these changes.

## Changes that need an operator check

- Catalog packaging/SKUs, shipping zones/methods and editable editorial
  defaults are persisted. Migrations fill known missing defaults without
  replacing customized, disabled or deleted settings.
- Bank-transfer destinations are managed by administrators at
  `/admin/console#/bank_accounts`. Migration `0017` retains the old displayed
  recipient as **disabled** because its card and IBAN were invalid. Enter the
  actual seller details, validate them and deliberately activate the account.
  Until an active valid account exists, customers cannot choose card-to-card.
  Submitted receipts retain the destination snapshot used for that order.
- DigiPay requires all four merchant-issued settings: `DIGIPAY_CLIENT_ID`,
  `DIGIPAY_CLIENT_SECRET`, `DIGIPAY_USERNAME` and `DIGIPAY_PASSWORD`.
  Configure `DIGIPAY_SANDBOX` for the merchant environment. Optional
  `DIGIPAY_SELLER_ID`, `DIGIPAY_SUPPLIER_ID` and `DIGIPAY_CATEGORY_ID` enable
  basket details only when all three are supplied. Credential presence does
  not establish merchant approval or a working live gateway. Verify a real
  merchant-authorized transaction after deployment before offering it to
  customers. Keep credentials in `/etc/irice/irice.env`.
- Product and gallery uploads support validated images and videos. The
  default persistent location is `/opt/irice/app/var/media`; an absolute
  `MEDIA_STORAGE_DIR` override needs `irice` write permission and an
  appropriate systemd `ReadWritePaths` entry. Include it in backups.
- `irice-expiry.timer` releases expired unpaid holds every minute. Paid
  legacy orders with unresolved holds remain reserved for reconciliation.
- Public URL history, canonical links and sitemap changes accompany this
  release. Missing lab/origin PDFs still require the actual documents; a
  migration cannot create proof of certification.

## Before replacing source

Record the running commit and inspect `git status` on the server. The generic
updater uses `git reset --hard`: preserve and reconcile any local source
changes before using it. Do not discard a customized production tree merely
to make its status clean. Existing ignored `var` uploads and the external
environment file must be retained.

Create a private database backup and copy all persistent uploads, including
an external `MEDIA_STORAGE_DIR` if configured. Preserve the current source
and build for recovery. Verify the backup can be restored to a disposable
database. Do not print the environment file or pass gateway/database secrets
in command arguments.

## Update and verify

Use the deployment branch that resolves to the reviewed commit. The generic
updater in `/opt/irice/app` fetches that branch, installs frozen dependencies,
runs journaled migrations, builds and restarts the existing service. It keeps
the current environment file intact and installs the expiry timer. Run it
only after the backup and local-source review above:

```bash
cd /opt/irice/app
BRANCH=<reviewed-release-branch> bash deploy/deploy.sh
```

Confirm `git rev-parse HEAD` is the intended commit. Check the service and
timer without exposing configuration:

```bash
systemctl is-active irice
systemctl list-timers irice-expiry.timer
journalctl -u irice-expiry.service -n 30 --no-pager
```

Check the public catalog, editable shipping/packaging settings, bank-account
admin permissions, an uploaded image/video and a fresh checkout. Check
DigiPay's unavailable state when credentials are missing and its complete
request/callback/verification flow with the approved merchant configuration.
Do not enable `ALLOW_FAKE_PAYMENTS` or `ALLOW_DEV_OTP_PEEK` on the live shop.

Review robots.txt, sitemap.xml, canonical URLs and the affected old URLs
after cutover. Submit the updated sitemap and request validation in Search
Console once production responses are correct. Private account, admin,
checkout and order pages remain intentionally excluded from indexing.

## Recovery

These deployment scripts do not automatically restore the previous build.
If cutover fails, restore the preserved application and uploads under the
existing service configuration, then confirm service health. Database
migrations are not automatically reversed: restoring a pre-release database
can erase orders accepted since its backup. Reconcile those orders before
any database restore. Keep the original environment and private backups.

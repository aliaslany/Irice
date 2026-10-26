# Deploying Irice

The app needs a real persistent filesystem (certificate uploads — see
`modules/certificates/storage.ts`) and runs Postgres itself, so it targets a
plain VPS running `next start`, not a serverless platform like Vercel.

## Server

One VPS **in an Iranian datacenter** (ArvanCloud, ParsPack, Hamravesh or
similar) running Next.js and Postgres on the same box. Foreign hosts mostly
won't sell to Iranian customers under sanctions, Iranian payment providers
commonly expect domestic hosting (confirm with ZarinPal during onboarding),
and a domestic server stays reachable during international-internet
disruptions.

| | Recommended | Minimum (testing only) |
|---|---|---|
| CPU | 2 vCPU | 1 vCPU |
| RAM | 4 GB | 2 GB + 2 GB swap |
| Disk | 50–60 GB SSD/NVMe | 30 GB |
| OS | Ubuntu 24.04 LTS (what `setup.sh` targets) | same |

Measured on this codebase: a production build peaks at ~1.4 GB of RAM, the
running app uses ~190 MB and Postgres ~240 MB. A redeploy builds while the
old version is still serving, so peak use is ~2.5 GB — a 2 GB server needs
swap or the build can be killed mid-way.

**Not yet tested on an Iranian VPS:** some upstream package sources
`setup.sh` installs from (NodeSource, Caddy's apt repo) may refuse Iranian
IPs; if a step fails there, switch apt/npm to a domestic mirror (ArvanCloud
publishes them).

## First deploy

1. **Create the server** with the spec above, Ubuntu 24.04, SSH-key login.
   Note its IP. On a 2 GB plan, add swap first:
   `fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile && echo '/swapfile none swap sw 0 0' >> /etc/fstab`
2. **Point the domain at it.** Two A records → the server's IP: `azdast.ir`
   and `www.azdast.ir` (www permanently redirects to the bare domain). Caddy
   (installed by the script below) issues HTTPS automatically once they
   resolve — check with `dig +short azdast.ir` before running setup.
3. **SSH in and run the bootstrap script:**

   ```bash
   ssh root@<server-ip>
   git clone --branch main https://github.com/aliaslany/Irice.git /tmp/irice-setup
   cd /tmp/irice-setup
   DOMAIN=azdast.ir bash deploy/setup.sh   # omit DOMAIN to test over plain HTTP first
   ```

   This installs Postgres, Node, pnpm and Caddy; creates a `irice` system
   user and database; clones the app to `/opt/irice/app`; generates a
   `SESSION_SECRET`, `ADMIN_TOKEN`, and database password (never typed by
   hand, never in this repo); runs migrations; builds; and starts the app
   as a systemd service (`irice.service`) behind Caddy's automatic HTTPS.

4. **Read your credentials once, then delete the file:**

   ```bash
   cat /root/IRICE_CREDENTIALS.txt   # admin token + DB password — save them, then rm this file
   ```

5. **Optional: seed sample catalog data** (skip this for a real launch —
   seed the *real* varieties and lots instead, either by hand through SQL
   or a future admin form):

   ```bash
   cd /opt/irice/app
   systemd-run --wait --collect --pipe --property=User=irice \
     --property=EnvironmentFile=/etc/irice/irice.env \
     --working-directory=/opt/irice/app /usr/bin/pnpm db:seed
   ```

6. Visit the site. `/admin/login` with the token from step 4 gets you into
   the returns/certificates/fulfilment surface.

## Before this can take real orders

Configure the real payment and SMS services before accepting customer orders:

- **`ZARINPAL_MERCHANT_ID`** — set the approved merchant ID and
  `ZARINPAL_SANDBOX=false` for real ZarinPal payments. Production does not
  silently fall back to simulated payments. Keep `ALLOW_FAKE_PAYMENTS=false`
  on the real shop; its opt-in is for disposable CI/local previews only.
- **DigiPay** — configure `DIGIPAY_CLIENT_ID`, `DIGIPAY_CLIENT_SECRET`,
  `DIGIPAY_USERNAME` and `DIGIPAY_PASSWORD` from the merchant account. These
  remain in the protected environment file, not browser forms or the database.
  Methods without configured credentials must not be offered as available.
- **SMS** — configure Melipayamak credentials or the supported Kavenegar
  fallback. With neither configured, development can log OTP locally but
  customers will not receive a real text message.

Restart the service after deliberately updating `/etc/irice/irice.env`.

The footer uses the supplied official eNamad registration (id `8160967`)
without additional configuration. If reissued, set `ENAMAD_ID` and
`ENAMAD_CODE` together in `/etc/irice/irice.env` and redeploy so prerendered
pages also use the replacement. See `components/EnamadBadge.tsx`.

Optional public support contacts are `SUPPORT_EMAIL`, `SUPPORT_PHONE`,
`SUPPORT_WHATSAPP` and `SUPPORT_HOURS`. Supply real business details before
building; the static `/support` page only displays valid configured channels.
Quote response hours if they contain spaces. See
[`docs/CUSTOMER-HELP.md`](../docs/CUSTOMER-HELP.md) for content editing,
contact formats and when a CMS or ticket database would be useful.

## Redeploying after a code change

For the reviewed guides/support release and the earlier uncommitted admin
installation, use the staged [1df8c99 release package](releases/1df8c99/README.md).
Its preflight recognizes the exact older eNamad/admin combination, preserves
uploads/settings, and retains the previous application for rollback. The
package remains pinned to that release even when this repository advances.

The [2.2.0 release checklist](releases/2.2.0/README.md) covers the new payment,
bank-account, catalog, shipping and media changes. The older archive above
does not contain those changes.

```bash
ssh root@<server-ip>
cd /opt/irice/app && bash deploy/deploy.sh
```

Pulls the latest commit on `main`, reinstalls, migrates, rebuilds, restarts
the service. Keep `deploy/setup.sh` for initial installation; routine updates
use `deploy/deploy.sh`. Both preserve the existing environment file. Edit that
file deliberately when changing payment, SMS, support or domain settings.

## Operating it

`setup.sh` writes `/etc/irice/irice.env` only on the initial installation.
Rerunning setup or deployment preserves the entire existing file, including
quoted DigiPay/SMS values, custom database URLs and gateway credentials. A
configured database role/password is not regenerated on rerun. Edit the
environment file deliberately when changing the domain or gateway; systemd
parses it directly rather than passing its contents through shell evaluation.

Deployment also installs `irice-expiry.timer`, which checks expired unpaid
order reservations every minute, with up to ten seconds of scheduling jitter.
The oneshot job uses the same database and stock/points cancellation logic as
checkout, and runs as `irice` with the same protected environment file. It
makes no gateway or SMS requests. systemd prevents overlapping executions of
the same job. Paid orders whose stock was consumed are unaffected.
Legacy paid orders with unresolved active holds are not automatically released:
they need an audited inventory reconciliation rather than returning sold stock
to availability.

Inspect or run the cleanup without printing configuration values:

```bash
systemctl list-timers irice-expiry.timer
systemctl start irice-expiry.service
journalctl -u irice-expiry.service -n 30 --no-pager
```

Both deployment scripts pause the expiry job during source/dependency changes
and migrations, then enable the timer after a successful build. If deployment
fails, they restore a timer that was previously active. A failed job
returns nonzero and is visible in the journal; the next timer execution retries.

Product and gallery image/video uploads use `var/media` by default. The
optional absolute `MEDIA_STORAGE_DIR` overrides that location. The `irice`
user needs write access, and the systemd unit's `ReadWritePaths` must include
the override if it is outside `/opt/irice/app`. Back up an external override
alongside the existing certificate and image uploads. Repository updates
preserve these ignored storage directories.

- **Logs**: `journalctl -u irice -f`
- **Restart**: `systemctl restart irice`
- **Backups**: this is a real Postgres database with real orders in it from
  day one — set up `pg_dump` on a cron before real traffic arrives. Not
  included here; ask for it when you're ready to wire it up.
- **Persistent state**: back up the `irice_prod` database and the entire
  `/opt/irice/app/var` directory, including product images and certificates.

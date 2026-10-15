# از دست — pinned release 1df8c99

This archive deploys exactly `1df8c994a1d2fba6ccd7da08614d6ce4023e3fa9`:
the guides, support, profile labels and rice background, with «از دست بخرید»
and the existing eNamad registration. It targets the existing Ubuntu/systemd
installation at `/opt/irice/app`, service/user `irice`, port 3000 and origin
`https://azdast.ir`. It is not a moving-branch updater.

## Prepare and install

From a full repository checkout, with Git and Python 3.11.8 or newer:

```bash
python3 deploy/releases/build-package.py /tmp/azdast-release-1df8c99.tar.gz
scp /tmp/azdast-release-1df8c99.tar.gz root@<server-ip>:/root/
```

Inside the server's SSH session:

```bash
mkdir -p /root/azdast-release-reviewed
tar -xzf /root/azdast-release-1df8c99.tar.gz -C /root/azdast-release-reviewed
cd /root/azdast-release-reviewed
sha256sum -c SHA256SUMS &&
bash install-release.sh --check &&
bash install-release.sh
```

`--check` inspects the current source, environment metadata, service bindings
and delivered bundle. It does not stop the service or change source/config.
Named failure codes identify the blocking path or setting without printing
secret values. Unknown committed source, hidden index changes and custom
uncommitted source need reconciliation before deployment.

An exact reviewed admin tree is accepted even if the previous installer left
its changes uncommitted. The older public eNamad `1a2f5d4` plus admin `5df1a53`
combination is recognized separately: all 206 paths, content hashes and
executable modes must match its reconstructed profile. Any extra or altered
source file still blocks replacement. The manifest contains only public
source metadata; real configuration and uploads are never packaged.

## Cutover and recovery

The installer builds an independent standalone Git checkout with frozen
dependencies and the existing service EnvironmentFile. It rechecks source
and configuration before cutover. After stopping the service, it privately
backs up the database and `var` uploads, applies pending journaled migrations,
moves the current uploads into the new app, and swaps directories.

It retains the previous application. On failure, it restores that application
with the latest uploads and checks its homepage. A failed service stop prevents
directory moves and requires manual attention. Backups and diagnostic logs
remain root-only under `/var/backups/irice/release-...`.

It keeps `/etc/irice/irice.env`, Caddy and the systemd unit unchanged. Database
migrations are not automatically reversed: restoring an old database could
discard newer orders. This release adds no migration beyond `bcdd878`.

Loopback smoke checks cover public pages, sitemap, WebP background and admin
authentication/read APIs. Normal admin session/audit housekeeping can occur;
the checks create no customer orders, payments or SMS. External DNS/TLS and
provider responses require separate verification. Actual VPS deployment has
not been confirmed by the local fixture tests.

## Existing v2 archive

`patch-v2-compat.py` is retained for the original v2 archive distributed before
these tools were versioned. It verifies that archive's exact authored hashes,
backs up and patches only its installer and checksum entry. It does not deploy
the app. New packages already contain the compatibility profile and do not
need that patch:

```bash
python3 deploy/releases/1df8c99/patch-v2-compat.py /root/azdast-release-v2
```

## Tests

```bash
python3 -m unittest discover -s deploy/tests -v
```

Tests use temporary local repositories and synthetic settings. Where the
test runner is not root, fixture environment ownership is simulated in memory;
the delivered installer keeps its root-owner check. No production service,
authentication provider or database is used.

The public eNamad predecessor is reconstructed offline from the fixture patch
and raw Git commit. Tests assert both its tree and exact commit identity; no
extra remote fetch is required. Fixture patches use zero context to preserve
the historical content without whitespace-only diff context lines.

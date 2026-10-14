#!/usr/bin/env bash
# Existing root/systemd deployment only. --check makes no deployment changes.
# Keep this file, smoke-release.py and source.bundle together on the VPS.
set -Eeuo pipefail
umask 077
export GIT_OPTIONAL_LOCKS=0 GIT_NO_REPLACE_OBJECTS=1 COREPACK_ENABLE_AUTO_PIN=0 COREPACK_ENABLE_NETWORK=0

EXPECTED_COMMIT=1df8c994a1d2fba6ccd7da08614d6ce4023e3fa9
ROOT_DIR=/opt/irice
APP_DIR="$ROOT_DIR/app"
ENV_FILE=/etc/irice/irice.env
BACKUP_ROOT=/var/backups/irice
DELIVERY_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
BUNDLE="$DELIVERY_DIR/source.bundle"
SMOKE="$DELIVERY_DIR/smoke-release.py"
SOURCE_MANIFEST="$DELIVERY_DIR/admin-source-manifest.json"
SOURCE_MANIFEST_SHA256=21c3a9abe4325cf6bcb38a7c051270dcad218026588c990a3a25d398c29a1862
MODE="${1:-install}"

fail() { printf '%s\n' "$1" >&2; exit 1; }
git_safe() { git -c core.fsmonitor=false -c core.hooksPath=/dev/null "$@"; }
case "$MODE" in install|--check) ;; *) fail 'Usage: bash install-release.sh [--check]' ;; esac
test "$#" -le 1 || fail 'Usage: bash install-release.sh [--check]'
test "$(id -u)" -eq 0 || fail 'Run this installer as root.'
for binary in git python3 systemctl systemd-run flock pg_dump tar cp mv chmod chown install cmp stat node sha256sum date rmdir; do
  command -v "$binary" >/dev/null || fail "Required command missing: $binary"
done
test -x /usr/bin/pnpm || fail 'The existing service requires /usr/bin/pnpm.'
test -f "$BUNDLE" && test ! -L "$BUNDLE" && test -f "$SMOKE" && test ! -L "$SMOKE" \
  || fail 'Delivery bundle or smoke script is missing or is a symlink.'
test -f "$SOURCE_MANIFEST" && test ! -L "$SOURCE_MANIFEST" \
  || fail 'Verified admin source manifest is missing or is a symlink. Extract the complete updated delivery package.'
id irice >/dev/null 2>&1 || fail 'The irice service user is missing.'
node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 22 ? 0 : 1)' \
  || fail 'Node.js 22 or newer is required.'
test -d "$ROOT_DIR" && test ! -L "$ROOT_DIR" || fail 'Existing /opt/irice directory is required.'

# Lock an existing directory; --check does not create a lock file.
exec 9< "$ROOT_DIR"
flock --nonblock 9 || fail 'Another release installer holds the deployment lock.'

source_snapshot() {
  python3 - "$APP_DIR" "$ENV_FILE" "$ROOT_DIR" "$BACKUP_ROOT" "$SOURCE_MANIFEST" "$EXPECTED_COMMIT" "$SOURCE_MANIFEST_SHA256" <<'PY'
import hashlib
import json
import os
import re
import shlex
import stat
import subprocess
import sys
from pathlib import Path

app, env, root, backup_root, manifest_path = map(Path, sys.argv[1:6])
expected_release, expected_manifest_hash = sys.argv[6:8]

# Ancestors of the pinned release, plus the reviewed public eNamad predecessor.
# A clean private commit still represents custom source that must be preserved.
trusted_clean_commits = set('''
1df8c994a1d2fba6ccd7da08614d6ce4023e3fa9
bcdd878abaed160fa050de1521434273e304a06c
98db234222452e9c32716686d6209210c668410b
7823eb419c8352f1db067bb69b89c5932af94fc3
5df1a534a1f0c2da7c3bf46646194dd1ef6d8e39
eb491c02f20767303926839c54803720a16ff95f
70661d8bc5667ddd81e74e0257b80308ac24f3bc
7fc661d6467ece39611d18f2d9867749c44a9bd6
057e8c22a941c168023463de710fda36344a2ca2
6f0b140c0aff3ea12627a8b94de91a55d6eafbf3
fa341922afc44795231a51da9e066c785dffdb99
ffc62a12ac283a923b73e916ba39e1c55dd4f5bb
17c542bd576f4e22dd01db01ca6ca94c102a57da
0961e6673690242064ab10333034d15cc100ca83
a6a7ae489f54e224a94753321c2f4cc12840fcb9
e7b5ca6b05b6c6caf7fbe0de809124d5adf21e12
fe6882e6326db21f59d1d5be441fd8e76f4491c9
d1e9330b06756f1310ffccd42b364228a55f99d2
ce25730b015cb36e9b0a8922c196d0cfc100121a
1a2f5d421034ff2c04960ca55bbf34a71fc1bf15
'''.split())

class PreflightFailure(Exception):
    pass

def deny(code, message):
    raise PreflightFailure(f'Preflight failed [{code}]: {message}')

def label(path):
    try:
        return json.dumps(str(path.relative_to(app)), ensure_ascii=True)
    except ValueError:
        return json.dumps(str(path), ensure_ascii=True)

def safe_path(path, required=True):
    if not path.is_absolute():
        deny('PATH_ABSOLUTE', f'Expected an absolute path: {label(path)}.')
    for component in (path, *path.parents):
        if component.is_symlink():
            deny('PATH_SYMLINK', f'Symlink requires separate deployment handling: {label(component)}.')
    if required and not path.exists():
        deny('PATH_MISSING', f'Required path is missing: {label(path)}.')

def git(*args):
    try:
        return subprocess.check_output(['git', '-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=/dev/null',
                                        '-c', f'safe.directory={app}', '-C', str(app), *args], stderr=subprocess.DEVNULL)
    except subprocess.CalledProcessError:
        deny('GIT_COMMAND', f'Git inspection failed ({args[0]}). Check repository metadata and read permissions.')

def digest_file(path):
    digest = hashlib.sha256()
    with path.open('rb') as handle:
        for block in iter(lambda: handle.read(1024 * 1024), b''):
            digest.update(block)
    return digest.hexdigest()

try:
    for path in (root, app, env, app / '.git'):
        safe_path(path)
    safe_path(backup_root, required=False)
    if not (app / '.git').is_dir():
        deny('GIT_STANDALONE', 'Expected a standalone .git directory, not a linked worktree or metadata file.')
    if not env.is_file():
        deny('ENV_FILE', 'The configured service environment path must be a regular file.')
    if app.stat().st_dev != root.stat().st_dev:
        deny('APP_FILESYSTEM', 'The application and /opt/irice are on different filesystems; directory swap is unsupported.')
    # Bind mounts on the same device are also unsafe to rename. Linux mount
    # records cover those as well as separate upload/dependency filesystems.
    for line in Path('/proc/self/mountinfo').read_text().splitlines():
        raw_mount = line.split()[4]
        mount = Path(re.sub(r'\\([0-7]{3})', lambda match: chr(int(match[1], 8)), raw_mount))
        if mount == app or app in mount.parents:
            deny('APP_MOUNT', f'Mounted path cannot be moved by this installer: {label(mount)}.')
    if Path(os.fsdecode(git('rev-parse', '--show-toplevel')).strip()).resolve() != app:
        deny('GIT_ROOT', 'The application path is not the repository root.')
    for option in ('--git-dir', '--git-common-dir'):
        value = Path(os.fsdecode(git('rev-parse', option)).strip())
        if not value.is_absolute():
            value = app / value
        if value.resolve() != app / '.git':
            deny('GIT_STANDALONE', 'Git metadata is shared or outside the application directory.')
    if (app / '.git/objects/info/alternates').exists():
        deny('GIT_ALTERNATES', 'Repository objects depend on another checkout; standalone deployment is required.')
    for parent, directories, files in os.walk(app / '.git', followlinks=False):
        for name in directories + files:
            candidate = Path(parent) / name
            if candidate.is_symlink():
                deny('GIT_SYMLINK', f'Git metadata contains a symlink: {label(candidate)}.')
    changed_entry = None
    for entry in git('status', '--porcelain=v1', '-z', '--untracked-files=all').split(b'\0'):
        if not entry:
            continue
        if entry[:3] == b'?? ' and entry[3:] in (b'AGENTS.md', b'CLAUDE.md'):
            continue
        changed_entry = entry
        break
    # Collapse ignored directories to avoid traversing dependency/build trees.
    # Unknown ignored files (including custom configuration/log paths) need
    # review rather than being silently omitted from the fresh clone.
    for raw_name in git('ls-files', '--others', '--ignored', '--exclude-standard', '--directory', '-z').split(b'\0'):
        if not raw_name:
            continue
        name = os.fsdecode(raw_name).rstrip('/')
        parts = Path(name).parts
        if parts[0] in ('node_modules', '.next', 'dist', 'e2e-shots', 'var'):
            continue
        if '__pycache__' in parts or name in ('next-env.d.ts', 'tsconfig.tsbuildinfo'):
            continue
        deny('IGNORED_FILE', f'Local ignored file must be preserved or reviewed: {json.dumps(name, ensure_ascii=True)}. No files were removed.')
    # Local dotenv overrides would otherwise disappear in the clean release.
    for path in sorted(app.glob('.env*')):
        if path.name != '.env.example':
            deny('DOTENV_OVERRIDE', f'Local dotenv override needs reconciliation with the service environment: {label(path)}. Its contents were not read or printed.')
    for name in ('AGENTS.md', 'CLAUDE.md', 'var'):
        safe_path(app / name, required=False)
    if (app / 'var').exists():
        if not (app / 'var').is_dir():
            deny('UPLOAD_PATH', 'The local var path must be a directory.')
        for parent, directories, files in os.walk(app / 'var', followlinks=False):
            if Path(parent).stat().st_dev != app.stat().st_dev:
                deny('UPLOAD_FILESYSTEM', f'Uploads are on a different filesystem: {label(Path(parent))}.')
            for name in directories + files:
                candidate = Path(parent) / name
                if candidate.is_symlink():
                    deny('UPLOAD_SYMLINK', f'Upload symlink needs separate preservation: {label(candidate)}.')

    # Existing admin-console delivery applied source without committing it.
    # Accept it only when the ENTIRE source equals a reviewed upstream tree.
    # Partial matches never authorize discarding a user's custom source.
    tracked_names = set(git('ls-files', '-z').split(b'\0')) - {b''}
    other_names = set(git('ls-files', '--others', '--exclude-standard', '-z').split(b'\0')) - {b''}
    other_names -= {b'AGENTS.md', b'CLAUDE.md'}
    source_names = tracked_names | other_names
    local_tree = {}
    source = hashlib.sha256()
    source.update(git('rev-parse', 'HEAD'))
    for raw_name in sorted(source_names):
        path = app / os.fsdecode(raw_name)
        safe_path(path)
        if not path.is_file():
            deny('SOURCE_FILE', f'Tracked source is not a regular file: {label(path)}.')
        mode = stat.S_IMODE(path.stat().st_mode)
        content_hash = digest_file(path)
        local_tree[os.fsdecode(raw_name)] = {'mode': '100755' if mode & 0o111 else '100644',
                                           'sha256': content_hash}
        source.update(raw_name + b'\0')
        source.update(str(mode).encode() + b'\0')
        source.update(content_hash.encode() + b'\0')

    recognized_commit = None
    if changed_entry is None:
        head = git('rev-parse', 'HEAD').decode().strip()
        if head not in trusted_clean_commits:
            deny('SOURCE_COMMIT', 'Clean source contains an unreviewed commit. Preserve and reconcile local committed changes before replacement.')
        committed_tree = {}
        for record in git('ls-tree', '-r', '--full-tree', '-z', head).split(b'\0'):
            if not record:
                continue
            header, raw_name = record.split(b'\t', 1)
            mode, kind, oid = header.decode().split(' ')
            if kind != 'blob' or mode not in ('100644', '100755'):
                deny('SOURCE_FILE', 'The committed tree contains an unsupported file type.')
            committed_tree[os.fsdecode(raw_name)] = {
                'mode': mode, 'sha256': hashlib.sha256(git('cat-file', 'blob', oid)).hexdigest(),
            }
        if local_tree != committed_tree:
            deny('SOURCE_TREE', 'Local files differ from the recorded clean commit. Check hidden index flags and preserve local edits before replacement.')
    if changed_entry is not None:
        raw_manifest = manifest_path.read_bytes()
        if hashlib.sha256(raw_manifest).hexdigest() != expected_manifest_hash:
            deny('SOURCE_MANIFEST', 'Admin source manifest checksum failed; use the complete original updated delivery.')
        manifest = json.loads(raw_manifest)
        if manifest.get('release') != expected_release or not isinstance(manifest.get('snapshots'), list):
            deny('SOURCE_MANIFEST', 'Admin source manifest does not describe this pinned release.')
        closest = None
        for snapshot in manifest['snapshots']:
            if not isinstance(snapshot, dict) or not re.fullmatch(r'[a-f0-9]{40}', snapshot.get('commit', '')):
                deny('SOURCE_MANIFEST', 'Admin source snapshot metadata is invalid.')
            reference = snapshot.get('files')
            if not isinstance(reference, dict):
                deny('SOURCE_MANIFEST', 'Admin source file metadata is invalid.')
            for name, metadata in reference.items():
                relative = Path(name)
                if relative.is_absolute() or '..' in relative.parts or str(relative) != name:
                    deny('SOURCE_MANIFEST', 'Admin source manifest contains an unsupported path.')
                if not isinstance(metadata, dict) or metadata.get('mode') not in ('100644', '100755'):
                    deny('SOURCE_MANIFEST', 'Admin source manifest contains an unsupported file mode.')
                if not re.fullmatch(r'[a-f0-9]{64}', metadata.get('sha256', '')):
                    deny('SOURCE_MANIFEST', 'Admin source manifest contains an invalid file hash.')
            if local_tree == reference:
                recognized_commit = snapshot['commit']
                break
            differences = sorted(name for name in local_tree.keys() | reference.keys()
                                 if local_tree.get(name) != reference.get(name))
            if closest is None or len(differences) < len(closest[1]):
                closest = (snapshot['commit'], differences)
        # Older public eNamad commit plus the previously delivered admin patch.
        # This complete 206-file profile was reconstructed from Git sources;
        # it is a reviewed local combination, not a single upstream commit.
        if recognized_commit is None and git('rev-parse', 'HEAD').decode().strip() == '1a2f5d421034ff2c04960ca55bbf34a71fc1bf15':
            admin_tree = next((snapshot['files'] for snapshot in manifest['snapshots']
                               if snapshot['commit'] == '5df1a534a1f0c2da7c3bf46646194dd1ef6d8e39'), None)
            if admin_tree is not None:
                legacy_tree = dict(admin_tree)
                legacy_tree.update({
                    '.env.example': {'mode': '100644', 'sha256': 'aef9728cce200236761fe3f551aae39eaf27c4cfbc34e2d30b85f9e11188f357'},
                    'README.md': {'mode': '100644', 'sha256': '45455d181db27177716d6ab822f45b829ec7b85b02bfb80261b46460776ac301'},
                    'deploy/setup.sh': {'mode': '100755', 'sha256': 'd86c4d1baca5609f9f887920d781415893e9cb4f65006994656da41478595da7'},
                    'src/app/layout.tsx': {'mode': '100644', 'sha256': '05c6c1833fee2784d9b47ba32ff2991c296ba64ee67df85ed4117b135118a8d1'},
                    'src/components/EnamadBadge.tsx': {'mode': '100644', 'sha256': '1eeed322c33cd317aae5ce64e5622275d799071340c6910bdac9b67a8b14f5cf'},
                })
                if local_tree == legacy_tree:
                    recognized_commit = 'admin-5df1a53-on-enamad-1a2f5d4'
        if recognized_commit is None:
            filename = json.dumps(os.fsdecode(changed_entry[3:]), ensure_ascii=True)
            status = json.dumps(os.fsdecode(changed_entry[:2]), ensure_ascii=True)
            detail = ''
            if closest is not None:
                paths = json.dumps(closest[1][:8], ensure_ascii=True)
                detail = f' Closest reviewed snapshot {closest[0]} differs at {len(closest[1])} paths: {paths}.'
            deny('SOURCE_CHANGED', f'Local source differs from reviewed admin snapshots; first changed path: {filename} (Git status {status}).{detail} No files were reset. Preserve and reconcile custom source before replacement.')

    values = {}
    for line_number, line in enumerate(env.read_text().splitlines(), start=1):
        line = line.strip()
        if not line or line.startswith('#'):
            continue
        if line.startswith('export '):
            line = line[7:]
        key, separator, raw = line.partition('=')
        if not separator or not key.replace('_', 'a').isalnum() or key[0].isdigit():
            deny('ENV_FORMAT', f'Unsupported environment assignment on line {line_number}. No line content was printed.')
        try:
            values[key] = ' '.join(shlex.split(raw, comments=False, posix=True))
        except ValueError:
            deny('ENV_FORMAT', f'Invalid quoting on environment line {line_number}. No line content was printed.')
    if len(values.get('SESSION_SECRET', '')) < 32:
        deny('SESSION_SECRET', 'SESSION_SECRET is missing or shorter than 32 characters. Existing values were not changed.')
    if len(values.get('ADMIN_TOKEN', '')) < 16:
        deny('ADMIN_TOKEN', 'ADMIN_TOKEN is missing or shorter than 16 characters. Existing values were not changed.')
    if not values.get('DATABASE_URL', '').startswith(('postgres://', 'postgresql://')):
        deny('DATABASE_URL', 'DATABASE_URL is missing or has an unsupported PostgreSQL URL scheme. Its value was not printed.')
    if values.get('SITE_URL', '').rstrip('/') != 'https://azdast.ir':
        deny('SITE_URL', 'The existing service SITE_URL must be https://azdast.ir for this release. Its current value was not printed.')
    if env.stat().st_uid != 0 or stat.S_IMODE(env.stat().st_mode) & 0o022:
        deny('ENV_PERMISSIONS', 'The service environment must be root-owned and not writable by group or others.')
    if recognized_commit is not None:
        print(f'Verified reviewed local source profile: {recognized_commit}. No source files were changed.', file=sys.stderr)
    print(json.dumps({'commit': git('rev-parse', 'HEAD').decode().strip(),
                      'recognized_admin_source': recognized_commit,
                      'source_sha256': source.hexdigest(), 'env_sha256': digest_file(env)}, sort_keys=True))
except PreflightFailure as error:
    sys.exit(str(error) + ' No secret values were printed.')
except OSError:
    sys.exit('Preflight failed [FILE_ACCESS]: A required file or Git command could not be read or accessed. No secret values were printed.')
except Exception:
    sys.exit('Preflight failed [INSPECTION_ERROR]: Unexpected inspection failure. No secret values were printed.')
PY
}

service_property() { systemctl show irice --property="$1" --value; }
test "$(service_property User)" = irice || fail 'irice.service must run as user irice.'
test "$(service_property WorkingDirectory)" = "$APP_DIR" || fail 'Unexpected service working directory.'
test "$(service_property EnvironmentFiles)" = "$ENV_FILE (ignore_errors=no)" \
  || fail 'Unexpected service environment-file binding; review it before deployment.'
case "$(service_property ExecStart)" in *'/usr/bin/pnpm start -p 3000'*|*'/usr/bin/pnpm start --port 3000'*) ;; \
  *) fail 'Unexpected service start command or port; this delivery targets the existing pnpm/3000 service.' ;; esac
systemctl is-active --quiet irice || fail 'The existing irice service must be healthy and active before installation.'

INITIAL_SNAPSHOT="$(source_snapshot)"
git_safe -c safe.directory="$APP_DIR" -C "$APP_DIR" bundle verify "$BUNDLE" >/dev/null 2>&1 \
  || fail 'Git bundle verification failed.'
python3 - "$BUNDLE" "$EXPECTED_COMMIT" <<'PY'
import sys
from pathlib import Path
try:
    found = False
    with Path(sys.argv[1]).open('rb') as handle:
        if handle.readline().rstrip() not in (b'# v2 git bundle', b'# v3 git bundle'):
            raise ValueError()
        for _ in range(10000):
            line = handle.readline()
            if line == b'\n':
                break
            if not line or line.startswith(b'-'):
                raise ValueError()
            if line.startswith(sys.argv[2].encode() + b' refs/'):
                found = True
        else:
            raise ValueError()
    if not found:
        raise ValueError()
except Exception:
    sys.exit('The delivery requires a standalone bundle advertising the exact pinned release commit.')
PY
if test "$MODE" = --check; then
  printf 'Read-only preflight passed. Pinned release: %s\n' "$EXPECTED_COMMIT"
  printf '%s\n' 'Local changes, dotenv overrides or non-standalone Git deployments must be reviewed before installing.'
  exit 0
fi

STAMP="$(date -u +%Y%m%dT%H%M%SZ)-$$"
BACKUP_DIR="$BACKUP_ROOT/release-$STAMP"
STAGE_DIR="$ROOT_DIR/release-stage-$STAMP"
PREVIOUS_DIR="$ROOT_DIR/previous-release-$STAMP"
FAILED_DIR="$ROOT_DIR/failed-release-$STAMP"
for path in "$BACKUP_DIR" "$STAGE_DIR" "$PREVIOUS_DIR" "$FAILED_DIR"; do
  test ! -e "$path" && test ! -L "$path" || fail 'A release path already exists; no deployment changes were made.'
done
install -d -m 0700 "$BACKUP_ROOT" "$BACKUP_DIR"
printf '%s\n' "$INITIAL_SNAPSHOT" > "$BACKUP_DIR/source-before-build.json"
cp --dereference -- "$ENV_FILE" "$BACKUP_DIR/irice.env"
systemctl cat irice > "$BACKUP_DIR/irice.service.txt"
if test -d /etc/caddy; then tar -C /etc -czf "$BACKUP_DIR/caddy-config.tar.gz" caddy; fi
printf 'release_commit=%s\nprevious_dir=%s\nstage_dir=%s\n' "$EXPECTED_COMMIT" "$PREVIOUS_DIR" "$STAGE_DIR" \
  > "$BACKUP_DIR/release-info.txt"
systemctl cat irice | sha256sum > "$BACKUP_DIR/service-before.sha256"
if test -f /etc/caddy/Caddyfile; then sha256sum /etc/caddy/Caddyfile > "$BACKUP_DIR/caddy-before.sha256"; fi

CUTOVER_STARTED=0
COMPLETED=0
record_phase() { printf '%s\n' "$1" >> "$BACKUP_DIR/phases.txt"; }

restore_var() {
  local from="$1" to="$2"
  if test -e "$from/var"; then
    test ! -e "$to/var" && test ! -L "$to/var" || return 1
    mv -T -- "$from/var" "$to/var" || return 1
  fi
}

rollback() {
  # The filesystem records completed renames, including a signal between mv
  # and the following shell statement. Never delete either source release.
  systemctl stop irice >> "$BACKUP_DIR/rollback.log" 2>&1 || return 1
  if systemctl is-active --quiet irice; then return 1; fi
  if test -d "$PREVIOUS_DIR" && test ! -L "$PREVIOUS_DIR"; then
    if test -e "$APP_DIR"; then
      test ! -e "$FAILED_DIR" && test ! -L "$APP_DIR" || return 1
      mv -T -- "$APP_DIR" "$FAILED_DIR" || return 1
    fi
    if test -d "$FAILED_DIR"; then restore_var "$FAILED_DIR" "$PREVIOUS_DIR" || return 1; fi
    if test -d "$STAGE_DIR"; then restore_var "$STAGE_DIR" "$PREVIOUS_DIR" || return 1; fi
    mv -T -- "$PREVIOUS_DIR" "$APP_DIR" || return 1
  elif test -d "$APP_DIR" && test ! -L "$APP_DIR"; then
    if test -d "$STAGE_DIR"; then restore_var "$STAGE_DIR" "$APP_DIR" || return 1; fi
  else
    return 1
  fi
  systemctl start irice >> "$BACKUP_DIR/rollback.log" 2>&1 || return 1
  systemctl is-active --quiet irice || return 1
  # Check the previous application's readiness without requiring new labels.
  python3 - >> "$BACKUP_DIR/rollback.log" 2>&1 <<'PY'
import sys
import time
import urllib.request
client = urllib.request.build_opener(urllib.request.ProxyHandler({}))
for attempt in range(15):
    try:
        with client.open('http://127.0.0.1:3000/', timeout=2) as response:
            if response.status == 200:
                sys.exit(0)
    except Exception:
        pass
    if attempt < 14:
        time.sleep(1)
sys.exit('Previous application did not become ready; inspect root-only diagnostics.')
PY
}

on_exit() {
  local status=$?
  trap - EXIT INT TERM
  if test "$status" -ne 0 && test "$COMPLETED" -eq 0; then
    set +e
    if test "$CUTOVER_STARTED" -eq 1; then
      if rollback; then
        printf '%s\n' 'Deployment failed; the previous application and latest uploads were restored and restarted.' >&2
      else
        printf '%s\n' 'Automatic application rollback needs manual attention. Retained release directories and backups were not deleted.' >&2
      fi
      printf '%s\n' 'Database migrations were not reversed; do not restore the dump automatically over current data.' >&2
    else
      printf '%s\n' 'Preparation failed before cutover; the running application was not replaced.' >&2
    fi
    printf 'Root-only diagnostics and database backup (if completed): %s\n' "$BACKUP_DIR" >&2
  fi
  exit "$status"
}
trap on_exit EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

record_phase clone
git_safe clone --no-checkout --no-hardlinks "$BUNDLE" "$STAGE_DIR" > "$BACKUP_DIR/clone.log" 2>&1
git_safe -C "$STAGE_DIR" checkout -B main "$EXPECTED_COMMIT" >> "$BACKUP_DIR/clone.log" 2>&1
test "$(git_safe -C "$STAGE_DIR" rev-parse HEAD)" = "$EXPECTED_COMMIT" || fail 'Staged release commit mismatch.'
git_safe -C "$STAGE_DIR" remote set-url origin https://github.com/aliaslany/Irice.git
test -d "$STAGE_DIR/.git" && test ! -L "$STAGE_DIR/.git" || fail 'The stage must retain standalone Git metadata.'
test "$(stat -c %d "$APP_DIR")" = "$(stat -c %d "$STAGE_DIR")" || fail 'Release directories must share a filesystem.'
test -f "$STAGE_DIR/deploy/run-with-env.py" && test -f "$STAGE_DIR/deploy/admin-smoke.py" \
  || fail 'Pinned release is missing its safe environment runner or admin smoke helper.'
# Snapshot the verified helpers while the stage is still root-owned. The
# service user must never be able to replace Python later executed as root.
cp -- "$STAGE_DIR/deploy/run-with-env.py" "$BACKUP_DIR/run-with-env.py"
cp -- "$STAGE_DIR/deploy/admin-smoke.py" "$BACKUP_DIR/admin-smoke.py"
chmod 0600 "$BACKUP_DIR/run-with-env.py" "$BACKUP_DIR/admin-smoke.py"
chown -R irice:irice "$STAGE_DIR"
chmod 0750 "$STAGE_DIR"

run_stage() {
  local command="$1" with_env="$2"
  local properties=(--property=User=irice --property=Environment=COREPACK_ENABLE_AUTO_PIN=0 --working-directory="$STAGE_DIR")
  if test "$with_env" = yes; then properties+=(--property=EnvironmentFile="$ENV_FILE"); fi
  systemd-run --wait --collect --pipe "${properties[@]}" \
    /usr/bin/pnpm "$command" > "$BACKUP_DIR/$command.log" 2>&1
}
record_phase dependencies
# No credentials are needed for public dependencies. The frozen lockfile
# and explicit dev dependencies supply the same compiler/build tooling.
systemd-run --wait --collect --pipe --property=User=irice --property=Environment=COREPACK_ENABLE_AUTO_PIN=0 --working-directory="$STAGE_DIR" \
  /usr/bin/pnpm install --frozen-lockfile --prod=false > "$BACKUP_DIR/install.log" 2>&1
record_phase typecheck
run_stage typecheck yes
record_phase build
run_stage build yes
python3 - "$STAGE_DIR" <<'PY'
import subprocess
import sys
try:
    stage = sys.argv[1]
    status = subprocess.check_output(['git', '-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=/dev/null',
                                     '-c', f'safe.directory={stage}', '-C', stage,
                                     'status', '--porcelain=v1', '-z', '--untracked-files=all'], stderr=subprocess.DEVNULL)
    if any(entry and not (entry[:3] == b'?? ' and entry[3:] in (b'AGENTS.md', b'CLAUDE.md'))
           for entry in status.split(b'\0')):
        raise ValueError()
except Exception:
    sys.exit('Staged install/build changed source or package manifests. Live application was not replaced.')
PY

# Confirm the live source and env stayed untouched while the isolated copy built.
source_snapshot > "$BACKUP_DIR/source-after-build.json"
cmp --silent "$BACKUP_DIR/source-before-build.json" "$BACKUP_DIR/source-after-build.json" \
  || fail 'Source or environment changed during preparation; review the concurrent change.'
systemctl cat irice | sha256sum > "$BACKUP_DIR/service-after.sha256"
cmp --silent "$BACKUP_DIR/service-before.sha256" "$BACKUP_DIR/service-after.sha256" \
  || fail 'Service configuration changed during preparation.'
if test -f "$BACKUP_DIR/caddy-before.sha256"; then
  sha256sum /etc/caddy/Caddyfile > "$BACKUP_DIR/caddy-after.sha256"
  cmp --silent "$BACKUP_DIR/caddy-before.sha256" "$BACKUP_DIR/caddy-after.sha256" \
    || fail 'Caddy configuration changed during preparation.'
fi
if test -e "$STAGE_DIR/var"; then
  test -d "$STAGE_DIR/var" && test ! -L "$STAGE_DIR/var" || fail 'Unexpected staged upload path.'
  rmdir -- "$STAGE_DIR/var" || fail 'Unexpected data exists in the staged upload directory.'
fi

record_phase stop
CUTOVER_STARTED=1
systemctl stop irice > "$BACKUP_DIR/stop.log" 2>&1
source_snapshot > "$BACKUP_DIR/source-after-stop.json"
cmp --silent "$BACKUP_DIR/source-before-build.json" "$BACKUP_DIR/source-after-stop.json" \
  || fail 'Source or environment changed at cutover; restoring the application.'
record_phase database-backup
python3 "$BACKUP_DIR/run-with-env.py" "$ENV_FILE" --database-dump "$BACKUP_DIR/database.dump" \
  > "$BACKUP_DIR/database-dump.log" 2>&1
test -s "$BACKUP_DIR/database.dump" || fail 'Final database backup is empty.'
chmod 0600 "$BACKUP_DIR/database.dump" "$BACKUP_DIR/irice.env"
record_phase uploads-backup
if test -d "$APP_DIR/var"; then
  tar -C "$APP_DIR" -czf "$BACKUP_DIR/var.tar.gz" var > "$BACKUP_DIR/uploads-backup.log" 2>&1
  chmod 0600 "$BACKUP_DIR/var.tar.gz"
fi
record_phase migrations
run_stage db:migrate yes

record_phase move-uploads
if test -d "$APP_DIR/var"; then mv -T -- "$APP_DIR/var" "$STAGE_DIR/var"; fi
record_phase move-previous
mv -T -- "$APP_DIR" "$PREVIOUS_DIR"
record_phase install-release
mv -T -- "$STAGE_DIR" "$APP_DIR"
record_phase start
systemctl start irice > "$BACKUP_DIR/start.log" 2>&1
record_phase smoke
python3 "$BACKUP_DIR/run-with-env.py" "$ENV_FILE" python3 "$SMOKE" --app-dir "$APP_DIR" --admin-helper "$BACKUP_DIR/admin-smoke.py" \
  > "$BACKUP_DIR/smoke.log" 2>&1
systemctl is-active --quiet irice || fail 'Service is not active after smoke checks.'
# Preserve the existing env exactly; no Caddy or unit rewrite occurs.
cmp --silent "$ENV_FILE" "$BACKUP_DIR/irice.env" || fail 'Environment changed during cutover.'
COMPLETED=1
record_phase complete
printf 'Release installed: %s\n' "$EXPECTED_COMMIT"
printf 'Previous application retained: %s\n' "$PREVIOUS_DIR"
printf 'Root-only backup and diagnostics: %s\n' "$BACKUP_DIR"
printf '%s\n' 'Loopback public pages, background image and admin authentication/read APIs passed. No SMS, orders or payments were created.'

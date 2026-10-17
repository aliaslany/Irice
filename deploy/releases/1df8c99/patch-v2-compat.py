#!/usr/bin/env python3
"""Add the verified legacy eNamad/admin profile to an original v2 delivery.

Changes only install-release.sh and its authored SHA256SUMS entry, with backups.
This does not deploy the application or read its environment/database.
"""
import fcntl
import hashlib
import os
import stat
import sys
import tempfile
from pathlib import Path

OLD_SCRIPT = '7b66f3d051032a2251c9bffa24bcdc8b36332dd768a6bc2760e84ad99bcbf22c'
NEW_SCRIPT = '203c46c7a16fdaa2e66f0541210c92e00154fb49a14f78f57bf90105abd6669e'
OLD_SUMS = 'dda96f5b3a89e447f105a459c7572225119386e10e875954754570d413f39c10'
NEW_SUMS = 'bea76d4da314a8cd2cb2c3fd38b80b19e057e1a6e3aed58b1db129ec76cf2f4a'
EXPECTED_FILES = {'README.md', 'CHANGES.md', 'CHECKS.md', 'install-release.sh',
                  'smoke-release.py', 'source.bundle', 'admin-source-manifest.json'}

FRAGMENT = """        # Older public eNamad commit plus the previously delivered admin patch.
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
"""


def digest(data):
    return hashlib.sha256(data).hexdigest()


def updated_script(original):
    if digest(original) == NEW_SCRIPT:
        return original
    if digest(original) != OLD_SCRIPT:
        raise ValueError('Installer is not the original v2 version. No patch applied.')
    text = original.decode('utf-8')
    anchor = '        if recognized_commit is None:\n            filename = '
    old_log = 'Verified local admin source: exact upstream snapshot {recognized_commit}'
    if text.count(anchor) != 1 or text.count(old_log) != 1:
        raise ValueError('Expected v2 patch locations were not found.')
    text = text.replace(anchor, FRAGMENT + anchor, 1)
    text = text.replace(old_log, 'Verified reviewed local source profile: {recognized_commit}', 1)
    patched = text.encode('utf-8')
    if digest(patched) != NEW_SCRIPT:
        raise ValueError('Authored updated installer checksum did not match.')
    return patched


def atomic_write(path, data, mode):
    descriptor, temporary = tempfile.mkstemp(prefix='.azdast-compat-', dir=path.parent)
    try:
        with os.fdopen(descriptor, 'wb') as handle:
            os.fchmod(handle.fileno(), mode)
            handle.write(data)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temporary, path)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)


def backup(path, data, permitted_hashes):
    if path.exists() or path.is_symlink():
        if path.is_symlink() or not path.is_file() or digest(path.read_bytes()) not in permitted_hashes:
            raise ValueError('An unexpected compatibility backup exists. It was not overwritten.')
        return
    descriptor = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(descriptor, 'wb') as handle:
        handle.write(data)


def apply_fix(delivery):
    if not delivery.is_absolute() or any(path.is_symlink() for path in (delivery, *delivery.parents)):
        raise ValueError('Use the existing absolute delivery directory without symlinks.')
    installer = delivery / 'install-release.sh'
    checksums = delivery / 'SHA256SUMS'
    for name in EXPECTED_FILES | {'SHA256SUMS'}:
        path = delivery / name
        if not path.is_file() or path.is_symlink():
            raise ValueError('The complete original v2 delivery is required.')
    original = installer.read_bytes()
    sums = checksums.read_bytes()
    if digest(sums) not in (OLD_SUMS, NEW_SUMS):
        raise ValueError('Checksum manifest differs from the authored v2 delivery. No patch applied.')
    patched = updated_script(original)
    entries = {}
    for line in sums.decode('ascii').splitlines():
        expected_hash, name = line.split('  ', 1)
        if name not in EXPECTED_FILES or name in entries:
            raise ValueError('Unexpected checksum entry. No patch applied.')
        entries[name] = expected_hash
        actual = digest((delivery / name).read_bytes())
        if name == 'install-release.sh':
            if actual not in (OLD_SCRIPT, NEW_SCRIPT):
                raise ValueError('Installer integrity check failed.')
        elif actual != expected_hash:
            raise ValueError('A delivery file failed its existing integrity check. No patch applied.')
    if set(entries) != EXPECTED_FILES:
        raise ValueError('Incomplete checksum entries. No patch applied.')
    new_sums = sums.replace((OLD_SCRIPT + '  install-release.sh').encode(),
                            (NEW_SCRIPT + '  install-release.sh').encode())
    if digest(new_sums) != NEW_SUMS:
        raise ValueError('Authored updated checksum manifest did not match.')
    if original == patched and sums == new_sums:
        print('Compatibility fix is already applied and all delivery checksums are valid.')
        return
    backup(delivery / 'install-release.sh.before-legacy-enamad', original, {OLD_SCRIPT, NEW_SCRIPT})
    backup(delivery / 'SHA256SUMS.before-legacy-enamad', sums, {OLD_SUMS, NEW_SUMS})
    atomic_write(installer, patched, stat.S_IMODE(installer.stat().st_mode))
    atomic_write(checksums, new_sums, stat.S_IMODE(checksums.stat().st_mode))
    print('Compatibility fix applied. Only the delivery installer and its checksum entry changed.')
    print('Original files retained as *.before-legacy-enamad. Run install-release.sh --check next.')


def main():
    if os.geteuid() != 0:
        sys.exit('Run this compatibility fix as root on the VPS.')
    if len(sys.argv) > 2:
        sys.exit('Usage: python3 patch-v2-compat.py [/root/azdast-release-v2]')
    delivery = Path(sys.argv[1]) if len(sys.argv) == 2 else Path('/root/azdast-release-v2')
    try:
        lock = os.open('/opt/irice', os.O_RDONLY | os.O_DIRECTORY)
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            apply_fix(delivery)
        finally:
            os.close(lock)
    except ValueError as error:
        sys.exit(str(error))
    except BlockingIOError:
        sys.exit('Another release installer is running. No patch applied.')
    except Exception:
        sys.exit('Cannot complete the compatibility fix; original delivery backups were retained. No application or service command was run.')


if __name__ == '__main__':
    main()

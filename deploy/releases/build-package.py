#!/usr/bin/env python3
"""Package the reviewed 1df8c99 storefront without live config or uploads."""
import argparse
import hashlib
import os
import shutil
import subprocess
import tarfile
import tempfile
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
RELEASE_DIR = Path(__file__).resolve().parent / '1df8c99'
COMMIT = '1df8c994a1d2fba6ccd7da08614d6ce4023e3fa9'
MANIFEST_SHA256 = '21c3a9abe4325cf6bcb38a7c051270dcad218026588c990a3a25d398c29a1862'


def git(directory, *args):
    return subprocess.check_output([
        'git', '-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=/dev/null',
        '-c', f'safe.directory={REPO}', '-C', str(directory), *args,
    ], env={**os.environ, 'GIT_OPTIONAL_LOCKS': '0', 'GIT_NO_REPLACE_OBJECTS': '1'},
        stderr=subprocess.DEVNULL)


def build_package(output):
    output = output.resolve()
    if output.is_relative_to(REPO):
        raise ValueError('Write the archive outside the checkout to keep deployment source clean.')
    if output.exists():
        raise ValueError('Output already exists; it was not overwritten.')
    if git(REPO, 'rev-parse', '--is-shallow-repository').strip() != b'false':
        raise ValueError('A full checkout is required to package the complete pinned history.')
    if git(REPO, 'rev-parse', f'{COMMIT}^{{commit}}').decode().strip() != COMMIT:
        raise ValueError('Pinned source commit is unavailable in this checkout.')
    manifest = (RELEASE_DIR / 'admin-source-manifest.json').read_bytes()
    if hashlib.sha256(manifest).hexdigest() != MANIFEST_SHA256:
        raise ValueError('Reviewed source manifest integrity check failed.')

    with tempfile.TemporaryDirectory(prefix='azdast-package-') as directory:
        temporary = Path(directory)
        objects = temporary / 'objects.git'
        package = temporary / 'package'
        package.mkdir()
        git(temporary, 'init', '--bare', '--object-format=sha1', '--initial-branch=release', str(objects))
        git(objects, 'fetch', '--no-tags', str(REPO), f'{COMMIT}:refs/heads/release')
        git(objects, 'bundle', 'create', str(package / 'source.bundle'), 'HEAD', 'refs/heads/release')
        git(objects, 'bundle', 'verify', str(package / 'source.bundle'))
        for name in ('install-release.sh', 'smoke-release.py', 'admin-source-manifest.json', 'README.md'):
            shutil.copyfile(RELEASE_DIR / name, package / name)
            (package / name).chmod(0o755 if name.endswith(('.sh', '.py')) else 0o644)
        names = sorted(path.name for path in package.iterdir())
        sums = ''.join(f'{hashlib.sha256((package / name).read_bytes()).hexdigest()}  {name}\n'
                       for name in names)
        (package / 'SHA256SUMS').write_text(sums)
        # Exclusive creation also protects against an output created during preparation.
        with tarfile.open(output, 'x:gz') as archive:
            for name in [*names, 'SHA256SUMS']:
                path = package / name
                info = archive.gettarinfo(str(path), arcname=name)
                info.uid = info.gid = 0
                info.uname = info.gname = 'root'
                with path.open('rb') as content:
                    archive.addfile(info, content)
    return output


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path, help='New .tar.gz path outside the checkout')
    args = parser.parse_args()
    try:
        output = build_package(args.output)
    except (ValueError, OSError, subprocess.CalledProcessError) as error:
        if isinstance(error, ValueError):
            parser.exit(1, f'{error}\n')
        parser.exit(1, 'Packaging failed; check the output directory, Git and complete local history.\n')
    print(f'Created {output}; source is pinned to {COMMIT}.')


if __name__ == '__main__':
    main()

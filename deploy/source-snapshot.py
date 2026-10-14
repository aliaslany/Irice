#!/usr/bin/env python3
"""Private deployment precondition: detect source/config edits during a build."""
import hashlib
import os
import sys
from pathlib import Path

digest = hashlib.sha256()
root = Path(sys.argv[1])
skip_dirs = {'.git', '.next', 'node_modules', 'var', '__pycache__'}
skip_files = {'next-env.d.ts', 'tsconfig.tsbuildinfo'}
for directory, folders, files in os.walk(root, followlinks=False):
    folders[:] = sorted(folder for folder in folders if folder not in skip_dirs)
    for filename in sorted(files):
        if filename in skip_files or filename.endswith('.log'):
            continue
        path = Path(directory) / filename
        digest.update(str(path.relative_to(root)).encode())
        digest.update(b'\0')
        if path.is_symlink():
            digest.update(os.readlink(path).encode())
        else:
            with path.open('rb') as stream:
                while chunk := stream.read(1024 * 1024):
                    digest.update(chunk)
        digest.update(b'\0')
# The environment can change independently of the app's working tree.
digest.update(Path(sys.argv[2]).read_bytes())
print(digest.hexdigest())

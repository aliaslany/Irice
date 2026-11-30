#!/usr/bin/env bash
# Single-SSH-connection deployment script for Irice updates:
# 1. Packages all updated files + remote_apply.sh as tar.gz
# 2. Streams directly over SSH stdin to extract & execute remote_apply.sh
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd -- "$SCRIPT_DIR/.." && pwd)"

echo "=== [1/2] Packaging & streaming updated files to VPS via single SSH session ==="
COPYFILE_DISABLE=1 tar -C "$REPO_DIR" --exclude='._*' --exclude='.DS_Store' -czf - \
  package.json \
  pnpm-lock.yaml \
  next.config.ts \
  drizzle \
  deploy \
  scripts \
  src | ssh -o BatchMode=yes -o ConnectTimeout=20 -o ServerAliveInterval=15 -o ServerAliveCountMax=6 myvps "tar -xzf - -C /opt/irice/app && bash /opt/irice/app/deploy/remote_apply.sh"

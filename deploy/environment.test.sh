#!/usr/bin/env bash
# Uses only a temporary directory: no root, database, apt or systemd commands.
set -euo pipefail
script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
source "$script_dir/environment.sh"
test_dir="$(mktemp -d)"
trap 'rm -rf "$test_dir"' EXIT

env_path="$test_dir/existing environment.env"
cat > "$env_path" <<'EOF'
DATABASE_URL="postgres://configured-user:configured-password@db.example.test/shop"
DIGIPAY_CLIENT_ID='merchant with spaces'
DIGIPAY_CLIENT_SECRET="quoted-$-literal-secret"
DIGIPAY_PASSWORD='$(this-is-not-a-shell-command)'
MELIPAYAMAK_PASSWORD="configured password with spaces"
SITE_URL=https://configured.example.test
EOF
cp "$env_path" "$test_dir/before.env"
write_initial_irice_env "$env_path" \
  postgres://replacement.invalid/new replacement-session replacement-admin https://replacement.invalid
cmp "$test_dir/before.env" "$env_path"

new_env_path="$test_dir/new.env"
write_initial_irice_env "$new_env_path" \
  postgres://local-test/db initial-session initial-admin https://initial.example.test
test "$(stat -c '%a' "$new_env_path")" = 600
grep -qx 'DATABASE_URL=postgres://local-test/db' "$new_env_path"
grep -qx 'ALLOW_FAKE_PAYMENTS=false' "$new_env_path"
grep -qx 'ALLOW_DEV_OTP_PEEK=false' "$new_env_path"
cp "$new_env_path" "$test_dir/new-before.env"
write_initial_irice_env "$new_env_path" \
  postgres://replacement.invalid/new other-session other-admin https://replacement.invalid
cmp "$test_dir/new-before.env" "$new_env_path"

# Stub systemd: failed updates restore only a timer that was already active.
systemctl() {
  printf '%s\n' "$*" >> "$test_dir/systemctl.log"
  if [ "$1" = is-active ]; then return "${test_timer_active_status:-1}"; fi
}
test_timer_active_status=0
pause_irice_expiry
restore_irice_expiry_on_failure 1
grep -qx 'start irice-expiry.timer' "$test_dir/systemctl.log"
: > "$test_dir/systemctl.log"
restore_irice_expiry_on_failure 0
test ! -s "$test_dir/systemctl.log"
test_timer_active_status=3
pause_irice_expiry
restore_irice_expiry_on_failure 1
if grep -q '^start ' "$test_dir/systemctl.log"; then
  echo 'An inactive timer must not be enabled by failed deployment recovery.' >&2
  exit 1
fi

echo 'PASS: initial configuration is private; existing quoted gateway/SMS configuration remains unchanged.'
echo 'PASS: failed updates restore an already active expiry timer without enabling an inactive one.'

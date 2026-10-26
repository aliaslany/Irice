#!/usr/bin/env bash
# Source this helper from setup.sh; it never reads or evaluates an existing
# environment file. systemd remains responsible for parsing the file at runtime.

# Scheduled cleanup imports application source. Pause it while dependencies
# change, but restore an existing timer when an update aborts so abandoned
# unpaid orders do not retain stock indefinitely after a failed build.
pause_irice_expiry() {
  IRICE_EXPIRY_WAS_ACTIVE=false
  if systemctl is-active --quiet irice-expiry.timer; then
    IRICE_EXPIRY_WAS_ACTIVE=true
  fi
  systemctl stop irice-expiry.timer irice-expiry.service 2>/dev/null || true
}

restore_irice_expiry_on_failure() {
  local deployment_status="$1"
  if [ "$deployment_status" -ne 0 ] && [ "${IRICE_EXPIRY_WAS_ACTIVE:-false}" = true ]; then
    if ! systemctl start irice-expiry.timer >/dev/null 2>&1; then
      echo "Failed to restore irice-expiry.timer; inspect its systemd status." >&2
    fi
  fi
}

write_initial_irice_env() {
  local env_path="$1"
  if [ -e "$env_path" ] || [ -L "$env_path" ]; then
    return 0
  fi
  local initial_database_url="$2"
  local initial_session_secret="$3"
  local initial_admin_token="$4"
  local initial_site_url="$5"

  # Refuse a race with another setup process rather than replacing its file.
  (
    set -o noclobber
    umask 077
    cat > "$env_path" <<EOF
# Generated on initial setup. Existing configuration is preserved on redeploy.
NODE_ENV=production
DATABASE_URL=${initial_database_url}
SESSION_SECRET=${initial_session_secret}
ADMIN_TOKEN=${initial_admin_token}
SITE_URL=${initial_site_url}
ALLOW_DEV_OTP_PEEK=false
ALLOW_FAKE_PAYMENTS=false

# Configure real gateway and SMS credentials before accepting real orders.
# ZARINPAL_MERCHANT_ID=
# ZARINPAL_SANDBOX=false
# DIGIPAY_CLIENT_ID=
# DIGIPAY_CLIENT_SECRET=
# DIGIPAY_USERNAME=
# DIGIPAY_PASSWORD=
# KAVENEGAR_API_KEY=

# Optional overrides for the supplied eNamad seal; replace both together.
# ENAMAD_ID=
# ENAMAD_CODE=
EOF
  )
}

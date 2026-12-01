#!/usr/bin/env bash
#
# Installs and configures Postfix (SMTP/SMTPS/Submission), Dovecot (IMAP/POP3/LMTP),
# and OpenDKIM on Ubuntu 24.04 for corporate @azdast.ir mailboxes backed directly by
# the existing PostgreSQL table `admin_mailboxes` in `irice_prod`.
#
# Prerequisites before running on the VPS:
#   1. DNS A record: mail.azdast.ir -> VPS IP (e.g. 85.198.53.63), DNS Only (unproxied)
#   2. DNS MX record: @ -> mail.azdast.ir (priority 10)
#   3. Firewall / cloud provider allows inbound TCP ports 25, 465, 587, 993, 995 (and 80/443)
#
# Usage (as root on VPS):
#   DOMAIN=azdast.ir MAIL_HOST=mail.azdast.ir bash deploy/setup-mail.sh
set -euo pipefail

DOMAIN="${DOMAIN:-azdast.ir}"
MAIL_HOST="${MAIL_HOST:-mail.${DOMAIN}}"
ENV_FILE="${ENV_FILE:-/etc/irice/irice.env}"

if [ "$(id -u)" -ne 0 ]; then
  echo "Run this script as root." >&2
  exit 1
fi
if [ ! -f "$ENV_FILE" ]; then
  echo "$ENV_FILE not found — run deploy/setup.sh first." >&2
  exit 1
fi

set -a
# shellcheck source=/dev/null
source "$ENV_FILE"
set +a

if [ -z "${DATABASE_URL:-}" ]; then
  echo "DATABASE_URL missing in $ENV_FILE" >&2
  exit 1
fi

# Parse user, password, host, dbname safely from DATABASE_URL
PG_INFO=$(python3 - <<'PY'
import os
from urllib.parse import urlparse, unquote
u = urlparse(os.environ["DATABASE_URL"])
print(unquote(u.username or "irice"))
print(unquote(u.password or ""))
print(u.hostname or "127.0.0.1")
print(u.path.lstrip("/") or "irice_prod")
PY
)
DB_USER=$(echo "$PG_INFO" | sed -n '1p')
DB_PASS=$(echo "$PG_INFO" | sed -n '2p')
DB_HOST=$(echo "$PG_INFO" | sed -n '3p')
DB_NAME=$(echo "$PG_INFO" | sed -n '4p')

echo "==> [1/6] Installing Postfix, Dovecot, OpenDKIM, Certbot"
DEBIAN_FRONTEND=noninteractive apt-get update -qq
echo "postfix postfix/mailname string ${MAIL_HOST}" | debconf-set-selections
echo "postfix postfix/main_mailer_type string 'Internet Site'" | debconf-set-selections
DEBIAN_FRONTEND=noninteractive apt-get install -y -qq \
  postfix postfix-pgsql dovecot-core dovecot-imapd dovecot-pop3d dovecot-lmtpd dovecot-pgsql \
  opendkim opendkim-tools certbot

echo "==> [2/6] Creating virtual mailbox UNIX user (vmail:5000)"
groupadd -g 5000 vmail 2>/dev/null || true
id -u vmail >/dev/null 2>&1 || useradd -g vmail -u 5000 vmail -d /var/mail/vhosts -m -s /usr/sbin/nologin
mkdir -p "/var/mail/vhosts/${DOMAIN}"
chown -R vmail:vmail /var/mail/vhosts
chmod -R 770 /var/mail/vhosts

echo "==> [3/6] Obtaining/verifying TLS certificate for ${MAIL_HOST}"
CERT_FILE="/etc/letsencrypt/live/${MAIL_HOST}/fullchain.pem"
KEY_FILE="/etc/letsencrypt/live/${MAIL_HOST}/privkey.pem"
if [ ! -f "$CERT_FILE" ]; then
  # Issue cert for mail host with pre/post/deploy hooks saved in certbot renewal config
  certbot certonly --standalone -d "${MAIL_HOST}" --non-interactive --agree-tos -m "admin@${DOMAIN}" \
    --pre-hook "systemctl stop caddy || true" \
    --post-hook "systemctl start caddy || true" \
    --deploy-hook "systemctl reload postfix dovecot || true" || true
  systemctl start caddy || true
fi
if [ ! -f "$CERT_FILE" ]; then
  echo "WARNING: Let's Encrypt cert for ${MAIL_HOST} could not be issued yet (check DNS A record). Using fallback snakeoil TLS temporarily."
  CERT_FILE="/etc/ssl/certs/ssl-cert-snakeoil.pem"
  KEY_FILE="/etc/ssl/private/ssl-cert-snakeoil.key"
fi

echo "==> [4/6] Configuring Dovecot (IMAP 993, POP3 995, LMTP, SASL -> PostgreSQL admin_mailboxes)"
cat >/etc/dovecot/dovecot-sql.conf.ext <<EOF
driver = pgsql
connect = host=${DB_HOST} dbname=${DB_NAME} user=${DB_USER} password=${DB_PASS}
default_pass_scheme = SSHA256
password_query = SELECT address AS user, password_crypt AS password FROM admin_mailboxes WHERE address = lower('%u') AND is_active = true;
user_query = SELECT '/var/mail/vhosts/%d/%n' AS home, 'maildir:/var/mail/vhosts/%d/%n' AS mail, 5000 AS uid, 5000 AS gid FROM admin_mailboxes WHERE address = lower('%u') AND is_active = true;
EOF
chown root:dovecot /etc/dovecot/dovecot-sql.conf.ext
chmod 640 /etc/dovecot/dovecot-sql.conf.ext

cat >/etc/dovecot/conf.d/99-irice-mail.conf <<EOF
protocols = imap pop3 lmtp
mail_location = maildir:/var/mail/vhosts/%d/%n
mail_privileged_group = vmail

ssl = required
ssl_cert = <${CERT_FILE}
ssl_key = <${KEY_FILE}
ssl_min_protocol = TLSv1.2

disable_plaintext_auth = yes
auth_mechanisms = plain login

passdb {
  driver = sql
  args = /etc/dovecot/dovecot-sql.conf.ext
}
userdb {
  driver = sql
  args = /etc/dovecot/dovecot-sql.conf.ext
}

namespace inbox {
  inbox = yes
  mailbox Sent {
    auto = subscribe
    special_use = \Sent
  }
  mailbox Trash {
    auto = subscribe
    special_use = \Trash
  }
  mailbox Drafts {
    auto = subscribe
    special_use = \Drafts
  }
}

service lmtp {
  unix_listener /var/spool/postfix/private/dovecot-lmtp {
    mode = 0600
    user = postfix
    group = postfix
  }
}

service auth {
  unix_listener /var/spool/postfix/private/auth {
    mode = 0666
    user = postfix
    group = postfix
  }
}
EOF

echo "==> [5/6] Configuring OpenDKIM and Postfix (SMTP 25, SMTPS 465, Submission 587)"
mkdir -p "/etc/opendkim/keys/${DOMAIN}"
if [ ! -f "/etc/opendkim/keys/${DOMAIN}/mail.private" ]; then
  opendkim-genkey -b 2048 -d "${DOMAIN}" -D "/etc/opendkim/keys/${DOMAIN}" -s mail -v
  chown -R opendkim:opendkim /etc/opendkim
fi

cat >/etc/opendkim/key.table <<EOF
mail._domainkey.${DOMAIN} ${DOMAIN}:mail:/etc/opendkim/keys/${DOMAIN}/mail.private
EOF
cat >/etc/opendkim/signing.table <<EOF
*@${DOMAIN} mail._domainkey.${DOMAIN}
EOF
cat >/etc/opendkim/trusted.hosts <<EOF
127.0.0.1
localhost
${DOMAIN}
${MAIL_HOST}
EOF

sed -i -E '/^(Socket|Domain|Selector|KeyTable|SigningTable|ExternalIgnoreList|InternalHosts|Mode|SubDomains)[[:space:]]/d' /etc/opendkim.conf
cat >>/etc/opendkim.conf <<EOF
Mode sv
SubDomains no
Domain ${DOMAIN}
Selector mail
KeyTable /etc/opendkim/key.table
SigningTable refile:/etc/opendkim/signing.table
ExternalIgnoreList refile:/etc/opendkim/trusted.hosts
InternalHosts refile:/etc/opendkim/trusted.hosts
Socket inet:8891@127.0.0.1
EOF

cat >/etc/postfix/pgsql-virtual-mailbox-maps.cf <<EOF
user = ${DB_USER}
password = ${DB_PASS}
hosts = ${DB_HOST}
dbname = ${DB_NAME}
query = SELECT '%d/%u/' FROM admin_mailboxes WHERE address = lower('%s') AND is_active = true
EOF
chown root:postfix /etc/postfix/pgsql-virtual-mailbox-maps.cf
chmod 640 /etc/postfix/pgsql-virtual-mailbox-maps.cf

postconf -e "myhostname = ${MAIL_HOST}"
postconf -e "mydomain = ${DOMAIN}"
postconf -e "myorigin = ${DOMAIN}"
postconf -e "mydestination = \$myhostname, localhost.\$mydomain, localhost"
postconf -e "inet_interfaces = all"
postconf -e "inet_protocols = ipv4"
postconf -e "virtual_mailbox_domains = ${DOMAIN}"
postconf -e "virtual_mailbox_maps = proxy:pgsql:/etc/postfix/pgsql-virtual-mailbox-maps.cf"
postconf -e "virtual_transport = lmtp:unix:private/dovecot-lmtp"
postconf -e "smtpd_tls_cert_file = ${CERT_FILE}"
postconf -e "smtpd_tls_key_file = ${KEY_FILE}"
postconf -e "smtpd_tls_security_level = may"
postconf -e "smtpd_tls_auth_only = yes"
postconf -e "smtp_tls_security_level = may"
postconf -e "smtpd_sasl_type = dovecot"
postconf -e "smtpd_sasl_path = private/auth"
postconf -e "smtpd_sasl_auth_enable = yes"
postconf -e "broken_sasl_auth_clients = yes"
postconf -e "smtpd_recipient_restrictions = permit_sasl_authenticated, permit_mynetworks, reject_unauth_destination"
postconf -e "milter_default_action = accept"
postconf -e "milter_protocol = 6"
postconf -e "smtpd_milters = inet:127.0.0.1:8891"
postconf -e "non_smtpd_milters = inet:127.0.0.1:8891"

# Ensure submission (587) & smtps (465) are enabled cleanly in master.cf
postconf -M submission/inet="submission inet n - y - - smtpd -o syslog_name=postfix/submission -o smtpd_tls_security_level=encrypt -o smtpd_sasl_auth_enable=yes -o smtpd_client_restrictions=permit_sasl_authenticated,reject -o smtpd_recipient_restrictions=permit_sasl_authenticated,reject -o milter_macro_daemon_name=ORIGINATING"
postconf -M smtps/inet="smtps inet n - y - - smtpd -o syslog_name=postfix/smtps -o smtpd_tls_wrappermode=yes -o smtpd_sasl_auth_enable=yes -o smtpd_client_restrictions=permit_sasl_authenticated,reject -o smtpd_recipient_restrictions=permit_sasl_authenticated,reject -o milter_macro_daemon_name=ORIGINATING"

echo "==> [6/6] Updating environment variables, firewall ports & starting services"
grep -q "^MAIL_DOMAIN=" "$ENV_FILE" || echo "MAIL_DOMAIN=${DOMAIN}" >> "$ENV_FILE"
grep -q "^MAIL_PUBLIC_HOST=" "$ENV_FILE" || echo "MAIL_PUBLIC_HOST=${MAIL_HOST}" >> "$ENV_FILE"
grep -q "^MAIL_IMAP_HOST=" "$ENV_FILE" || echo "MAIL_IMAP_HOST=127.0.0.1" >> "$ENV_FILE"
grep -q "^MAIL_IMAP_PORT=" "$ENV_FILE" || echo "MAIL_IMAP_PORT=993" >> "$ENV_FILE"
grep -q "^MAIL_IMAP_SECURE=" "$ENV_FILE" || echo "MAIL_IMAP_SECURE=true" >> "$ENV_FILE"
grep -q "^MAIL_SMTP_HOST=" "$ENV_FILE" || echo "MAIL_SMTP_HOST=127.0.0.1" >> "$ENV_FILE"
grep -q "^MAIL_SMTP_PORT=" "$ENV_FILE" || echo "MAIL_SMTP_PORT=465" >> "$ENV_FILE"
grep -q "^MAIL_SMTP_SECURE=" "$ENV_FILE" || echo "MAIL_SMTP_SECURE=true" >> "$ENV_FILE"

if command -v ufw >/dev/null; then
  ufw allow 25/tcp || true
  ufw allow 465/tcp || true
  ufw allow 587/tcp || true
  ufw allow 993/tcp || true
  ufw allow 995/tcp || true
fi

systemctl enable --now opendkim dovecot postfix
systemctl restart opendkim
sleep 1
systemctl restart dovecot
sleep 1
systemctl restart postfix
systemctl restart irice.service || true

echo ""
echo "================================================================="
echo " Mail server installed for ${DOMAIN} (${MAIL_HOST})!"
echo " Add this DKIM TXT record at mail._domainkey.${DOMAIN}:"
cat "/etc/opendkim/keys/${DOMAIN}/mail.txt" || true
echo "================================================================="

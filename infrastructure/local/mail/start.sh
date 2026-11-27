#!/bin/bash
set -euo pipefail
umask 027

case "${LAB_MAIL_DB:-}" in
  mariadb|mariadb2) ;;
  *) exit 1 ;;
esac
for secret in "${LAB_POSTFIX_PASSWORD:-}" "${LAB_DOVECOT_PASSWORD:-}"; do
  [[ "$secret" =~ ^[0-9a-f]{48}$ ]] || exit 1
done

map_config() {
  local name=$1 query=$2 path="/etc/postfix/lab-$1.cf"
  cat > "$path" <<CONFIG
hosts = inet:${LAB_MAIL_DB}:3306
user = lab_postfix
password = ${LAB_POSTFIX_PASSWORD}
dbname = mailserver
query = ${query}
CONFIG
  chown root:postfix "$path"
  chmod 0640 "$path"
}
map_config domains "SELECT name FROM virtual_domains WHERE name = '%s'"
map_config users "SELECT email FROM virtual_users WHERE email = '%s' AND active = 1"
map_config aliases "SELECT destination FROM virtual_aliases WHERE source = '%s'"

install -m 0600 /dev/null /etc/dovecot/lab-sql.conf
cat > /etc/dovecot/lab-sql.conf <<CONFIG
sql_driver = mysql
mysql ${LAB_MAIL_DB} {
  user = lab_dovecot
  password = ${LAB_DOVECOT_PASSWORD}
  dbname = mailserver
}
passdb sql {
  default_password_scheme = BLF-CRYPT
  query = SELECT email AS user, password FROM virtual_users WHERE email = '%{user}' AND active = 1
}
userdb sql {
  query = SELECT email AS user FROM virtual_users WHERE email = '%{user}' AND active = 1
}
CONFIG

chown vmail:vmail /var/vmail
setfacl -m 'u:65532:rx,d:u:65532:rx,d:g::---,d:o::---' /var/vmail
install -d -m 0700 -o postfix -g root /var/spool/postfix/private
postfix check
if ! doveconf -n >/dev/null 2>&1; then
  echo 'Configuração Dovecot inválida no contêiner do laboratório.' >&2
  exit 1
fi

dovecot -F &
dovecot_pid=$!
postfix start-fg &
postfix_pid=$!
trap 'kill -TERM "$dovecot_pid" "$postfix_pid" 2>/dev/null || :; wait || :' EXIT
trap 'exit 0' INT TERM
wait -n "$dovecot_pid" "$postfix_pid"
exit 1

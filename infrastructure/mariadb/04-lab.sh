#!/bin/sh
(
set -eu

if [ "${POSTGRID_LAB:-}" != 1 ]; then
  exit 0
fi

check_password() {
  case "$1" in ''|*[!0-9a-f]*) exit 1 ;; esac
  [ "${#1}" -eq 48 ]
}
check_password "$MAIL_WRITER_PASSWORD"
check_password "$LAB_POSTFIX_PASSWORD"
check_password "$LAB_DOVECOT_PASSWORD"
export MYSQL_PWD="$MARIADB_ROOT_PASSWORD"

initialize_lab() {
  mariadb --protocol=socket -uroot < /opt/postgrid/write-plane.sql
  mariadb --protocol=socket -uroot <<SQL
GRANT SELECT (id, domain_id, source, destination) ON mailserver.virtual_aliases TO 'postgrid_reader'@'%';
GRANT SELECT ON postgrid_agent.operation_receipt TO 'postgrid_reader'@'%';

CREATE USER 'postgrid_writer'@'%' IDENTIFIED BY '${MAIL_WRITER_PASSWORD}';
GRANT SELECT (id, name) ON mailserver.virtual_domains TO 'postgrid_writer'@'%';
GRANT SELECT (id, domain_id, email, active), INSERT (domain_id, email, password, active), UPDATE (password, active)
  ON mailserver.virtual_users TO 'postgrid_writer'@'%';
GRANT SELECT (id, domain_id, source, destination), INSERT (domain_id, source, destination),
  UPDATE (source, destination), DELETE ON mailserver.virtual_aliases TO 'postgrid_writer'@'%';
GRANT SELECT ON postgrid_agent.operation_guard TO 'postgrid_writer'@'%';
GRANT SELECT, INSERT ON postgrid_agent.operation_receipt TO 'postgrid_writer'@'%';

CREATE USER 'lab_postfix'@'%' IDENTIFIED BY '${LAB_POSTFIX_PASSWORD}';
GRANT SELECT (name) ON mailserver.virtual_domains TO 'lab_postfix'@'%';
GRANT SELECT (email, active) ON mailserver.virtual_users TO 'lab_postfix'@'%';
GRANT SELECT (source, destination) ON mailserver.virtual_aliases TO 'lab_postfix'@'%';

CREATE USER 'lab_dovecot'@'%' IDENTIFIED BY '${LAB_DOVECOT_PASSWORD}';
GRANT SELECT (email, password, active) ON mailserver.virtual_users TO 'lab_dovecot'@'%';
SQL
}

seed_passwords() {
  case "$LAB_SERVER" in
    a)
      mailbox=contato@aroeira.test
      sha512=$(printf '%s\n' "$LAB_MAIL_SHA512_PASSWORD" | openssl passwd -6 -stdin)
      legacy=$(printf '%s\n' "$LAB_MAIL_CRYPT_PASSWORD" | htpasswd -nid fixture)
      mariadb --protocol=socket -uroot <<SQL
UPDATE mailserver.virtual_users SET password = '{SHA512-CRYPT}${sha512}' WHERE email = 'financeiro@aroeira.test';
UPDATE mailserver.virtual_users SET password = '{CRYPT}${legacy#*:}' WHERE email = 'cobranca@contas.aroeira.test';
SQL
      ;;
    b)
      mailbox=contato@oficinas.aroeira.test
      ;;
    *) exit 1 ;;
  esac
  bcrypt=$(printf '%s\n' "$LAB_MAIL_CONTACT_PASSWORD" | htpasswd -niB -C 12 fixture)
  mariadb --protocol=socket -uroot <<SQL
UPDATE mailserver.virtual_users SET password = '{BLF-CRYPT}${bcrypt#*:}' WHERE email = '${mailbox}';
SQL
}

# Keep passwords and generated hashes out of SQL-client error output.
trap 'if [ "$?" -ne 0 ]; then printf "%s\n" "Falha ao preparar as permissões e caixas fictícias do laboratório." >&2; fi' EXIT
initialize_lab 2>/dev/null
seed_passwords 2>/dev/null
)

#!/bin/sh
(
set -eu
case "${MAIL_READER_PASSWORD:-}" in
  ''|*[!0-9a-f]*) exit 1 ;;
esac
if [ "${#MAIL_READER_PASSWORD}" -ne 48 ]; then exit 1; fi
# This runs only during initialization of the fictitious database.
MYSQL_PWD="$MARIADB_ROOT_PASSWORD" mariadb --protocol=socket -uroot <<SQL
CREATE USER 'postgrid_reader'@'%' IDENTIFIED BY '${MAIL_READER_PASSWORD}';
GRANT SELECT (id, name) ON mailserver.virtual_domains TO 'postgrid_reader'@'%';
GRANT SELECT (id, domain_id, email, active) ON mailserver.virtual_users TO 'postgrid_reader'@'%';
GRANT SELECT (id, domain_id, source, destination) ON mailserver.virtual_aliases TO 'postgrid_reader'@'%';
SQL
)

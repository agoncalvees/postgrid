#!/usr/bin/env bash
set -euo pipefail
export LC_ALL=C
export PATH=/usr/sbin:/usr/bin:/sbin:/bin

db_socket=
db_user=
roundcube_root=
port=8443
while (( $# > 0 )); do
    case $1 in
        --db-socket) db_socket=${2:?Informe o caminho do socket local do MariaDB.} ;;
        --db-user) db_user=${2:?Informe a identidade com autenticação pelo socket.} ;;
        --roundcube-root) roundcube_root=${2:?Informe a raiz da instalação Roundcube.} ;;
        --port) port=${2:?Informe a porta privada do agente.} ;;
        *) printf '%s\n' 'Uso: bash preflight-agent.sh [--db-socket /socket] [--db-user usuario] [--roundcube-root /diretorio] [--port 8443]' >&2; exit 2 ;;
    esac
    shift 2
done
if [[ ! $port =~ ^[0-9]{1,5}$ ]] || ((10#$port < 1024 || 10#$port > 65535)); then
    printf '%s\n' 'A porta do agente precisa estar entre 1024 e 65535.' >&2
    exit 2
fi
port=$((10#$port))
if [[ -n $db_socket && ($db_socket != /* || ! -S $db_socket) ]]; then
    printf '%s\n' 'Forneça um caminho absoluto para um socket local existente.' >&2
    exit 2
fi

review=0
check() {
    local label=$1
    shift
    if "$@" >/dev/null 2>&1; then
        printf 'OK         %s\n' "$label"
    else
        printf 'REVISAR    %s\n' "$label"
        review=1
    fi
}

version() {
    local label=$1 expected=$2 value=$3
    if [[ $value =~ ^[[:digit:]]+(\.[[:digit:]]+){1,3}([.-][[:alnum:].+~-]+)?$ ]]; then
        printf '           %s %s\n' "$label" "$value"
    fi
    check "$label esperado ($expected)" version_matches "$value" "$expected"
}

version_matches() {
    [[ $1 == "$2" || $1 == "$2-"* || $1 == "$2+"* || $1 == "$2~"* ]]
}

postfix_value() {
    local actual
    actual=$(postconf -h "$1" 2>/dev/null) && [[ $actual == "$2" ]]
}

dovecot_value() {
    local actual
    actual=$(doveconf -h "$1" 2>/dev/null) && [[ $actual == "$2" ]]
}

all_commands_exist() {
    local tool
    for tool; do command -v "$tool" >/dev/null || return 1; done
}

check 'Linux AMD64' test "$(uname -s):$(uname -m)" = Linux:x86_64
check 'Debian 13 trixie' awk -F= '/^ID="?debian"?$/ { debian=1 } /^VERSION_ID="?13"?$/ { v=1 } /^VERSION_CODENAME="?trixie"?$/ { c=1 } END { exit !(debian && v && c) }' /etc/os-release
check 'systemd inicializado no host' test -d /run/systemd/system
check 'pacotes base do instalador (bash, coreutils, mawk, passwd, libc-bin e systemd)' all_commands_exist awk bash chown dirname getent id install mktemp mv od rm rmdir sha256sum systemctl tr uname useradd
check 'ferramentas de diagnóstico (openssl, timeout e ss)' all_commands_exist openssl timeout ss
check 'conta dedicada já existente ou disponível para criação' bash -c 'if getent passwd postgrid-agent >/dev/null; then [[ $(id -Gn postgrid-agent) == postgrid-agent ]]; else ! getent group postgrid-agent >/dev/null; fi'

cpu=$(getconf _NPROCESSORS_ONLN 2>/dev/null || true)
memory=$(awk '$1 == "MemAvailable:" { print $2 }' /proc/meminfo 2>/dev/null || true)
disk=$(df -Pk /usr/local 2>/dev/null | awk 'NR == 2 { print $4 }' || true)
vmail_disk=$(df -Pk /var/vmail 2>/dev/null | awk 'NR == 2 { print $4 }' || true)
[[ $cpu =~ ^[0-9]+$ ]] && printf '           CPUs lógicas disponíveis %s\n' "$cpu"
[[ $memory =~ ^[0-9]+$ ]] && printf '           Memória disponível %s KiB\n' "$memory"
[[ $disk =~ ^[0-9]+$ ]] && printf '           Espaço livre em /usr/local %s KiB\n' "$disk"
[[ $vmail_disk =~ ^[0-9]+$ ]] && printf '           Espaço livre no volume Maildir %s KiB\n' "$vmail_disk"
check 'ponto de montagem Maildir disponível' test -d /var/vmail
listeners=$(ss -H -ltn "sport = :$port" 2>/dev/null) && check "porta TCP $port livre para a primeira instalação" test -z "$listeners" || {
    printf 'REVISAR    colete a disponibilidade da porta TCP %s\n' "$port"
    review=1
}

postfix_version=$(postconf -h mail_version 2>/dev/null || true)
dovecot_version=$(dovecot --version 2>/dev/null || true)
version 'Postfix' 3.10.13 "$postfix_version"
version 'Dovecot' 2.4.1 "${dovecot_version%% *}"
roundcube_version=$(dpkg-query -W -f='${Version}' roundcube-core 2>/dev/null || true)
if [[ -n $roundcube_root ]]; then
    roundcube_version=$(sed -nE "s/^[[:space:]]*define\('RCMAIL_VERSION',[[:space:]]*'([[:alnum:].-]+)'\);[[:space:]]*$/\1/p" \
        "$roundcube_root/program/include/iniset.php" 2>/dev/null || true)
fi
roundcube_version=${roundcube_version#*:}
roundcube_version=${roundcube_version%%+*}
roundcube_version=${roundcube_version%%~*}
version 'Roundcube' 1.6.20 "$roundcube_version"

check 'Postfix virtual_transport por LMTP no socket esperado' postfix_value virtual_transport lmtp:unix:private/dovecot-lmtp
check 'Postfix message_size_limit de 157286400 bytes' postfix_value message_size_limit 157286400
check 'Postfix mailbox_size_limit de 157286400 bytes' postfix_value mailbox_size_limit 157286400
check 'Dovecot esquema padrão BLF-CRYPT' dovecot_value default_password_scheme BLF-CRYPT
check 'Dovecot cache de autenticação desabilitado' dovecot_value auth_cache_size 0
check 'Dovecot usa Maildir' dovecot_value mail_driver maildir
check 'Dovecot UID vmail' dovecot_value mail_uid vmail
check 'Dovecot GID vmail' dovecot_value mail_gid vmail
check 'Dovecot caminho base esperado' dovecot_value mail_home '/var/vmail/%{user | domain}/%{user | username}'
check 'Dovecot Maildir relativo à conta' dovecot_value mail_path '~/Maildir'
check 'Dovecot quota de armazenamento ilimitada' dovecot_value quota_storage_size unlimited

db_options=()
if [[ -n $db_socket ]]; then db_options+=("--socket=$db_socket"); fi
if [[ -n $db_user ]]; then db_options+=("--user=$db_user"); fi
database() {
    env -u MYSQL_PWD timeout 10s mariadb --no-defaults --protocol=socket "${db_options[@]}" \
        --connect-timeout=3 --batch --skip-column-names --skip-reconnect "$@" 2>/dev/null
}

maria_version=$(database --execute='SELECT VERSION()' || true)
version 'MariaDB servidor' 11.8.6 "$maria_version"
if metadata=$(database <<'SQL'
SELECT 'tabelas InnoDB', IF(COUNT(*) = 3, 1, 0)
FROM information_schema.TABLES
WHERE TABLE_SCHEMA = 'mailserver' AND ENGINE = 'InnoDB'
  AND TABLE_NAME IN ('virtual_domains', 'virtual_users', 'virtual_aliases');

SELECT 'IDs inteiros com sinal e autoincremento', IF(COUNT(*) = 3, 1, 0)
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = 'mailserver' AND COLUMN_NAME = 'id' AND IS_NULLABLE = 'NO'
  AND DATA_TYPE = 'int' AND COLUMN_TYPE NOT LIKE '%unsigned%' AND EXTRA = 'auto_increment'
  AND TABLE_NAME IN ('virtual_domains', 'virtual_users', 'virtual_aliases');

SELECT 'colunas legadas e tipos', IF(COUNT(*) = 8, 1, 0)
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = 'mailserver' AND IS_NULLABLE = 'NO' AND (
  (TABLE_NAME = 'virtual_domains' AND COLUMN_NAME = 'name' AND DATA_TYPE = 'varchar' AND CHARACTER_MAXIMUM_LENGTH = 253) OR
  (TABLE_NAME IN ('virtual_users', 'virtual_aliases') AND COLUMN_NAME = 'domain_id' AND DATA_TYPE = 'int' AND COLUMN_TYPE NOT LIKE '%unsigned%') OR
  (TABLE_NAME = 'virtual_users' AND COLUMN_NAME = 'email' AND DATA_TYPE = 'varchar' AND CHARACTER_MAXIMUM_LENGTH = 254) OR
  (TABLE_NAME = 'virtual_users' AND COLUMN_NAME = 'password' AND DATA_TYPE = 'varchar' AND CHARACTER_MAXIMUM_LENGTH = 255) OR
  (TABLE_NAME = 'virtual_users' AND COLUMN_NAME = 'active' AND COLUMN_TYPE = 'tinyint(1)' AND COLUMN_DEFAULT = '1') OR
  (TABLE_NAME = 'virtual_aliases' AND COLUMN_NAME IN ('source', 'destination') AND DATA_TYPE = 'varchar' AND CHARACTER_MAXIMUM_LENGTH = 254)
);

SELECT 'chaves primárias e unicidade de domínio e conta', IF(COUNT(*) = 5, 1, 0)
FROM (
  SELECT DISTINCT TABLE_NAME, MIN(COLUMN_NAME) AS FIELD, INDEX_NAME = 'PRIMARY' AS IS_PRIMARY
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = 'mailserver' AND NON_UNIQUE = 0
    AND TABLE_NAME IN ('virtual_domains', 'virtual_users', 'virtual_aliases')
  GROUP BY TABLE_NAME, INDEX_NAME
  HAVING COUNT(*) = 1 AND COUNT(SUB_PART) = 0
) AS single_column
WHERE (IS_PRIMARY AND FIELD = 'id')
   OR (TABLE_NAME = 'virtual_domains' AND FIELD = 'name')
   OR (TABLE_NAME = 'virtual_users' AND FIELD = 'email');

SELECT 'índice na origem do alias', IF(COUNT(*) >= 1, 1, 0)
FROM information_schema.STATISTICS
WHERE TABLE_SCHEMA = 'mailserver' AND TABLE_NAME = 'virtual_aliases' AND COLUMN_NAME = 'source'
  AND SEQ_IN_INDEX = 1 AND SUB_PART IS NULL;

SELECT 'chaves estrangeiras para domínio', IF(COUNT(DISTINCT TABLE_NAME) = 2, 1, 0)
FROM information_schema.KEY_COLUMN_USAGE
WHERE TABLE_SCHEMA = 'mailserver' AND TABLE_NAME IN ('virtual_users', 'virtual_aliases')
  AND COLUMN_NAME = 'domain_id' AND REFERENCED_TABLE_SCHEMA = 'mailserver'
  AND REFERENCED_TABLE_NAME = 'virtual_domains' AND REFERENCED_COLUMN_NAME = 'id';
SQL
); then
    while IFS=$'\t' read -r label result; do
        check "MariaDB $label" test "$result" = 1
    done <<<"$metadata"
else
    printf '%s\n' 'REVISAR    MariaDB sem acesso local aos metadados do legado'
    review=1
fi

printf '%s\n' 'Revisão presencial: confirme escopos, consultas Postfix/Dovecot, cache, firewall, DNS, certificado e acesso do painel.'
exit "$review"

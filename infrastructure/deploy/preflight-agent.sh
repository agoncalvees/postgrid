#!/usr/bin/env bash
set -euo pipefail
export LC_ALL=C
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)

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

# Dovecot 2.4 accepts default_password_scheme inside `passdb sql { }`. The
# global value read by `doveconf -h` does not reflect that block, so the
# effective scheme of every SQL passdb is derived from `doveconf -n`.
# Only passdb names and schemes leave the parser; the configuration is not printed.
dovecot_sql_passdb_schemes() {
    doveconf -n 2>/dev/null | awk -f "$script_dir/dovecot-passdb-scheme.awk"
}

sql_passdbs_use() {
    local expected=$1 schemes scheme
    schemes=$(dovecot_sql_passdb_schemes) || return 1
    [[ -n $schemes ]] || return 1
    while read -r _ scheme; do
        [[ $scheme == "$expected" ]] || return 1
    done <<<"$schemes"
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
passdb_count=$(dovecot_sql_passdb_schemes 2>/dev/null | awk 'END { print NR }' || true)
[[ $passdb_count =~ ^[0-9]+$ ]] && printf '           Dovecot passdb SQL encontrados %s\n' "$passdb_count"
check 'Dovecot passdb sql com esquema padrão BLF-CRYPT no próprio bloco ou herdado' sql_passdbs_use BLF-CRYPT
check 'Dovecot cache de autenticação desabilitado' dovecot_value auth_cache_size 0
check 'Dovecot usa Maildir' dovecot_value mail_driver maildir
check 'Dovecot UID vmail' dovecot_value mail_uid vmail
check 'Dovecot GID vmail' dovecot_value mail_gid vmail
check 'Dovecot caminho base esperado' dovecot_value mail_home '/var/vmail/%{user | domain}/%{user | username}'
# shellcheck disable=SC2088 # literal compared with the doveconf value, not a path to expand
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

SELECT 'IDs sem sinal com autoincremento (domínios INT, contas e aliases BIGINT)', IF(COUNT(*) = 3, 1, 0)
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = 'mailserver' AND COLUMN_NAME = 'id' AND IS_NULLABLE = 'NO'
  AND COLUMN_TYPE LIKE '%unsigned%' AND EXTRA LIKE '%auto_increment%' AND (
  (TABLE_NAME = 'virtual_domains' AND DATA_TYPE = 'int') OR
  (TABLE_NAME IN ('virtual_users', 'virtual_aliases') AND DATA_TYPE = 'bigint'));

SELECT 'domain_id INT UNSIGNED em contas e aliases', IF(COUNT(*) = 2, 1, 0)
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = 'mailserver' AND TABLE_NAME IN ('virtual_users', 'virtual_aliases')
  AND COLUMN_NAME = 'domain_id' AND DATA_TYPE = 'int' AND COLUMN_TYPE LIKE '%unsigned%';

SELECT 'colunas legadas e tamanhos (255, 320, 255, TINYINT(1), 320, 320)', IF(COUNT(*) = 6, 1, 0)
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = 'mailserver' AND (
  (TABLE_NAME = 'virtual_domains' AND COLUMN_NAME = 'name' AND DATA_TYPE = 'varchar' AND CHARACTER_MAXIMUM_LENGTH = 255) OR
  (TABLE_NAME = 'virtual_users' AND COLUMN_NAME = 'email' AND DATA_TYPE = 'varchar' AND CHARACTER_MAXIMUM_LENGTH = 320) OR
  (TABLE_NAME = 'virtual_users' AND COLUMN_NAME = 'password' AND DATA_TYPE = 'varchar' AND CHARACTER_MAXIMUM_LENGTH = 255) OR
  (TABLE_NAME = 'virtual_users' AND COLUMN_NAME = 'active' AND COLUMN_TYPE = 'tinyint(1)') OR
  (TABLE_NAME = 'virtual_aliases' AND COLUMN_NAME IN ('source', 'destination') AND DATA_TYPE = 'varchar' AND CHARACTER_MAXIMUM_LENGTH = 320)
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

SELECT 'unicidade composta (source, destination) dos aliases', IF(COUNT(*) >= 1, 1, 0)
FROM (
  SELECT INDEX_NAME
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = 'mailserver' AND TABLE_NAME = 'virtual_aliases' AND NON_UNIQUE = 0
  GROUP BY INDEX_NAME
  HAVING COUNT(*) = 2 AND COUNT(SUB_PART) = 0
     AND SUM(SEQ_IN_INDEX = 1 AND COLUMN_NAME = 'source') = 1
     AND SUM(SEQ_IN_INDEX = 2 AND COLUMN_NAME = 'destination') = 1
) AS composite;

SELECT 'índice com a origem do alias na primeira coluna', IF(COUNT(*) >= 1, 1, 0)
FROM information_schema.STATISTICS
WHERE TABLE_SCHEMA = 'mailserver' AND TABLE_NAME = 'virtual_aliases' AND COLUMN_NAME = 'source'
  AND SEQ_IN_INDEX = 1 AND SUB_PART IS NULL;

SELECT 'chaves estrangeiras para domínio', IF(COUNT(DISTINCT TABLE_NAME) = 2, 1, 0)
FROM information_schema.KEY_COLUMN_USAGE
WHERE TABLE_SCHEMA = 'mailserver' AND TABLE_NAME IN ('virtual_users', 'virtual_aliases')
  AND COLUMN_NAME = 'domain_id' AND REFERENCED_TABLE_SCHEMA = 'mailserver'
  AND REFERENCED_TABLE_NAME = 'virtual_domains' AND REFERENCED_COLUMN_NAME = 'id';

SELECT 'info:colunas usadas pelo agente que aceitam NULL', COUNT(*)
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = 'mailserver' AND IS_NULLABLE = 'YES' AND (
  (TABLE_NAME = 'virtual_domains' AND COLUMN_NAME = 'name') OR
  (TABLE_NAME = 'virtual_users' AND COLUMN_NAME IN ('domain_id', 'email', 'active')) OR
  (TABLE_NAME = 'virtual_aliases' AND COLUMN_NAME IN ('domain_id', 'source', 'destination')));

SELECT 'info:origens de alias com vários destinos', COUNT(*)
FROM (SELECT source FROM mailserver.virtual_aliases GROUP BY source HAVING COUNT(*) > 1) AS fanout;

SELECT 'info:IDs de conta ou alias acima de 2^53', COUNT(*)
FROM (SELECT id FROM mailserver.virtual_users WHERE id > 9007199254740991
      UNION ALL SELECT id FROM mailserver.virtual_aliases WHERE id > 9007199254740991) AS wide;

SELECT 'info:IDs de domínio acima de 2^31 - 1', COUNT(*)
FROM mailserver.virtual_domains WHERE id > 2147483647;
SQL
); then
    while IFS=$'\t' read -r label result; do
        if [[ $label == info:* ]]; then
            if [[ $result =~ ^[0-9]+$ ]]; then
                printf '           MariaDB %s: %s\n' "${label#info:}" "$result"
            fi
        else
            check "MariaDB $label" test "$result" = 1
        fi
    done <<<"$metadata"
else
    printf '%s\n' 'REVISAR    MariaDB sem acesso local aos metadados do legado'
    review=1
fi

printf '%s\n' 'Revisão presencial: confirme escopos, consultas Postfix/Dovecot, cache, firewall, DNS, certificado e acesso do painel.'
exit "$review"

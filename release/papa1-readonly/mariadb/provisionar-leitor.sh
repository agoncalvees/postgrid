#!/usr/bin/env bash
# Creates the Postgrid read-only MariaDB credential on the mail host and stores its
# DSN for the agent. Run by the DBA as root after instalar.sh, through the local
# administrative socket. The password is random, travels only through stdin and a
# 0600 file, and is never printed.
set -euo pipefail
export LC_ALL=C PATH=/usr/sbin:/usr/bin:/sbin:/bin
umask 077

socket=/run/mysqld/mysqld.sock
admin_user=
dsn_file=/etc/postgrid-agent/secrets/mail-read.dsn
while (( $# > 0 )); do
    case $1 in
        --socket) socket=${2:?Informe o socket do MariaDB.} ;;
        --admin-user) admin_user=${2:?Informe a identidade administrativa autenticada pelo socket.} ;;
        *) printf '%s\n' 'Uso: sudo bash provisionar-leitor.sh [--socket /run/mysqld/mysqld.sock] [--admin-user usuario]' >&2; exit 2 ;;
    esac
    shift 2
done

fail() { printf '%s\n' "$1" >&2; exit 1; }
[[ $EUID == 0 ]] || fail 'Execute como root, em sessão administrativa protegida.'
[[ $socket == /* && -S $socket && $socket != *[[:space:]\'\"\\]* ]] || fail 'Socket MariaDB inválido ou ausente.'
[[ -d /etc/postgrid-agent/secrets && ! -L /etc/postgrid-agent/secrets ]] || fail 'Execute instalar.sh antes de provisionar a credencial.'
[[ ! -e $dsn_file && ! -L $dsn_file ]] || fail "Já existe $dsn_file. Revogue a credencial anterior antes de criar outra."
command -v mariadb >/dev/null && command -v openssl >/dev/null || fail 'Dependências ausentes: mariadb-client e openssl.'

package_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)
template=$package_dir/sql/provisionar-leitor.sql
[[ -r $template ]] || fail 'Arquivo sql/provisionar-leitor.sql ausente.'

options=(--no-defaults --protocol=socket "--socket=$socket" --batch --skip-column-names)
if [[ -n $admin_user ]]; then options+=("--user=$admin_user"); fi
database() { env -u MYSQL_PWD MYSQL_HISTFILE=/dev/null mariadb "${options[@]}" "$@"; }

exists=$(database -e "SELECT COUNT(*) FROM mysql.global_priv WHERE User = 'postgrid_reader' AND Host = 'localhost'") ||
    fail 'Não foi possível consultar as contas pelo socket administrativo.'
[[ $exists == 0 ]] || fail "A conta 'postgrid_reader'@'localhost' já existe. Use sql/revogar-leitor.sql antes, se autorizado."

password=$(openssl rand -hex 24)
[[ $password =~ ^[0-9a-f]{48}$ ]] || fail 'Falha ao gerar a senha aleatória.'
staged=$(mktemp "$dsn_file.XXXXXXXX")
trap 'rm -f -- "$staged"; password=' EXIT
printf 'postgrid_reader:%s@unix(%s)/mailserver' "$password" "$socket" > "$staged"
chown root:root -- "$staged"
chmod 0600 -- "$staged"

# Keep SQL errors from echoing the statement that carries the password.
if ! sed "s/__SENHA__/$password/" "$template" | database 2>/dev/null; then
    fail 'O MariaDB recusou o provisionamento. Nenhum DSN foi gravado; confira com o DBA.'
fi
mv -fT -- "$staged" "$dsn_file"
password=
printf '%s\n' "Credencial 'postgrid_reader'@'localhost' criada com privilégios por coluna." \
    "DSN gravado em $dsn_file (root:root, 0600). Confira com: sudo mariadb < sql/verificar-leitor.sql"

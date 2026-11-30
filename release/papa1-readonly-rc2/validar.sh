#!/usr/bin/env bash
# Post-installation validation on Papa1. Read-only: changes nothing and never prints
# secrets. Exit code 0 only when every item is OK.
#
#   sudo bash validar.sh            after configuration, before or after starting
#   sudo bash validar.sh --running  also checks the active service and its socket
set -uo pipefail
export LC_ALL=C PATH=/usr/sbin:/usr/bin:/sbin:/bin

running=0
[[ ${1:-} == --running ]] && running=1
failures=0
check() {
    local label=$1; shift
    if "$@" >/dev/null 2>&1; then printf 'OK         %s\n' "$label"; else printf 'REVISAR    %s\n' "$label"; failures=$((failures + 1)); fi
}
[[ $EUID == 0 ]] || { printf '%s\n' 'Execute com sudo.' >&2; exit 2; }
package_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)
env_file=/etc/postgrid-agent/agent.env
secrets=/etc/postgrid-agent/secrets

same_file() { [[ -f $1 && -f $2 ]] && [[ $(sha256sum < "$1") == "$(sha256sum < "$2")" ]]; }
read_only_binary() { [[ $(runuser -u nobody -- /usr/local/libexec/postgrid-agent --version) == *'(read-only)' ]]; }
env_value() { awk -F= -v key="$1" '$1 == key { sub(/^[^=]*=/, ""); print; exit }' "$env_file"; }
no_write_settings() { ! grep -Eq '^[[:space:]]*(export[[:space:]]+)?(MAIL_WRITE_ENABLED|MAIL_WRITE_DSN_FILE|AGENT_MAIL_ROOT)=' "$env_file"; }
valid_scopes() { [[ $(env_value MAIL_DOMAIN_SCOPES) =~ ^[1-9][0-9]{0,9}:[a-z0-9.-]+(,[1-9][0-9]{0,9}:[a-z0-9.-]+)*$ ]]; }
valid_pin() { [[ $(env_value AGENT_CLIENT_PIN) =~ ^[0-9a-f]{64}$ ]]; }
protected() { [[ -f $1 && ! -L $1 && $(stat -c '%U:%G %a' "$1") == 'root:root 600' ]]; }
no_drop_ins() { ! compgen -G '/etc/systemd/system/postgrid-agent.service.d/*' >/dev/null; }
unit_property() { [[ $(systemctl show -P "$1" postgrid-agent.service) == "$2" ]]; }
agent_sockets() {
    local pid
    pid=$(systemctl show -P MainPID postgrid-agent.service)
    [[ $pid =~ ^[1-9][0-9]*$ ]] || return 1
    ss -H -ltnp | awk -v pid="pid=$pid," 'index($0, pid) { print $4 }'
}
only_loopback_8443() { [[ $(agent_sockets) == '127.0.0.1:8443' ]]; }
pin_matches_agent_cert() {
    local pin
    pin=$(openssl x509 -in "$secrets/agent.pem" -outform DER | openssl dgst -sha256 -r | cut -d ' ' -f 1)
    [[ $pin =~ ^[0-9a-f]{64}$ ]] && openssl verify -CAfile "$secrets/panel-ca.pem" -purpose sslserver "$secrets/agent.pem"
}

check 'binário instalado é a build somente leitura' read_only_binary
check 'unidade instalada idêntica à do pacote' same_file /etc/systemd/system/postgrid-agent.service "$package_dir/systemd/postgrid-agent.service"
check 'nenhum drop-in altera a unidade' no_drop_ins
check 'systemd-analyze verify sem erros' systemd-analyze verify /etc/systemd/system/postgrid-agent.service
check 'agent.env protegido (root:root 0600)' protected "$env_file"
check 'AGENT_LISTEN=127.0.0.1:8443' test "$(env_value AGENT_LISTEN)" = 127.0.0.1:8443
check 'sem configuração de escrita ou de coleta de armazenamento' no_write_settings
check 'MAIL_DOMAIN_SCOPES preenchido com pares id:nome' valid_scopes
check 'AGENT_CLIENT_PIN preenchido (SHA-256 hexadecimal)' valid_pin
for file in mail-read.dsn panel-ca.pem agent.pem agent-key.pem; do
    check "segredo $file protegido (root:root 0600)" protected "$secrets/$file"
done
check 'DSN usa a conta postgrid_reader pelo socket local' grep -Eq '^postgrid_reader:[0-9a-f]{48}@unix\(/[^)]+\)/mailserver$' "$secrets/mail-read.dsn"
check 'certificado do agente emitido pela CA instalada' pin_matches_agent_cert
check 'nenhuma chave da CA no host' test ! -e "$secrets/ca-key.pem"
deny_all() { local value; value=$(systemctl show -P IPAddressDeny postgrid-agent.service); [[ $value == *0.0.0.0/0* && $value == *::/0* ]]; }
check 'unidade com IPAddressDeny=any' deny_all
check 'unidade executa como postgrid-agent' unit_property User postgrid-agent
check 'unidade com NoNewPrivileges' unit_property NoNewPrivileges yes

if ((running)); then
    check 'serviço ativo' systemctl is-active --quiet postgrid-agent.service
    check 'agente escuta somente em 127.0.0.1:8443' only_loopback_8443
    check 'log de início informa escrita e coleta desligadas' bash -c \
        "journalctl -u postgrid-agent.service -b --no-pager -o cat | grep -F '(read-only) listening on 127.0.0.1:8443' | tail -n 1 | grep -qF 'writes false, storage false'"
fi

if ((failures)); then printf '%s\n' "$failures item(ns) para revisar."; exit 1; fi
printf '%s\n' 'Validação local concluída sem pendências.'

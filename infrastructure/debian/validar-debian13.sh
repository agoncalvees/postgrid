#!/usr/bin/env bash
# Validates the Papa1 read-only package on a DISPOSABLE Debian 13 with systemd
# (WSL2 distro or VM). Never run it on Papa1: it creates fictitious MariaDB data.
#
#   bash validar-debian13.sh PACOTE_DIR REPO_DIR [EVIDENCIAS_DIR]
#
# Follows the package README in order and records the outcome of every gate.
set -uo pipefail
export LC_ALL=C.UTF-8 PATH=/usr/sbin:/usr/bin:/sbin:/bin

package=${1:?Informe o diretório do pacote extraído}
repo=${2:?Informe o diretório do repositório (fixtures)}
evidence=${3:-/root/evidencias-debian13}
operator=/root/operador
install -d -m 0700 "$evidence" "$operator"
exec > >(tee "$evidence/execucao.log") 2>&1

failures=0
gate() {
    local label=$1; shift
    if "$@" >"$evidence/gate.tmp" 2>&1; then printf 'APROVADO   %s\n' "$label"
    else printf 'REPROVADO  %s\n' "$label"; sed 's/^/           | /' "$evidence/gate.tmp" | tail -n 15; failures=$((failures + 1)); fi
}
expect_fail() { ! "$@"; }
section() { printf '\n== %s\n' "$1"; }

[[ $EUID == 0 ]] || { echo 'Execute como root na distro descartável.' >&2; exit 2; }
grep -q '^VERSION_CODENAME=trixie' /etc/os-release || { echo 'Requer Debian 13 trixie.' >&2; exit 2; }
grep -qi 'papa1' /etc/hostname && { echo 'Recusado: este host parece ser o Papa1.' >&2; exit 2; }

section 'Limpeza de ensaio anterior (somente na distro descartável)'
systemctl disable --now postgrid-agent.service >/dev/null 2>&1
rm -rf /etc/systemd/system/postgrid-agent.service /etc/systemd/system/postgrid-agent.service.d /usr/local/libexec/postgrid-agent \
    /etc/postgrid-agent /var/lib/postgrid-agent /usr/local/share/postgrid-agent /var/vmail
systemctl daemon-reload; systemctl reset-failed postgrid-agent.service >/dev/null 2>&1
pkill -u postgrid-tunnel >/dev/null 2>&1; sleep 1
userdel postgrid-agent >/dev/null 2>&1; userdel --remove postgrid-tunnel >/dev/null 2>&1
echo 'estado anterior removido'

section 'Ambiente'
cat /etc/os-release | grep -E '^(PRETTY_NAME|VERSION_ID)='
uname -srm
systemctl --version | head -n 1
printf 'systemd: %s\n' "$(systemctl is-system-running 2>&1)"
mariadb --version
gate 'systemd é o PID 1' test "$(ps -p 1 -o comm=)" = systemd

section 'shellcheck'
for script in "$package"/instalar.sh "$package"/rollback.sh "$package"/validar.sh "$package"/mariadb/provisionar-leitor.sh \
              "$package"/pki/gerar-certificados.sh "$package"/preflight/preflight-agent.sh; do
    gate "shellcheck ${script#"$package"/}" shellcheck -x -S warning "$script"
done

section 'MariaDB fictício com o schema real (dados do servidor B do laboratório)'
systemctl enable --now mariadb >/dev/null 2>&1
gate 'MariaDB ativo pelo socket /run/mysqld/mysqld.sock' test -S /run/mysqld/mysqld.sock
mariadb -e 'DROP DATABASE IF EXISTS mailserver' 2>/dev/null
gate 'schema real carregado' bash -c "mariadb < '$repo/infrastructure/mariadb/01-schema.sql' && mariadb < '$repo/infrastructure/local/mail/fixtures-b.sql'"
mariadb -e "DROP USER IF EXISTS 'postgrid_reader'@'localhost'" 2>/dev/null

section 'Etapa 0: integridade do pacote'
gate 'SHA256SUMS confere' bash -c "cd '$package' && sha256sum --check --strict --quiet SHA256SUMS"
binary_hash=$(awk '$2 == "bin/postgrid-agent" { print $1 }' "$package/SHA256SUMS")

section 'Etapa 1: preflight'
bash "$package/preflight/preflight-agent.sh" > "$evidence/preflight.txt" 2>&1
sed 's/^/  /' "$evidence/preflight.txt"
# The lab runs Debian's MariaDB 11.8.x: the exact-version line is expected to ask for
# review. Every structural schema check must pass. Postfix/Dovecot are not installed here;
# the Dovecot parser runs against the real doveconf of the protocol lab.
gate 'preflight sem REVISAR nas verificações estruturais MariaDB' expect_fail bash -c \
    "grep '^REVISAR    MariaDB' '$evidence/preflight.txt' | grep -v 'MariaDB servidor esperado' | grep -q ."
gate 'preflight: 8 verificações estruturais MariaDB OK' test "$(grep -c '^OK         MariaDB' "$evidence/preflight.txt")" = 8
gate 'preflight aprova Debian 13 AMD64' grep -q '^OK         Debian 13 trixie' "$evidence/preflight.txt"

section 'Etapas 2 e 3: PKI do operador e instalação'
rm -rf "$operator/pki"
gate 'PKI gerada pelo script do pacote' bash "$package/pki/gerar-certificados.sh" --out "$operator/pki" --agent-name postgrid-agent.papa1.internal
gate 'instalação com o SHA-256 do manifesto' bash "$package/instalar.sh" --confirm-install "$binary_hash"
gate 'serviço não foi iniciado pelo instalador' expect_fail systemctl is-active --quiet postgrid-agent.service
gate 'usuário dedicado sem shell e sem home' bash -c '[[ $(getent passwd postgrid-agent | cut -d: -f6-7) == /nonexistent:/usr/sbin/nologin ]]'
gate 'usuário dedicado só no próprio grupo' test "$(id -Gn postgrid-agent)" = postgrid-agent
gate 'instalador recusa SHA-256 divergente' expect_fail bash "$package/instalar.sh" --confirm-install "$(printf '0%.0s' {1..64})"

section 'Etapa 4: credencial MariaDB restrita'
gate 'provisionamento pelo socket' bash "$package/mariadb/provisionar-leitor.sh"
mariadb --protocol=socket < "$package/sql/verificar-leitor.sql" > "$evidence/privilegios.txt" 2>&1
sed 's/^/  /' "$evidence/privilegios.txt"
gate 'dez privilégios SELECT por coluna' test "$(grep -c 'SELECT' "$evidence/privilegios.txt")" = 10
gate 'nenhum privilégio de tabela ou global' bash -c "tail -n 1 '$evidence/privilegios.txt' | grep -qx 0"
gate 'saída da verificação sem hash de senha' expect_fail grep -qE '\*[0-9A-F]{40}' "$evidence/privilegios.txt"
gate 'DSN 0600 root:root' test "$(stat -c '%U:%G %a' /etc/postgrid-agent/secrets/mail-read.dsn)" = 'root:root 600'
dsn_password=$(sed -E 's/^postgrid_reader:([0-9a-f]{48})@.*/\1/' /etc/postgrid-agent/secrets/mail-read.dsn)
reader() { MYSQL_PWD=$dsn_password mariadb --protocol=socket -upostgrid_reader -N -e "$1" 2>&1; }
gate 'leitor consulta as colunas permitidas' bash -c "MYSQL_PWD=$dsn_password mariadb --protocol=socket -upostgrid_reader -N -e 'SELECT id, email, active FROM mailserver.virtual_users' >/dev/null"
gate 'leitor não lê password' expect_fail bash -c "MYSQL_PWD=$dsn_password mariadb --protocol=socket -upostgrid_reader -N -e 'SELECT password FROM mailserver.virtual_users' 2>/dev/null"
for sql in "INSERT INTO mailserver.virtual_aliases (domain_id, source, destination) VALUES (1, 'x@oficinas.aroeira.test', 'contato@oficinas.aroeira.test')" \
           "UPDATE mailserver.virtual_users SET active = 0" "DELETE FROM mailserver.virtual_aliases"; do
    gate "MariaDB recusa: ${sql%% *}" expect_fail bash -c "MYSQL_PWD=$dsn_password mariadb --protocol=socket -upostgrid_reader -e \"$sql\" 2>/dev/null"
done
unset dsn_password

section 'Etapa 5: certificados e configuração'
install -o root -g root -m 0600 "$operator/pki/ca.pem" /etc/postgrid-agent/secrets/panel-ca.pem
install -o root -g root -m 0600 "$operator/pki/agent.pem" /etc/postgrid-agent/secrets/agent.pem
install -o root -g root -m 0600 "$operator/pki/agent-key.pem" /etc/postgrid-agent/secrets/agent-key.pem
sed -i "s/^MAIL_DOMAIN_SCOPES=.*/MAIL_DOMAIN_SCOPES=1:oficinas.aroeira.test,4000000002:operacao.jatoba.test/; s/^AGENT_CLIENT_PIN=.*/AGENT_CLIENT_PIN=$(cat "$operator/pki/cliente.pin")/" /etc/postgrid-agent/agent.env
bash "$package/validar.sh" > "$evidence/validar.txt" 2>&1
sed 's/^/  /' "$evidence/validar.txt"
gate 'validar.sh antes do início sem pendências' grep -q 'Validação local concluída sem pendências' "$evidence/validar.txt"

section 'Etapa 8: validação systemd'
gate 'systemd-analyze verify' systemd-analyze verify /etc/systemd/system/postgrid-agent.service
systemd-analyze security postgrid-agent.service --no-pager > "$evidence/systemd-security.txt" 2>&1
tail -n 1 "$evidence/systemd-security.txt" | sed 's/^/  /'

section 'Etapas 9 e 10: início e health'
# As on Papa1, the Maildir tree exists before the agent starts (InaccessiblePaths is
# applied when the service's mount namespace is created).
rm -rf /var/vmail
install -d -m 0700 /var/vmail/oficinas.aroeira.test/contato/Maildir/cur
chmod 0700 /var/vmail /var/vmail/oficinas.aroeira.test /var/vmail/oficinas.aroeira.test/contato
echo 'mensagem fictícia' > /var/vmail/oficinas.aroeira.test/contato/Maildir/cur/1
systemctl start postgrid-agent.service
sleep 2
gate 'serviço ativo' systemctl is-active --quiet postgrid-agent.service
bash "$package/validar.sh" --running > "$evidence/validar-running.txt" 2>&1
sed 's/^/  /' "$evidence/validar-running.txt"
gate 'validar.sh --running sem pendências' grep -q 'Validação local concluída sem pendências' "$evidence/validar-running.txt"
pid=$(systemctl show -P MainPID postgrid-agent.service)
gate 'processo executa como postgrid-agent' test "$(ps -o user= -p "$pid")" = postgrid-agent
gate 'sem capacidades efetivas' bash -c "grep -q '^CapEff:\s*0000000000000000' /proc/$pid/status"
ss -H -ltnp | grep "pid=$pid," | sed 's/^/  /'
gate 'único listener 127.0.0.1:8443' test "$(ss -H -ltnp | grep "pid=$pid," | awk '{print $4}')" = 127.0.0.1:8443
agent() { curl --silent --show-error --max-time 6 --tlsv1.3 --cacert "$operator/pki/ca.pem" --cert "$operator/pki/cliente.pem" \
    --key "$operator/pki/cliente-key.pem" --resolve postgrid-agent.papa1.internal:8443:127.0.0.1 "$@"; }
gate 'health mTLS writes:false' bash -c "[[ \$(curl --silent --max-time 6 --tlsv1.3 --cacert '$operator/pki/ca.pem' --cert '$operator/pki/cliente.pem' --key '$operator/pki/cliente-key.pem' --resolve postgrid-agent.papa1.internal:8443:127.0.0.1 https://postgrid-agent.papa1.internal:8443/v1/health) == '{\"status\":\"ok\",\"writes\":false}' ]]"
agent "https://postgrid-agent.papa1.internal:8443/v1/mailboxes?domainId=4000000002&domainName=operacao.jatoba.test&limit=5" > "$evidence/inventario.json"; echo >> "$evidence/inventario.json"
gate 'inventário com ID acima de 2^53' grep -q '"id":"9007199254740997"' "$evidence/inventario.json"
gate 'sem certificado de cliente: recusado' expect_fail curl --silent --max-time 6 --tlsv1.3 --cacert "$operator/pki/ca.pem" --resolve postgrid-agent.papa1.internal:8443:127.0.0.1 https://postgrid-agent.papa1.internal:8443/v1/health
rm -rf "$operator/intruso"; bash "$package/pki/gerar-certificados.sh" --out "$operator/intruso" >/dev/null
gate 'certificado de outra CA: recusado' expect_fail curl --silent --max-time 6 --tlsv1.3 --cacert "$operator/pki/ca.pem" --cert "$operator/intruso/cliente.pem" --key "$operator/intruso/cliente-key.pem" --resolve postgrid-agent.papa1.internal:8443:127.0.0.1 https://postgrid-agent.papa1.internal:8443/v1/health
gate 'TLS 1.2: recusado' expect_fail curl --silent --max-time 6 --tls-max 1.2 --cacert "$operator/pki/ca.pem" --cert "$operator/pki/cliente.pem" --key "$operator/pki/cliente-key.pem" --resolve postgrid-agent.papa1.internal:8443:127.0.0.1 https://postgrid-agent.papa1.internal:8443/v1/health
code=$(agent -o /dev/null -w '%{http_code}' -H 'Content-Type: application/json' -d '{"operation":"617f4247-693e-4564-94dc-cc6096d37158","domainId":1,"domainName":"oficinas.aroeira.test","action":"mailbox.suspend","mailboxId":"9007199254740993"}' https://postgrid-agent.papa1.internal:8443/v1/operations)
gate "escrita recusada pelo agente (HTTP $code)" test "$code" = 403
code=$(agent -o /dev/null -w '%{http_code}' "https://postgrid-agent.papa1.internal:8443/v1/storage?domainId=1&domainName=oficinas.aroeira.test")
gate "coleta de armazenamento desativada (HTTP $code)" test "$code" = 503
gate 'porta 8443 inacessível por endereço não loopback' bash -c "ip=\$(hostname -I | awk '{print \$1}'); ! curl --silent --max-time 3 -k https://\$ip:8443/v1/health"

section 'Bloqueio do Maildir'
gate 'Maildir inacessível no namespace do agente (mesmo para root)' expect_fail nsenter -t "$pid" -m -- ls /var/vmail/oficinas.aroeira.test
gate 'usuário do agente também não atravessa /var/vmail' expect_fail setpriv --reuid=postgrid-agent --regid=postgrid-agent --clear-groups ls /var/vmail
install -d -m 0755 /etc/systemd/system/postgrid-agent.service.d
printf '[Service]\nInaccessiblePaths=\nReadOnlyPaths=/var/vmail\nEnvironment=AGENT_MAIL_ROOT=/var/vmail\n' > /etc/systemd/system/postgrid-agent.service.d/30-storage.conf
systemctl daemon-reload; systemctl restart postgrid-agent.service; sleep 2
gate 'drop-in de coleta: binário recusa iniciar' expect_fail systemctl is-active --quiet postgrid-agent.service
journalctl -u postgrid-agent.service -n 3 --no-pager -o cat | sed 's/^/  /'
printf '[Service]\nEnvironment=MAIL_WRITE_ENABLED=1\n' > /etc/systemd/system/postgrid-agent.service.d/30-storage.conf
systemctl daemon-reload; systemctl restart postgrid-agent.service; sleep 2
gate 'drop-in de escrita: binário recusa iniciar' expect_fail systemctl is-active --quiet postgrid-agent.service
rm -rf /etc/systemd/system/postgrid-agent.service.d; systemctl daemon-reload; systemctl reset-failed postgrid-agent.service

section 'Reinicialização'
systemctl start postgrid-agent.service; sleep 2
gate 'ativo após remover o drop-in' systemctl is-active --quiet postgrid-agent.service
gate 'restart' bash -c 'systemctl restart postgrid-agent.service && sleep 2 && systemctl is-active --quiet postgrid-agent.service'
old=$(systemctl show -P MainPID postgrid-agent.service); kill -9 "$old"; sleep 8
gate 'Restart=on-failure recupera após falha' bash -c "systemctl is-active --quiet postgrid-agent.service && [[ \$(systemctl show -P MainPID postgrid-agent.service) != $old ]]"

section 'Rollback'
gate 'rollback remove o agente' bash "$package/rollback.sh" --confirm-rollback
gate 'porta 8443 fechada após rollback' bash -c "! ss -H -ltn 'sport = :8443' | grep -q ."
gate 'segredos preservados após rollback' test -f /etc/postgrid-agent/secrets/mail-read.dsn
gate 'reinstalação' bash "$package/instalar.sh" --confirm-install "$binary_hash"
gate 'segunda instalação guarda o pacote anterior' bash "$package/instalar.sh" --confirm-install "$binary_hash"
gate 'rollback --previous restaura e mantém parado' bash -c "bash '$package/rollback.sh' --confirm-rollback --previous && ! systemctl is-active --quiet postgrid-agent.service"
systemctl start postgrid-agent.service; sleep 2
gate 'agente ativo após o ciclo de rollback' systemctl is-active --quiet postgrid-agent.service

section 'Túnel SSH com sshd real'
id postgrid-tunnel >/dev/null 2>&1 || useradd --system --user-group --create-home --home-dir /var/lib/postgrid-tunnel --shell /usr/sbin/nologin postgrid-tunnel
install -d -o postgrid-tunnel -g postgrid-tunnel -m 0700 /var/lib/postgrid-tunnel/.ssh
rm -f "$operator/tunnel" "$operator/tunnel.pub"
ssh-keygen -q -t ed25519 -N '' -C postgrid-papa1-tunnel -f "$operator/tunnel"
printf 'restrict,port-forwarding,permitlisten="127.0.0.1:1",permitopen="127.0.0.1:8443",command="/usr/sbin/nologin" %s\n' "$(cat "$operator/tunnel.pub")" |
    install -o postgrid-tunnel -g postgrid-tunnel -m 0600 /dev/stdin /var/lib/postgrid-tunnel/.ssh/authorized_keys
systemctl enable --now ssh >/dev/null 2>&1
gate 'sshd permite encaminhamento local à conta' bash -c "sshd -T -C user=postgrid-tunnel,host=localhost,addr=127.0.0.1 | grep -Eiq '^allowtcpforwarding (yes|local)'"
ssh_opts=(-i "$operator/tunnel" -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new -o UserKnownHostsFile="$operator/known_hosts" -o BatchMode=yes)
ssh "${ssh_opts[@]}" -N -T -o ExitOnForwardFailure=yes -L 127.0.0.1:28443:127.0.0.1:8443 postgrid-tunnel@127.0.0.1 &
tunnel_pid=$!; sleep 3
gate 'health pelo túnel SSH' bash -c "[[ \$(curl --silent --max-time 6 --tlsv1.3 --cacert '$operator/pki/ca.pem' --cert '$operator/pki/cliente.pem' --key '$operator/pki/cliente-key.pem' --resolve postgrid-agent.papa1.internal:28443:127.0.0.1 https://postgrid-agent.papa1.internal:28443/v1/health) == *'\"writes\":false'* ]]"
kill "$tunnel_pid" 2>/dev/null; wait "$tunnel_pid" 2>/dev/null
ssh "${ssh_opts[@]}" -N -T -o ExitOnForwardFailure=yes -L 127.0.0.1:23306:127.0.0.1:3306 postgrid-tunnel@127.0.0.1 &
forbidden=$!; sleep 3
gate 'permitopen recusa outro destino (MariaDB 3306)' expect_fail bash -c 'exec 3<>/dev/tcp/127.0.0.1/23306 && timeout 3 head -c 1 <&3 | grep -q .'
kill "$forbidden" 2>/dev/null; wait "$forbidden" 2>/dev/null
gate 'conta de túnel sem shell' expect_fail ssh "${ssh_opts[@]}" postgrid-tunnel@127.0.0.1 id
# The client may stay connected after a refused -R; what matters is that sshd never
# opens the remote listener.
timeout 8 ssh "${ssh_opts[@]}" -N -o ExitOnForwardFailure=yes -R 127.0.0.1:29999:127.0.0.1:8443 postgrid-tunnel@127.0.0.1 &
reverse=$!; sleep 4
gate 'conta de túnel sem encaminhamento reverso (porta remota não aberta)' bash -c "! ss -H -ltn 'sport = :29999' | grep -q ."
kill "$reverse" 2>/dev/null; wait "$reverse" 2>/dev/null

section 'Resultado'
rm -f "$evidence/gate.tmp"
if ((failures)); then printf '%s gate(s) reprovado(s). Evidências em %s\n' "$failures" "$evidence"; exit 1; fi
printf 'Todos os gates aprovados. Evidências em %s\n' "$evidence"

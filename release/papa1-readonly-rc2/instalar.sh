#!/usr/bin/env bash
# Installs the read-only Postgrid agent on Debian 13 (trixie) AMD64.
#
#   sudo bash instalar.sh --confirm-install SHA256_DO_BINARIO
#
# SHA256_DO_BINARIO comes from the manifest received through a trusted channel.
# The installer verifies the whole package, checks that the binary is the read-only
# build, provisions the unprivileged service identity and installs the binary, the
# hardened unit and the read-only configuration. It never starts the service, never
# touches MariaDB, Postfix, Dovecot or Roundcube and never installs other software.
set -euo pipefail
export LC_ALL=C PATH=/usr/sbin:/usr/bin:/sbin:/bin

fail() { printf '%s\n' "$1" >&2; exit 1; }

[[ $# == 2 && $1 == --confirm-install && $2 =~ ^[[:xdigit:]]{64}$ ]] ||
    fail 'Uso: sudo bash instalar.sh --confirm-install SHA256_DO_BINARIO'
expected=${2,,}
[[ $(uname -s) == Linux && $(uname -m) == x86_64 ]] || fail 'Este pacote requer Linux AMD64.'
[[ -r /etc/os-release ]] || fail 'Não foi possível identificar a distribuição.'
os_field() { awk -F= -v key="$1" '$1 == key { gsub(/"/, "", $2); print $2; exit }' /etc/os-release; }
[[ $(os_field ID) == debian && $(os_field VERSION_ID) == 13 && $(os_field VERSION_CODENAME) == trixie ]] ||
    fail 'O instalador suporta somente Debian 13 trixie AMD64.'
[[ $EUID == 0 ]] || fail 'Execute com privilégios administrativos.'
[[ -d /run/systemd/system ]] || fail 'O host precisa estar inicializado com systemd.'
for tool in awk chmod chown dirname getent grep id install mktemp mv od rm rmdir runuser sha256sum systemctl tr uname useradd; do
    command -v "$tool" >/dev/null 2>&1 || fail "Dependência ausente: $tool (pacotes base do Debian 13)."
done

package_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)
cd -- "$package_dir"
[[ -r SHA256SUMS ]] || fail 'Manifesto SHA256SUMS ausente.'
sha256sum --check --strict --quiet SHA256SUMS || fail 'O pacote não confere com o manifesto SHA256SUMS.'
manifest_hash=$(awk '$2 == "bin/postgrid-agent" || $2 == "*bin/postgrid-agent" { print $1 }' SHA256SUMS)
[[ $manifest_hash == "$expected" ]] || fail 'O SHA-256 informado difere do binário do manifesto.'

binary_dir=/usr/local/libexec
unit_dir=/etc/systemd/system
share_dir=/usr/local/share/postgrid-agent
rollback_dir=/var/lib/postgrid-agent/rollback
config_dir=/etc/postgrid-agent
identity=postgrid-agent

for target in "$binary_dir/postgrid-agent" "$unit_dir/postgrid-agent.service" "$rollback_dir" "$config_dir" "$config_dir/secrets" "$share_dir"; do
    [[ ! -L $target ]] || fail "O caminho reservado não pode ser link simbólico: $target"
done
for target in "$binary_dir/postgrid-agent" "$unit_dir/postgrid-agent.service"; do
    [[ ! -e $target || -f $target ]] || fail "O destino existente não é arquivo regular: $target"
done
if compgen -G "$unit_dir/postgrid-agent.service.d/*" >/dev/null; then
    fail "Existem drop-ins em $unit_dir/postgrid-agent.service.d. Remova-os ou registre-os antes: esta release não aceita overrides."
fi

if existing_user=$(getent passwd "$identity"); then
    IFS=: read -r _ _ user_id group_id _ home shell <<<"$existing_user"
    uid_min=$(awk '$1 == "UID_MIN" { print $2; exit }' /etc/login.defs)
    uid_min=${uid_min:-1000}
    [[ $user_id -gt 0 && $user_id -lt $uid_min && $group_id -gt 0 && $home == /nonexistent && $shell == /usr/sbin/nologin ]] ||
        fail 'A identidade existente não é a conta de serviço esperada.'
    [[ $(id -Gn "$identity") == "$identity" ]] || fail 'A conta de serviço deve pertencer apenas ao seu grupo dedicado.'
elif getent group "$identity" >/dev/null; then
    fail 'Já existe um grupo com o nome reservado para a conta de serviço.'
fi

# An existing configuration must stay read-only.
if [[ -e $config_dir/agent.env || -L $config_dir/agent.env ]]; then
    [[ -f $config_dir/agent.env && ! -L $config_dir/agent.env ]] || fail 'A configuração existente precisa ser um arquivo regular.'
    if grep -Eq '^[[:space:]]*(export[[:space:]]+)?(MAIL_WRITE_ENABLED|MAIL_WRITE_DSN_FILE|AGENT_MAIL_ROOT)=' "$config_dir/agent.env"; then
        fail 'A configuração existente habilita escrita ou coleta de armazenamento. Revise-a antes de instalar.'
    fi
fi

# Stage under the destination file system: /tmp may be mounted noexec.
install -d -m 0755 -- "$binary_dir"
working_dir=$(mktemp -d "$binary_dir/.postgrid-agent-install.XXXXXXXX")
staged=()
cleanup() {
    rm -f -- "$working_dir/agent"
    rmdir -- "$working_dir"
    if ((${#staged[@]})); then rm -f -- "${staged[@]}"; fi
}
trap cleanup EXIT
install -m 0755 -- bin/postgrid-agent "$working_dir/agent"
checksum=$(sha256sum < "$working_dir/agent")
[[ ${checksum%% *} == "$expected" ]] || fail 'O SHA-256 do binário copiado difere do manifesto.'
elf_prefix=$(od -An -v -tx1 -N7 "$working_dir/agent" | tr -d ' \n')
elf_machine=$(od -An -v -tx1 -j18 -N2 "$working_dir/agent" | tr -d ' \n')
[[ $elf_prefix == 7f454c46020101 && $elf_machine == 3e00 ]] || fail 'O arquivo não é um binário ELF Linux AMD64.'
chmod 0755 "$working_dir"
version=$(runuser -u nobody -- "$working_dir/agent" --version) || fail 'O binário não informou a versão.'
[[ $version == *'(read-only)' ]] || fail "O binário não é a build somente leitura: $version"
chmod 0700 "$working_dir"

if [[ -z ${existing_user:-} ]]; then
    useradd --system --user-group --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin "$identity"
fi
install -d -m 0755 -- "$binary_dir" "$share_dir"
install -d -m 0700 -o root -g root -- "$config_dir" "$config_dir/secrets" "$rollback_dir"
if [[ ! -e $config_dir/agent.env ]]; then
    install -m 0600 -o root -g root -- config/agent.env "$config_dir/agent.env"
else
    chown root:root -- "$config_dir/agent.env"
    chmod 0600 -- "$config_dir/agent.env"
fi
install -m 0644 -o root -g root -- README.md "$share_dir/README.md"

staged_binary=$(mktemp "$binary_dir/.postgrid-agent.XXXXXXXX"); staged+=("$staged_binary")
staged_unit=$(mktemp "$unit_dir/.postgrid-agent.service.XXXXXXXX"); staged+=("$staged_unit")
install -m 0755 -o root -g root -- "$working_dir/agent" "$staged_binary"
install -m 0644 -o root -g root -- systemd/postgrid-agent.service "$staged_unit"
for pair in "$binary_dir/postgrid-agent:postgrid-agent.previous:0755" "$unit_dir/postgrid-agent.service:postgrid-agent.service.previous:0644"; do
    IFS=: read -r current previous mode <<<"$pair"
    if [[ -e $current ]]; then
        [[ ! -L $rollback_dir/$previous ]] || fail "O arquivo de rollback não pode ser link simbólico: $previous"
        copy=$(mktemp "$rollback_dir/.$previous.XXXXXXXX"); staged+=("$copy")
        install -m "$mode" -o root -g root -- "$current" "$copy"
        mv -fT -- "$copy" "$rollback_dir/$previous"
    fi
done
mv -fT -- "$staged_binary" "$binary_dir/postgrid-agent"
mv -fT -- "$staged_unit" "$unit_dir/postgrid-agent.service"
staged=()
systemctl daemon-reload
printf '%s\n' "Instalado: $version" \
    'O serviço NÃO foi iniciado. Próximos passos no README: credencial MariaDB, certificados, agent.env, validação e início.'

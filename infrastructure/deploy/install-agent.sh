#!/usr/bin/env bash
set -euo pipefail
export PATH=/usr/sbin:/usr/bin:/sbin:/bin

fail() {
    printf '%s\n' "$1" >&2
    exit 1
}

if [[ $# != 3 || $1 != --confirm-install ]]; then
    fail 'Uso: bash install-agent.sh --confirm-install CAMINHO_BINARIO SHA256_DO_RELEASE'
fi
[[ $(uname -s) == Linux && $(uname -m) == x86_64 ]] || fail 'O agente deste pacote requer Linux AMD64.'
[[ $EUID == 0 ]] || fail 'Execute a instalação autorizada com privilégios administrativos.'
[[ -d /run/systemd/system ]] || fail 'O host precisa estar inicializado com systemd.'
[[ -f $2 && -r $2 && $3 =~ ^[[:xdigit:]]{64}$ ]] || fail 'Informe um binário regular e o SHA-256 obtido do manifesto confiável.'

package_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)
[[ -r $package_dir/postgrid-agent.service && -r $package_dir/agent.env.example ]] || fail 'Faltam arquivos da distribuição do agente.'
binary_dir=/usr/local/libexec
unit_dir=/etc/systemd/system
config_dir=/etc/postgrid-agent
identity=postgrid-agent

# Check the identity before changing files on an existing installation.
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

if [[ -e $config_dir/agent.env || -L $config_dir/agent.env ]]; then
    [[ -f $config_dir/agent.env && ! -L $config_dir/agent.env ]] || fail 'A configuração existente precisa ser um arquivo regular.'
fi
[[ ! -L $config_dir && ! -L $config_dir/secrets ]] || fail 'Os diretórios de configuração precisam ser locais e protegidos.'

# Stage and verify the copies that will actually be installed.
working_dir=$(mktemp -d)
staged_binary=
staged_unit=
cleanup() {
    rm -f -- "$working_dir/agent"
    rmdir -- "$working_dir"
    if [[ -n $staged_binary ]]; then rm -f -- "$staged_binary"; fi
    if [[ -n $staged_unit ]]; then rm -f -- "$staged_unit"; fi
}
trap cleanup EXIT
install -m 0700 -- "$2" "$working_dir/agent"
checksum=$(sha256sum < "$working_dir/agent")
[[ ${checksum%% *} == "${3,,}" ]] || fail 'O SHA-256 do binário difere do manifesto.'
elf_prefix=$(od -An -v -tx1 -N7 "$working_dir/agent" | tr -d ' \n')
elf_machine=$(od -An -v -tx1 -j18 -N2 "$working_dir/agent" | tr -d ' \n')
[[ $elf_prefix == 7f454c46020101 && $elf_machine == 3e00 ]] || fail 'O arquivo não é um binário ELF Linux AMD64 esperado.'

if [[ -z ${existing_user:-} ]]; then
    useradd --system --user-group --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin "$identity"
fi
install -d -m 0755 -- "$binary_dir"
install -d -m 0700 -o root -g root -- "$config_dir" "$config_dir/secrets"
if [[ ! -e $config_dir/agent.env ]]; then
    install -m 0600 -o root -g root -- "$package_dir/agent.env.example" "$config_dir/agent.env"
fi
staged_binary=$(mktemp "$binary_dir/.postgrid-agent.XXXXXXXX")
staged_unit=$(mktemp "$unit_dir/.postgrid-agent.service.XXXXXXXX")
install -m 0755 -o root -g root -- "$working_dir/agent" "$staged_binary"
install -m 0644 -o root -g root -- "$package_dir/postgrid-agent.service" "$staged_unit"
mv -fT -- "$staged_binary" "$binary_dir/postgrid-agent"
mv -fT -- "$staged_unit" "$unit_dir/postgrid-agent.service"
systemctl daemon-reload
printf '%s\n' 'Agente instalado. Revise configuração, credenciais, escopos e firewall antes de iniciar a unidade.'

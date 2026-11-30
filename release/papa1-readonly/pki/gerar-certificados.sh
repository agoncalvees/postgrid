#!/usr/bin/env bash
# Generates the mTLS PKI for the read-only agent on a TRUSTED OPERATOR WORKSTATION,
# never on Papa1. Produces a private CA, the agent server leaf (SAN 127.0.0.1 and
# localhost, plus an optional name) and the client leaf used through the SSH tunnel.
#
#   bash pki/gerar-certificados.sh --out DIRECTORY [--agent-name NOME] [--days 397]
#
# Output (directory 0700, keys 0600):
#   ca.pem, ca-key.pem            CA. ca-key.pem stays offline with the operator.
#   agent.pem, agent-key.pem      copy to Papa1 as /etc/postgrid-agent/secrets/
#   cliente.pem, cliente-key.pem  stay with the operator / panel
#   agent.pin, cliente.pin        SHA-256 of each DER leaf
set -euo pipefail
export LC_ALL=C
umask 077

out=
agent_name=
days=397
while (( $# > 0 )); do
    case $1 in
        --out) out=${2:?Informe o diretório de saída.} ;;
        --agent-name) agent_name=${2:?Informe o nome DNS adicional do agente.} ;;
        --days) days=${2:?Informe a validade em dias.} ;;
        *) printf '%s\n' 'Uso: bash gerar-certificados.sh --out DIRETORIO [--agent-name nome.interno] [--days 397]' >&2; exit 2 ;;
    esac
    shift 2
done
fail() { printf '%s\n' "$1" >&2; exit 1; }
[[ -n $out ]] || fail 'Informe --out com um diretório novo.'
[[ ! -e $out ]] || fail "O diretório $out já existe. Use um diretório novo para não sobrescrever chaves."
[[ $days =~ ^[0-9]{1,4}$ ]] && (( days >= 1 && days <= 825 )) || fail 'A validade deve ficar entre 1 e 825 dias.'
if [[ -n $agent_name ]]; then
    [[ $agent_name =~ ^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$ ]] || fail 'Nome DNS inválido.'
fi
command -v openssl >/dev/null || fail 'OpenSSL 3 é necessário.'
[[ $(openssl version) == OpenSSL\ 3.* ]] || fail 'OpenSSL 3 é necessário.'

mkdir -m 0700 -- "$out"
cd -- "$out"
key() { openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 -out "$1" 2>/dev/null; chmod 0600 "$1"; }

key ca-key.pem
openssl req -x509 -new -key ca-key.pem -sha256 -days "$days" -subj '/O=Postgrid/CN=Postgrid Papa1 mTLS CA' \
    -addext 'basicConstraints=critical,CA:TRUE,pathlen:0' -addext 'keyUsage=critical,keyCertSign,cRLSign' \
    -out ca.pem 2>/dev/null

san='IP:127.0.0.1,DNS:localhost'
if [[ -n $agent_name ]]; then san="$san,DNS:$agent_name"; fi
printf '%s\n' 'basicConstraints=critical,CA:FALSE' 'keyUsage=critical,digitalSignature' \
    'extendedKeyUsage=serverAuth' "subjectAltName=$san" > agent.ext
printf '%s\n' 'basicConstraints=critical,CA:FALSE' 'keyUsage=critical,digitalSignature' \
    'extendedKeyUsage=clientAuth' > cliente.ext

for leaf in agent cliente; do
    subject='/O=Postgrid/CN=postgrid-agent papa1'
    if [[ $leaf == cliente ]]; then subject='/O=Postgrid/CN=postgrid painel papa1'; fi
    key "$leaf-key.pem"
    openssl req -new -key "$leaf-key.pem" -subj "$subject" -out "$leaf.csr" 2>/dev/null
    openssl x509 -req -in "$leaf.csr" -CA ca.pem -CAkey ca-key.pem -set_serial "0x$(openssl rand -hex 16)" \
        -sha256 -days "$days" -extfile "$leaf.ext" -out "$leaf.pem" 2>/dev/null
    openssl verify -CAfile ca.pem -purpose "$([[ $leaf == agent ]] && echo sslserver || echo sslclient)" "$leaf.pem" >/dev/null ||
        fail "Falha ao validar o certificado $leaf."
    openssl x509 -in "$leaf.pem" -outform DER | openssl dgst -sha256 -r | cut -d ' ' -f 1 > "$leaf.pin"
    rm -f -- "$leaf.csr" "$leaf.ext"
done
chmod 0644 ca.pem agent.pem cliente.pem agent.pin cliente.pin

printf '%s\n' "PKI criada em $(pwd -P)." \
    "AGENT_CLIENT_PIN (para /etc/postgrid-agent/agent.env): $(cat cliente.pin)" \
    "Pin do agente (para o cadastro no painel): $(cat agent.pin)" \
    'Mantenha ca-key.pem offline. Copie para o Papa1 somente ca.pem, agent.pem e agent-key.pem.'

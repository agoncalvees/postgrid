# Conexão por túnel SSH

O agente escuta somente em `127.0.0.1:8443` no Papa1. A build somente leitura recusa outro endereço, e a unidade systemd bloqueia tráfego IP que não seja de loopback e qualquer `bind` fora da porta TCP 8443. Nenhuma regra de firewall precisa ser aberta. O acesso remoto passa pelo `sshd` já existente, com uma conta dedicada que só pode encaminhar para `127.0.0.1:8443`.

```
estação do operador                          Papa1
127.0.0.1:18443 ──ssh -L (porta 22)──▶ sshd ──▶ 127.0.0.1:8443 (agente, mTLS)
```

O mTLS continua de ponta a ponta. O SSH só transporta bytes cifrados pelo TLS 1.3 do agente.

## 1. Conta de túnel no Papa1

Execute com autorização do responsável pela infraestrutura. Não altera o `sshd_config` nem reinicia o `sshd`.

```bash
sudo useradd --system --user-group --create-home --home-dir /var/lib/postgrid-tunnel \
  --shell /usr/sbin/nologin postgrid-tunnel
sudo install -d -o postgrid-tunnel -g postgrid-tunnel -m 0700 /var/lib/postgrid-tunnel/.ssh
```

Na estação do operador, gere uma chave exclusiva:

```bash
ssh-keygen -t ed25519 -f ~/.ssh/postgrid-papa1-tunnel -C postgrid-papa1-tunnel
```

No Papa1, grave a chave pública **numa única linha** com estas restrições:

```text
restrict,port-forwarding,permitlisten="127.0.0.1:1",permitopen="127.0.0.1:8443",command="/usr/sbin/nologin" ssh-ed25519 AAAA...CHAVE_PUBLICA... postgrid-papa1-tunnel
```

```bash
sudo install -o postgrid-tunnel -g postgrid-tunnel -m 0600 /dev/stdin /var/lib/postgrid-tunnel/.ssh/authorized_keys
# Cole a linha acima e encerre com Ctrl-D.
```

`restrict` desliga terminal, agente, X11 e encaminhamentos. `port-forwarding` religa os encaminhamentos **nos dois sentidos**, por isso as duas restrições seguintes são obrigatórias:

- `permitopen="127.0.0.1:8443"` limita `-L` ao agente.
- `permitlisten="127.0.0.1:1"` impede `-R`: só permitiria escutar na porta privilegiada 1, que a conta não consegue abrir. Sem ela, a conta poderia abrir portas na loopback do Papa1.

`command` impede shell. As três restrições foram verificadas contra `sshd` real do Debian 13 (OpenSSH 10.0): `-L` para 8443 funciona, `-L` para 3306 é recusado e `-R` é recusado. A forma `permitlisten="none"` **não** é aceita em `authorized_keys` e invalida a chave. Confirme que o `sshd` do Papa1 não proíbe encaminhamento local para essa conta: `sudo sshd -T -C user=postgrid-tunnel | grep -i allowtcpforwarding` deve mostrar `yes` ou `local`. Se mostrar `no`, **não** altere a configuração sem autorização; registre como bloqueio.

## 2. Abrir o túnel

```bash
ssh -N -T -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 -o IdentitiesOnly=yes \
  -i ~/.ssh/postgrid-papa1-tunnel -L 127.0.0.1:18443:127.0.0.1:8443 postgrid-tunnel@PAPA1
```

Mantenha o terminal aberto. O lado local escuta somente em `127.0.0.1` da estação.

## 3. Validar pelo túnel

Use a PKI de [CERTIFICADOS.md](CERTIFICADOS.md). O nome `localhost` corresponde ao SAN do agente.

```bash
PKI=~/postgrid-papa1-pki
agent() { curl --fail-with-body --silent --show-error --max-time 6 --tlsv1.3 \
  --cacert "$PKI/ca.pem" --cert "$PKI/cliente.pem" --key "$PKI/cliente-key.pem" \
  --resolve localhost:18443:127.0.0.1 "https://localhost:18443$1"; echo; }
agent /v1/health                                   # {"status":"ok","writes":false}
agent /v1/domains                                  # somente os escopos configurados
agent '/v1/mailboxes?domainId=ID&domainName=NOME&limit=5'
agent '/v1/aliases?domainId=ID&domainName=NOME&limit=5'
agent '/v1/storage?domainId=ID&domainName=NOME'     # 503: coleta desativada
```

Recusas esperadas:

```bash
# Sem certificado de cliente: falha no handshake.
curl --silent --show-error --max-time 6 --tlsv1.3 --cacert "$PKI/ca.pem" \
  --resolve localhost:18443:127.0.0.1 https://localhost:18443/v1/health; echo "saída $?"
# Escrita: HTTP 403 "read only".
curl --silent --max-time 6 --tlsv1.3 --cacert "$PKI/ca.pem" --cert "$PKI/cliente.pem" --key "$PKI/cliente-key.pem" \
  --resolve localhost:18443:127.0.0.1 -H 'Content-Type: application/json' -w ' HTTP %{http_code}\n' \
  -d '{"operation":"617f4247-693e-4564-94dc-cc6096d37158","domainId":1,"domainName":"exemplo.test","action":"mailbox.suspend","mailboxId":"1"}' \
  https://localhost:18443/v1/operations
```

Registre somente status HTTP e conclusões, sem endereços de e-mail, no índice da sessão. Use um domínio aprovado no lugar de `exemplo.test`.

## 4. Encerrar

Feche o túnel com `Ctrl-C`. Para revogar o acesso, remova a linha de `authorized_keys` ou execute `sudo userdel --remove postgrid-tunnel`.

## Integração com o painel

O painel conecta pelo túnel na modalidade `POSTGRID_AGENT_TUNNELS`. É uma configuração estática do operador da instalação, que mapeia uma origem lógica para a porta local do túnel:

```dotenv
POSTGRID_AGENT_TUNNELS=https://postgrid-agent.papa1.internal:8443=127.0.0.1:28443
```

- O nome lógico não é resolvido por DNS. Ele é o nome TLS conferido contra o SAN do agente, junto com a CA e o pin.
- Loopback continua bloqueado para qualquer origem fora desse mapa.
- Gestores não cadastram servidores, e o master só consegue usar origens do mapa.

Na estação Windows, `workstation.mjs` já inicia o painel com essa configuração, em `127.0.0.1:3230`, e o túnel usa a porta local `28443`. Para validar o túnel sem o painel, use a porta `18443` do passo 2 ou ajuste os exemplos para `28443`. Sequência completa em [RUNBOOK-PAPA1.md](../RUNBOOK-PAPA1.md#12-integração-com-o-painel), e modelo de ameaças em `docs/TUNEL-PAINEL.md` do código-fonte.

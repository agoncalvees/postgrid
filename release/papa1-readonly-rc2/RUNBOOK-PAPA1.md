# Runbook presencial · Papa1 · somente leitura

Comandos para execução **manual** pelo responsável autorizado. Ambiente confirmado: Debian 13.7 AMD64, MariaDB 11.8.6 com socket `/run/mysqld/mysqld.sock` e TCP `127.0.0.1:3306`, porta 8443 livre, 5 domínios, 153 caixas ativas, 89 aliases, interface privada desativada.

**Duas máquinas:**

- **[PAPA1]**: terminal do Papa1, sessão `sudo -i`.
- **[ESTAÇÃO]**: estação Windows da TRIADE.
  - **PowerShell:** comandos `powershell`.
  - **Git Bash:** comandos marcados como Git Bash, por exemplo a PKI.

Esta release não abre portas, não altera interfaces, rotas, firewall, `mailserver`, Postfix, Dovecot ou Roundcube, não reinicia serviços de e-mail, não acessa o Maildir e não habilita escrita.

Registre em cada etapa o resultado (`APROVADO`, `REPROVADO` ou `BLOQUEADO`), horário e responsável em `/var/lib/postgrid/homologacao/2026-11-30/indice.txt`. Não registre senhas, DSNs, chaves, hashes, endereços de e-mail ou conteúdo de mensagens.

Variáveis usadas abaixo:

```bash
# [PAPA1]
RC=2026.11.30-papa1-readonly-rc2
PKG=/root/postgrid-papa1-readonly
EVID=/var/lib/postgrid/homologacao/2026-11-30
```

---

## 1. Transferência do pacote

Na [ESTAÇÃO], copie o arquivo do pacote e a cópia do SHA-256 para o diretório do administrador no Papa1, com o canal aprovado:

```powershell
scp .\release\postgrid-papa1-readonly-2026.11.30-papa1-readonly-rc2.tar.gz ADMIN@PAPA1:/tmp/
```

O SHA-256 de referência segue por **canal separado**, por exemplo mensagem ao responsável, e não junto com o arquivo.

```bash
# [PAPA1]
install -d -m 0700 "$EVID"
install -m 0600 /tmp/postgrid-papa1-readonly-$RC.tar.gz /root/
rm -f /tmp/postgrid-papa1-readonly-$RC.tar.gz
```

- **Esperado:** o arquivo em `/root` com cerca de 3 MB.
- **Prosseguir se:** a cópia terminou sem erro.
- **Rollback:** `rm -f /root/postgrid-papa1-readonly-$RC.tar.gz`.

## 2. Conferência de checksum

```bash
# [PAPA1]
sha256sum /root/postgrid-papa1-readonly-$RC.tar.gz      # compare com o valor recebido por canal separado
install -d -m 0700 "$PKG"
tar -xzf /root/postgrid-papa1-readonly-$RC.tar.gz -C "$PKG" --strip-components=1 --no-same-owner
cd "$PKG" && sha256sum --check --strict SHA256SUMS
cat VERSAO.txt
```

- **Esperado:** o hash do arquivo é idêntico ao valor de referência; todas as linhas do manifesto terminam em `OK`; `VERSAO.txt` mostra `2026.11.30-papa1-readonly-rc2`.
- **Prosseguir se:** não houver nenhuma divergência.
- **Rollback:** `rm -rf "$PKG" /root/postgrid-papa1-readonly-$RC.tar.gz`. Não use um pacote divergente.

## 3. Preflight

```bash
# [PAPA1]
cd "$PKG" && bash preflight/preflight-agent.sh | tee "$EVID/preflight.txt"
```

- **Esperado:**
  - `OK` em Linux AMD64, Debian 13, systemd, porta 8443 livre, versões e todas as verificações `MariaDB`;
  - `OK` em `Dovecot passdb sql com esquema padrão BLF-CRYPT`;
  - linhas informativas com contagens agregadas.
- **Prosseguir se:** nenhum `REVISAR` nas linhas de MariaDB, Dovecot e porta. Um `REVISAR` de versão ou de limite Postfix exige decisão registrada dos responsáveis.
- **Rollback:** nada foi alterado. O preflight só lê.

## 4. Criação do usuário dedicado

O instalador (etapa 7) cria `postgrid-agent` como conta de sistema sem shell e sem home. Esta etapa só confirma que o nome está livre e cria a conta de túnel SSH.

```bash
# [PAPA1]
getent passwd postgrid-agent postgrid-tunnel || echo 'nomes livres'
useradd --system --user-group --create-home --home-dir /var/lib/postgrid-tunnel --shell /usr/sbin/nologin postgrid-tunnel
install -d -o postgrid-tunnel -g postgrid-tunnel -m 0700 /var/lib/postgrid-tunnel/.ssh
sshd -T -C user=postgrid-tunnel,host=localhost,addr=127.0.0.1 | grep -i '^allowtcpforwarding'
```

- **Esperado:** `nomes livres` e `allowtcpforwarding yes` ou `local`.
- **Prosseguir se:** o encaminhamento local é permitido. Se mostrar `no`, **pare**: alterar o `sshd_config` exige outra autorização.
- **Rollback:** `userdel --remove postgrid-tunnel`.

## 5. Credencial MariaDB restrita

Execute **depois** da etapa 7, porque precisa de `/etc/postgrid-agent/secrets`. Ela fica aqui para manter a ordem lógica do roteiro.

```bash
# [PAPA1], após a etapa 7
cd "$PKG" && bash mariadb/provisionar-leitor.sh --socket /run/mysqld/mysqld.sock
mariadb --protocol=socket < sql/verificar-leitor.sql | tee "$EVID/privilegios.txt"
mariadb --protocol=socket -N -e "SELECT id, name FROM mailserver.virtual_domains ORDER BY id"   # pares id:nome, NÃO registrar
```

- **Esperado:**
  - dez linhas `SELECT`, `max_user_connections = 8` e `privilegios_de_tabela_ou_globais = 0`;
  - nenhuma linha com `password`;
  - os 5 domínios listados.
- **Prosseguir se:** os privilégios forem exatamente esses.
- **Rollback:**
  ```bash
  mariadb --protocol=socket < sql/revogar-leitor.sql
  shred -u /etc/postgrid-agent/secrets/mail-read.dsn
  ```

## 6. Certificados mTLS

Gere a PKI na **[ESTAÇÃO]**, no Git Bash, a partir do pacote extraído. Ela nunca é gerada no Papa1.

```bash
# [ESTAÇÃO] Git Bash
bash pki/gerar-certificados.sh --out ~/postgrid-papa1-pki --agent-name postgrid-agent.papa1.internal
```

Copie para o Papa1 **somente** `ca.pem`, `agent.pem` e `agent-key.pem`:

```powershell
scp $HOME\postgrid-papa1-pki\ca.pem $HOME\postgrid-papa1-pki\agent.pem $HOME\postgrid-papa1-pki\agent-key.pem ADMIN@PAPA1:/tmp/
```

```bash
# [PAPA1], após a etapa 7
install -o root -g root -m 0600 /tmp/ca.pem        /etc/postgrid-agent/secrets/panel-ca.pem
install -o root -g root -m 0600 /tmp/agent.pem     /etc/postgrid-agent/secrets/agent.pem
install -o root -g root -m 0600 /tmp/agent-key.pem /etc/postgrid-agent/secrets/agent-key.pem
shred -u /tmp/ca.pem /tmp/agent.pem /tmp/agent-key.pem
```

Edite `/etc/postgrid-agent/agent.env` com `nano` ou `vi` e substitua apenas os dois marcadores:

- `MAIL_DOMAIN_SCOPES`: os pares `id:nome` **aprovados**, vindos da etapa 5.
- `AGENT_CLIENT_PIN`: o conteúdo de `~/postgrid-papa1-pki/cliente.pin`, que fica na estação.

- **Esperado:** os arquivos com dono `root:root` e modo `0600`; `agent.env` sem marcadores.
- **Prosseguir se:** a etapa 8 passar.
- **Rollback:**
  ```bash
  shred -u /etc/postgrid-agent/secrets/agent-key.pem
  rm -f /etc/postgrid-agent/secrets/{agent.pem,panel-ca.pem}
  ```

## 7. Instalação

```bash
# [PAPA1]
cd "$PKG" && bash instalar.sh --confirm-install "SHA256_DO_BINARIO_RECEBIDO_POR_CANAL_SEPARADO"
```

- **Esperado:** `Instalado: postgrid-agent 2026.11.30-papa1-readonly-rc2 (read-only)` e a mensagem de que o serviço **não** foi iniciado.
- **Prosseguir se:** não houve erro de manifesto, ELF ou modo. Em seguida execute as etapas 5 e 6.
- **Rollback:** `bash rollback.sh --confirm-rollback`.

## 8. Validação systemd

```bash
# [PAPA1]
cd "$PKG" && bash validar.sh | tee "$EVID/validar.txt"
systemd-analyze verify /etc/systemd/system/postgrid-agent.service
systemd-analyze security postgrid-agent.service --no-pager | tail -n 1
```

- **Esperado:** todas as linhas de `validar.sh` com `OK`; `systemd-analyze verify` sem saída; a nota de exposição registrada.
- **Prosseguir se:** nenhum `REVISAR`.
- **Rollback:** corrija o item apontado ou execute `bash rollback.sh --confirm-rollback`.

## 9. Inicialização

```bash
# [PAPA1]
systemctl start postgrid-agent.service
cd "$PKG" && bash validar.sh --running | tee "$EVID/validar-running.txt"
ss -H -ltnp | grep postgrid-agent
journalctl -u postgrid-agent.service -b --no-pager -o cat | tail -n 3
```

- **Esperado:**
  - o serviço `active`;
  - um único listener `127.0.0.1:8443`;
  - o log `(read-only) listening on 127.0.0.1:8443 ... (writes false, storage false)`.
- **Prosseguir se:** `validar.sh --running` terminar sem pendências. **Não** use `systemctl enable` antes da aprovação final.
- **Rollback:** `systemctl stop postgrid-agent.service`.

## 10. Health

A chave do cliente fica na estação, então o health é conferido pelo túnel (etapa 11). No Papa1, confira apenas que o agente recusa conexões sem certificado:

```bash
# [PAPA1]
curl --silent --show-error --max-time 5 --tlsv1.3 -k https://127.0.0.1:8443/v1/health; echo "saída $?"
```

- **Esperado:** falha no handshake TLS com saída diferente de 0 (`certificate required`).
- **Prosseguir se:** recusado.
- **Rollback:** `systemctl stop postgrid-agent.service`.

## 11. Túnel SSH

Na [ESTAÇÃO], gere a chave exclusiva do túnel:

```powershell
ssh-keygen -t ed25519 -f $HOME\.ssh\postgrid-papa1-tunnel -C postgrid-papa1-tunnel
```

No Papa1, autorize essa chave **numa única linha**, com as restrições:

```bash
# [PAPA1]: cole a chave pública no lugar de CHAVE
printf 'restrict,port-forwarding,permitlisten="127.0.0.1:1",permitopen="127.0.0.1:8443",command="/usr/sbin/nologin" %s\n' 'ssh-ed25519 CHAVE postgrid-papa1-tunnel' |
  install -o postgrid-tunnel -g postgrid-tunnel -m 0600 /dev/stdin /var/lib/postgrid-tunnel/.ssh/authorized_keys
```

Abra o túnel na [ESTAÇÃO], numa janela que deve ficar aberta:

```powershell
ssh -N -T -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 -o IdentitiesOnly=yes -i $HOME\.ssh\postgrid-papa1-tunnel -L 127.0.0.1:28443:127.0.0.1:8443 postgrid-tunnel@PAPA1
```

Confira em outra janela, no Git Bash:

```bash
# [ESTAÇÃO] Git Bash
PKI=~/postgrid-papa1-pki
curl --silent --show-error --max-time 6 --tlsv1.3 --cacert $PKI/ca.pem --cert $PKI/cliente.pem --key $PKI/cliente-key.pem \
  --resolve postgrid-agent.papa1.internal:28443:127.0.0.1 https://postgrid-agent.papa1.internal:28443/v1/health
```

- **Esperado:** `{"status":"ok","writes":false}`.
- **Prosseguir se:** o health responder pelo túnel.
- **Rollback:** feche o túnel (`Ctrl-C`) e remova a linha de `authorized_keys`.

## 12. Integração com o painel

Na [ESTAÇÃO], a partir da cópia integral do código-fonte da release. Os pré-requisitos são Node 24.14+, pnpm 11.10, PostgreSQL 18 portátil em `C:\Users\<usuário>\postgrid-local\pgsql` e o build do painel (`pnpm install --frozen-lockfile; pnpm build`). Detalhes em `docs/ESTACAO-WINDOWS.md` do código-fonte.

```powershell
node infrastructure\windows\workstation.mjs init
$env:POSTGRID_ADMIN_EMAIL = 'e-mail do master'
$env:POSTGRID_ADMIN_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR((Read-Host 'Senha do master (14+)' -AsSecureString)))
node infrastructure\windows\workstation.mjs bootstrap
Remove-Item Env:POSTGRID_ADMIN_PASSWORD
node infrastructure\windows\workstation.mjs pki-import $HOME\postgrid-papa1-pki
node infrastructure\windows\workstation.mjs start
node infrastructure\windows\workstation.mjs status
```

Abra `http://127.0.0.1:3230` e siga estes passos:

1. Entre como master e ative o TOTP em **Configurações**.
2. Em **Servidores**, cadastre o nome `Papa1`, a origem `https://postgrid-agent.papa1.internal:8443` e o pin de `~/postgrid-papa1-pki/agent.pin`.

- **Esperado:**
  - `status` mostra PostgreSQL ativo, painel `200` e túnel `aberto`;
  - o cadastro responde `Conexão validada. Agente em modo somente leitura.`;
  - um pin errado é recusado.
- **Prosseguir se:** o servidor foi cadastrado e validado.
- **Rollback:** `node infrastructure\windows\workstation.mjs stop`. O painel e o PostgreSQL ficam somente na estação, e nada muda no Papa1.

## 13. Consulta do inventário autorizado

No painel, siga estes passos:

1. Em **Empresas**, cadastre as empresas aprovadas.
2. Em **Domínios**, use **Consultar agente** e vincule **somente** os domínios aprovados.
3. Confira **Caixas postais**: páginas de 25 itens, busca e situação.
4. Confira **Aliases**: linhas com `Vários destinos`, se houver.
5. Confira **Auditoria**.

Confira os totais com consultas agregadas no Papa1. Só contagens, sem endereços:

```bash
# [PAPA1]
mariadb --protocol=socket -N -e "SELECT COUNT(*) FROM mailserver.virtual_domains;
  SELECT COUNT(*) FROM mailserver.virtual_users WHERE active = 1;
  SELECT COUNT(*) FROM mailserver.virtual_aliases;"
```

- **Esperado:**
  - 5 domínios descobertos;
  - a soma das caixas ativas dos domínios vinculados é igual à contagem (153 com todos os domínios);
  - aliases somam 89 com todos os domínios;
  - escrita indisponível (aviso de somente leitura);
  - o gestor vê somente a própria empresa.
- **Prosseguir se:** os totais conferem e nenhum dado de outro escopo aparece.
- **Rollback:** em **Domínios**, revogue os vínculos e pare o painel. O Papa1 não é afetado.

## 14. Verificação de continuidade dos serviços existentes

```bash
# [PAPA1]
systemctl is-active postfix dovecot mariadb
postconf -h mail_version; dovecot --version; mariadb --version
ss -H -ltn | awk '{print $4}' | sort > "$EVID/listeners-depois.txt"
journalctl -u postfix -u dovecot --since '-30 min' --no-pager -p warning | tail -n 20
```

Os responsáveis pelo e-mail fazem uma entrega SMTP e um login IMAP e Roundcube com conta de teste autorizada. Depois param o agente (`systemctl stop postgrid-agent.service`), repetem os testes e o religam.

- **Esperado:**
  - os serviços `active`;
  - as versões iguais às do preflight;
  - nenhum listener novo além de `127.0.0.1:8443`;
  - nenhum alerta novo;
  - e-mail funcionando com o agente ativo e parado.
- **Prosseguir se:** os responsáveis aprovarem. Só então use `systemctl enable postgrid-agent.service`.
- **Rollback:** `bash rollback.sh --confirm-rollback`, feche o túnel e revogue as credenciais (`docs/ROLLBACK.md`).

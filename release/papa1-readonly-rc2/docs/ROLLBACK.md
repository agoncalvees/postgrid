# Rollback no Papa1

O agente é independente de Postfix, Dovecot, Roundcube e do MariaDB. O rollback desta release não altera `mailserver` e não reinicia serviços de e-mail. Em qualquer etapa, a ordem é: parar o agente, fechar o túnel, confirmar a continuidade do e-mail e só então remover credenciais.

## Gatilhos

- `validar.sh` com item `REVISAR` que não possa ser corrigido na janela.
- Health diferente de `{"status":"ok","writes":false}` ou qualquer resposta diferente de 403 para escrita.
- Socket do agente fora de `127.0.0.1:8443`.
- Qualquer degradação de SMTP, IMAP, LMTP, Roundcube ou MariaDB observada pelos responsáveis.
- Decisão dos responsáveis.

## 1. Parar o agente (imediato, reversível)

```bash
sudo systemctl disable --now postgrid-agent.service
systemctl is-active postgrid-agent.service   # esperado: inactive
ss -H -ltn 'sport = :8443'                    # esperado: vazio
```

Feche o túnel na estação (`Ctrl-C`). Isso basta para retirar o Postgrid de operação.

## 2. Remover ou restaurar o pacote

```bash
sudo bash rollback.sh --confirm-rollback              # remove binário e unidade
sudo bash rollback.sh --confirm-rollback --previous   # restaura o pacote anterior, se houver
```

A configuração e os segredos ficam preservados em `/etc/postgrid-agent` para auditoria.

## 3. Revogar acessos

Execute somente depois de confirmar o passo 4.

```bash
sudo mariadb --protocol=socket < sql/revogar-leitor.sql       # remove 'postgrid_reader'@'localhost'
sudo shred -u /etc/postgrid-agent/secrets/mail-read.dsn \
  /etc/postgrid-agent/secrets/agent-key.pem
sudo rm -f /etc/postgrid-agent/secrets/agent.pem /etc/postgrid-agent/secrets/panel-ca.pem
sudo userdel --remove postgrid-tunnel                          # se a conta de túnel foi criada
```

Para remover tudo após o encerramento da homologação, apague também `/etc/postgrid-agent`, `/var/lib/postgrid-agent` e `/usr/local/share/postgrid-agent` e execute `sudo userdel postgrid-agent`.

## 4. Confirmar a continuidade do e-mail

Os responsáveis pelo e-mail confirmam, sem copiar conteúdo de mensagens:

- `systemctl is-active postfix dovecot mariadb` permanece `active`.
- `postfix -v` e `dovecot --version` seguem com as versões registradas no preflight.
- Uma entrega SMTP autorizada e um login IMAP e Roundcube com conta de teste autorizada.

## 5. Registro

Anote horário, gatilho, comandos executados, resultado e responsável em `encerramento.txt` no diretório da sessão. Não registre senhas, DSNs, hashes, chaves ou endereços de clientes.

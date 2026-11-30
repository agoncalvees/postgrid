# Postgrid · Papa1 · agente somente leitura

Candidato de release para a homologação presencial do agente Postgrid no Papa1 em **modo somente leitura**. Para a operação no local, siga [RUNBOOK-PAPA1.md](RUNBOOK-PAPA1.md). Versão e identificação em [VERSAO.txt](VERSAO.txt). Evidências em [RELATORIO-TESTES.md](RELATORIO-TESTES.md).

Este pacote instala **apenas** o binário do agente, sua unidade systemd e sua configuração. Ele não instala Docker, PostgreSQL, painel ou qualquer outro serviço e não altera o schema `mailserver`, Postfix, Dovecot ou Roundcube. A escrita de e-mail não pode ser habilitada com este binário: a build somente leitura recusa iniciar se `MAIL_WRITE_ENABLED`, `MAIL_WRITE_DSN_FILE`, `AGENT_MAIL_ROOT` ou um endereço diferente de `127.0.0.1:8443` forem configurados. Isso vale para drop-ins do systemd e para qualquer permissão do painel.

O pacote não contém credenciais, certificados, chaves ou dados reais. Senha MariaDB e PKI são geradas no momento da instalação.

## Conteúdo

| Caminho | Função |
| --- | --- |
| `bin/postgrid-agent` | Binário Linux AMD64, estático, build `readonly` |
| `SHA256SUMS` | Manifesto SHA-256 de todos os arquivos do pacote |
| `VERSAO.txt` | Versão, origem e parâmetros de build |
| `RUNBOOK-PAPA1.md` | Roteiro presencial em 14 etapas, com resultado esperado, critério e rollback |
| `instalar.sh` | Instalador Debian 13: confere manifesto, ELF e modo somente leitura; não inicia o serviço |
| `systemd/postgrid-agent.service` | Unidade com usuário sem privilégios e hardening |
| `config/agent.env` | Configuração somente leitura (`127.0.0.1:8443`) com marcadores a substituir |
| `sql/provisionar-leitor.sql` | Credencial MariaDB com `SELECT` apenas nas colunas necessárias |
| `sql/verificar-leitor.sql`, `sql/revogar-leitor.sql` | Conferência dos privilégios e remoção da credencial |
| `mariadb/provisionar-leitor.sh` | Aplica o SQL pelo socket e grava o DSN `0600` sem exibir a senha |
| `pki/gerar-certificados.sh` | Gera a PKI mTLS na estação do operador |
| `docs/CERTIFICADOS.md` | Instalação dos certificados e do pin |
| `docs/TUNEL-SSH.md` | Conta de túnel restrita e validação pelo túnel |
| `docs/ROLLBACK.md`, `rollback.sh` | Procedimento e script de rollback |
| `preflight/preflight-agent.sh`, `preflight/dovecot-passdb-scheme.awk` | Preflight corrigido para o schema real e para `passdb sql` |
| `validar.sh` | Validação local pós-instalação, sem exibir segredos |

## Requisitos

- Papa1: Debian 13.7 AMD64 com systemd, `sshd` em operação, MariaDB 11.8.6 com socket local e os pacotes base já presentes: `coreutils`, `util-linux`, `passwd`, `mawk`, `iproute2`, `openssl` e `mariadb-client`. Nada é instalado pelo pacote.
- Estação do operador: OpenSSL 3, `ssh` e `curl`.
- Autorizações registradas: instalação do agente, criação da credencial leitora e da conta de túnel, domínios (`id:nome`) liberados para consulta.

## Sequência de instalação e validação

Execute na ordem. Em cada passo, registre `APROVADO`, `REPROVADO` ou `BLOQUEADO`, horário e responsável no índice da sessão, conforme `docs/HOMOLOGACAO.md` do projeto. Sem segredos nos registros.

### 0. Transferência e integridade

1. Confira o SHA-256 do arquivo compactado contra o valor recebido por canal separado:
   ```bash
   sha256sum postgrid-papa1-readonly-*.tar.gz
   ```
2. Extraia num diretório administrativo e confira o manifesto:
   ```bash
   sudo install -d -m 0700 /root/postgrid-papa1-readonly
   sudo tar -xzf postgrid-papa1-readonly-*.tar.gz -C /root/postgrid-papa1-readonly --strip-components=1 --no-same-owner
   cd /root/postgrid-papa1-readonly && sudo sha256sum --check --strict SHA256SUMS
   ```

Os comandos seguintes partem de `/root/postgrid-papa1-readonly`, como root (`sudo -i`).

### 1. Preflight (somente leitura)

```bash
bash preflight/preflight-agent.sh | tee /var/lib/postgrid/homologacao/2026-11-30/preflight.txt
```

Esperado: nenhuma linha `REVISAR` nas verificações de MariaDB e Dovecot. A linha `porta TCP 8443 livre` deve ser `OK`. As linhas informativas trazem apenas contagens agregadas. Um `REVISAR` exige avaliação antes de prosseguir.

### 2. PKI (na estação do operador)

```bash
bash pki/gerar-certificados.sh --out ~/postgrid-papa1-pki
```

Detalhes e destino de cada arquivo em [docs/CERTIFICADOS.md](docs/CERTIFICADOS.md). A chave da CA nunca vai para o Papa1.

### 3. Instalação

```bash
bash instalar.sh --confirm-install "$(awk '$2 == "bin/postgrid-agent" { print $1 }' SHA256SUMS)"
```

Prefira digitar o SHA-256 do binário recebido por canal separado, que deve ser igual ao de `VERSAO.txt`. Esperado: `Instalado: postgrid-agent ... (read-only)` e o aviso de que o serviço **não** foi iniciado.

### 4. Credencial MariaDB leitora (DBA)

```bash
bash mariadb/provisionar-leitor.sh            # use --socket se o socket não for /run/mysqld/mysqld.sock
mariadb --protocol=socket < sql/verificar-leitor.sql
```

Esperado: dez linhas `SELECT` (`virtual_domains`: id, name; `virtual_users`: id, domain_id, email, active; `virtual_aliases`: id, domain_id, source, destination), `max_user_connections = 8` e `privilegios_de_tabela_ou_globais = 0`. Nenhum privilégio na coluna `password`.

### 5. Certificados e configuração

1. Instale `panel-ca.pem`, `agent.pem` e `agent-key.pem` conforme [docs/CERTIFICADOS.md](docs/CERTIFICADOS.md#3-instalar-no-papa1).
2. Edite `/etc/postgrid-agent/agent.env` e substitua apenas os dois marcadores. `MAIL_DOMAIN_SCOPES` recebe os pares `id:nome` aprovados, confirmados pelo DBA em `mailserver.virtual_domains`. `AGENT_CLIENT_PIN` recebe o conteúdo de `cliente.pin`. Não altere `AGENT_LISTEN`.
3. Valide antes de iniciar:
   ```bash
   bash validar.sh
   ```
   Esperado: todas as linhas `OK`.

### 6. Início em janela aprovada

```bash
systemctl start postgrid-agent.service
bash validar.sh --running
ss -H -ltnp | grep postgrid-agent           # somente 127.0.0.1:8443
journalctl -u postgrid-agent.service -b --no-pager -o cat | tail -n 3
```

Esperado: `validar.sh --running` sem pendências e o log `(read-only) listening on 127.0.0.1:8443 ... (writes false, storage false)`. Use `systemctl enable` somente após a aprovação final da sessão.

### 7. Túnel SSH e validação mTLS (estação do operador)

Siga [docs/TUNEL-SSH.md](docs/TUNEL-SSH.md): conta de túnel restrita, abertura do túnel, health `{"status":"ok","writes":false}`, consulta de um domínio aprovado, `storage` 503, escrita 403 e recusa sem certificado. Confira o pin do agente ([CERTIFICADOS.md, passo 4](docs/CERTIFICADOS.md#4-conferir-o-pin-do-agente-pela-estação)).

### 8. Continuidade do e-mail

Os responsáveis confirmam que Postfix, Dovecot, MariaDB e Roundcube mantêm versões, configurações e disponibilidade. Com o agente parado e depois ativo, testam uma entrega SMTP e um login IMAP e Roundcube com conta de teste autorizada.

### 9. Encerramento ou rollback

Se tudo estiver aprovado, registre a decisão. Em caso de divergência, siga [docs/ROLLBACK.md](docs/ROLLBACK.md); `systemctl disable --now postgrid-agent.service` basta para retirar o agente de operação.

## O que esta release não faz

- Não habilita escrita: a build recusa a configuração, o MariaDB recusa `INSERT`, `UPDATE` e `DELETE` da credencial e o agente responde 403.
- Não coleta armazenamento: `/var/vmail` fica inacessível pela unidade e a build recusa `AGENT_MAIL_ROOT`.
- Não expõe porta de rede: o acesso remoto ocorre apenas pelo túnel SSH.
- Não instala o painel no Papa1. O painel roda na estação Windows (`docs/ESTACAO-WINDOWS.md` do código-fonte) e conecta pelo túnel SSH com `POSTGRID_AGENT_TUNNELS`, conforme [RUNBOOK-PAPA1.md](RUNBOOK-PAPA1.md#12-integração-com-o-painel).

## Pendências obrigatórias de validação em ambiente isolado

Estes itens **não** foram validados e precisam passar em ambiente isolado antes de qualquer uso no Papa1 além desta homologação do agente:

1. **Migration PostgreSQL `0003_legacy_unsigned_identifiers`.** Aplicar sobre cópia restaurada do PostgreSQL administrativo, com conferência de `legacy_id bigint`, `resource_id numeric(20,0)` e das restrições, e ensaiar o rollback.
2. **Integração com o painel.** O painel recusa destinos de loopback fora do laboratório local e roda em contêiner. A conexão painel → túnel → agente exige mudança de código ou de topologia, com testes de pin, escopo, papéis e indisponibilidade.
3. **Laboratório completo de protocolos.** `pnpm lab:up` e `pnpm lab:test` em Engine Linux: SMTP, IMAP, LMTP, Roundcube, aliases com vários destinos e preflight contra `doveconf -n` real.
4. **Execução da unidade systemd em Debian 13.** `systemd-analyze verify`, `systemd-analyze security` e início real do binário Linux com `IPAddressDeny`, `SocketBindAllow` e `SystemCallFilter`, além de `shellcheck` dos scripts. O ensaio deste pacote rodou em Windows com o mesmo código-fonte.
5. **Túnel SSH.** Ensaio da conta restrita e de `permitopen` num `sshd` Debian isolado.

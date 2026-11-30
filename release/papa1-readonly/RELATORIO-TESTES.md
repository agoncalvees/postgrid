# Relatório de testes · Papa1 somente leitura

## Identificação

| Item | Valor |
| --- | --- |
| Versão | `2026.11.30-papa1-readonly-rc1` |
| Binário | `bin/postgrid-agent`, ELF 64-bit x86-64, estático, `CGO_ENABLED=0`, build `-tags readonly` |
| SHA-256 do binário | `6865e3da5506eb8388b4c47277bc4d8fc797ea3b1729dc1c5c2722bed5870926` |
| Reprodutibilidade | Recompilação independente com os mesmos parâmetros produziu o mesmo SHA-256 |
| Toolchain | Go 1.25.14 oficial, zip com checksum conferido contra go.dev |
| Fontes | Digest das fontes do agente em [VERSAO.txt](VERSAO.txt); cópia integral do projeto em `postgrid-fonte-2026.11.30-papa1-readonly-rc1.tar.gz` |
| Data | 30/11/2026 |
| Host de ensaio | Windows 10 x86-64, sem Docker, sem acesso a servidores da TRIADE |

Nenhum servidor da TRIADE foi acessado. Todos os dados são fictícios, do laboratório do repositório. As senhas do ensaio foram geradas aleatoriamente, ficaram só em arquivos temporários e não aparecem neste relatório.

## Ambiente isolado

- MariaDB 11.8.6 winx64 oficial (`archive.mariadb.org`, SHA-256 conferido), instância temporária em `127.0.0.1:33063` com `infrastructure/mariadb/01-schema.sql` (schema real do Papa1) e `02-fixtures.sql`.
- Credencial criada com **`sql/provisionar-leitor.sql` deste pacote**, com a mesma substituição em memória feita por `mariadb/provisionar-leitor.sh`.
- Agente compilado do mesmo código-fonte e com a mesma tag `readonly` para Windows, executado com a configuração padrão do pacote, sem `AGENT_LISTEN`, e conectado como `postgrid_reader` por TCP de loopback. No Papa1, a conexão usa o socket local.
- PKI gerada com **`pki/gerar-certificados.sh` deste pacote**, mais uma PKI intrusa e um cliente da mesma CA com pin diferente.

## Resultados exigidos

### Credencial MariaDB leitora: 28/28 verificações aprovadas

| Verificação | Resultado |
| --- | --- |
| Privilégios efetivos (`information_schema`) | 10 privilégios `SELECT` de coluna; 0 de tabela, schema ou globais; `MAX_USER_CONNECTIONS 8` |
| `SELECT` nas colunas de domínios, contas e aliases e consulta do agente com `JOIN`/`LIKE` | Retornaram dados |
| `SELECT password`; `password` em `WHERE`, `ORDER BY`, subconsulta e `JOIN` | Recusados, `ERROR 1143` |
| `SELECT *` em `virtual_users` | Recusado, `ERROR 1142` |
| `INSERT` em domínios, contas e aliases | Recusados, `ERROR 1142` |
| `UPDATE active`, `UPDATE password`, `UPDATE` de alias | Recusados, `ERROR 1142` |
| `DELETE` de alias e de conta, `REPLACE`, `TRUNCATE` | Recusados, `ERROR 1142` |
| `CREATE TABLE`, `ALTER TABLE`, `DROP TABLE` | Recusados, `ERROR 1142` |
| `SELECT ... INTO OUTFILE` | Recusado, `ERROR 1045` |
| Schemas `mysql` e `postgrid_agent` | Recusados, `ERROR 1142` |
| `GRANT`, `CREATE USER` | Recusados, `ERROR 1044` e `ERROR 1227` |

### Agente: 20/20 verificações aprovadas

| Verificação | Resultado |
| --- | --- |
| Escuta | Único socket `127.0.0.1:8443 LISTENING` (netstat do processo). O IP de rede do host e `::1` na porta 8443 recebem `ECONNREFUSED` |
| Health | `{"status":"ok","writes":false}` |
| Leitura | Descoberta limitada a `MAIL_DOMAIN_SCOPES`, caixas e aliases com IDs textuais; domínio fora dos escopos: 404 |
| Escrita | `mailbox.suspend`, `mailbox.create` e `alias.create` válidos: **403 `read only`** |
| Armazenamento | `/v1/storage`: 503 (coleta desativada) |
| Recibos | `/v1/operations` GET: 503, sem acesso do leitor a `postgrid_agent` |
| Certificado de outra CA | Recusado no handshake (`TLSV1_ALERT_UNKNOWN_CA`) |
| Certificado da mesma CA com pin incompatível | Recusado no handshake (`BAD_CERTIFICATE`) |
| Sem certificado de cliente | Recusado (`TLSV13_ALERT_CERTIFICATE_REQUIRED`) |
| Certificado de servidor usado como cliente | Recusado (`BAD_CERTIFICATE`) |
| TLS 1.2 | Recusado (`EPROTO`) |
| Cliente com CA errada para o agente | Recusa o agente (`UNABLE_TO_VERIFY_LEAF_SIGNATURE`) |

### Início recusado com configuração insegura: 8/8 aprovadas

A build `readonly` sai com código 1, sem abrir socket, com `read-only release refuses write, storage or non-loopback configuration`, para `MAIL_WRITE_ENABLED=1`, `MAIL_WRITE_ENABLED=true`, `MAIL_WRITE_DSN_FILE=…`, `AGENT_MAIL_ROOT=/var/vmail`, `AGENT_LISTEN=0.0.0.0:8443`, `AGENT_LISTEN=:8443`, `AGENT_LISTEN=<IP de rede>:8443` e `AGENT_LISTEN=127.0.0.1:9443`. Com a configuração do pacote (`127.0.0.1:8443`, `MAIL_WRITE_ENABLED=0`), o log de início é:

```
postgrid-agent prova-isolada (read-only) listening on 127.0.0.1:8443 with mutual TLS (writes false, storage false)
```

### Escrita independente das permissões do painel

O painel com `POSTGRID_MAIL_WRITES=1` só alcançaria `POST /v1/operations`, que responde 403 nesta build. A configuração que habilitaria a escrita impede o início do agente, e a credencial MariaDB não tem `INSERT`, `UPDATE` nem `DELETE`. São três barreiras independentes.

## Suítes do projeto

| Suíte | Resultado |
| --- | --- |
| `pnpm lint` | 0 erros, 7 avisos preexistentes do Untitled UI |
| `pnpm typecheck`, `pnpm build` | Aprovados |
| `pnpm test` (Vitest) | 14 arquivos, 56 testes aprovados, incluindo `release-papa1.test.ts`, que confere este pacote |
| `go vet` e `go test` (build padrão e `-tags readonly`) | Aprovados; `-race` fica para a CI, que exige cgo |
| `bash -n` em todos os scripts do pacote e de `infrastructure/deploy` | Aprovado |
| Preflight contra MariaDB 11.8.6 (ensaio anterior) | 8/8 no schema real; reprova as 4 divergências do schema antigo |
| Playwright | **Não executado**: exige PostgreSQL, painel e agente em contêineres |

## Não verificado neste ensaio

- Execução do binário **Linux** e da unidade systemd em Debian 13: `systemd-analyze verify`, `systemd-analyze security`, `IPAddressDeny`, `SocketBindAllow`, `SystemCallFilter`, `LoadCredential`, socket MariaDB e permissões `0600`. O host de ensaio não tem Linux, e `validar.sh` cobre esses itens no Papa1.
- `shellcheck` dos scripts, por falta da ferramenta no host.
- Túnel SSH com `permitopen` num `sshd` real.
- `instalar.sh`, `rollback.sh`, `validar.sh` e `mariadb/provisionar-leitor.sh` executados de fato, que exigem Debian com systemd. A sintaxe foi validada e os trechos de lógica estão cobertos por testes estáticos.

## Pendências obrigatórias de validação em ambiente isolado

1. Migration PostgreSQL `0003_legacy_unsigned_identifiers` sobre cópia restaurada do PostgreSQL administrativo, incluindo ensaio de rollback.
2. Integração do painel com o agente pelo túnel. O painel atual recusa destinos de loopback fora do laboratório local.
3. Laboratório completo de protocolos (`pnpm lab:up`, `pnpm lab:test`): SMTP, IMAP, LMTP, Roundcube e Playwright.
4. Unidade systemd e binário Linux num Debian 13 isolado, com `shellcheck` e `systemd-analyze`.
5. Túnel SSH restrito num `sshd` Debian isolado.

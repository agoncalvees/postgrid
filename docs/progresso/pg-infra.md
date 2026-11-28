# Progresso · pg-infra

Branch: `agente/pg-infra`. Worktree: `/Users/arthurgoncalves/orca/workspaces/postgrid-main/pg-infra`.
Escopo: `infrastructure/**`, `compose*.yaml`, `.github/**`, `docs/LABORATORIO.md`, `docs/DEPLOY.md`, `docs/ROLLBACK.md`, `docs/operacao.md`, `docs/progresso/pg-infra.md`.

## Toolchain instalado (T0, 27/11/2026)

| Ferramenta | Versão | Caminho | Origem |
| --- | --- | --- | --- |
| Go | `go1.27.4 darwin/arm64` | `~/.local/go/bin/go` (`/Users/arthurgoncalves/.local/go/bin/go`) | tarball oficial `https://go.dev/dl/go1.27.4.darwin-arm64.tar.gz`, SHA-256 `91a44a2b8a716600ad94a4f143e156116620db8828086a6e3602291be9bd0bb4` conferido com `shasum -a 256 -c` |
| Node.js | `v24.22.3` | `node` (Homebrew `node@24`) | já presente no host |
| corepack | `0.36.0` | — | já presente no host |
| pnpm | `11.10.0` | `~/.local/bin/pnpm` (shim corepack) | `corepack enable --install-directory ~/.local/bin pnpm` |

`agent/go.mod` declara `go 1.25.0`; Go 1.27.4 (estável mais recente publicada em go.dev/dl na data) é compatível e foi a versão instalada.

Ambiente das sessões:

```sh
export PATH="$HOME/.local/go/bin:$HOME/.local/bin:$PATH"
```

### Evidências T0

```text
$ shasum -a 256 -c <(echo "91a44a2b...0bb4  go1.27.4.darwin-arm64.tar.gz")
go1.27.4.darwin-arm64.tar.gz: OK

$ ~/.local/go/bin/go version
go version go1.27.4 darwin/arm64

$ pnpm -v
11.10.0

$ pnpm install --frozen-lockfile
Done in 17.8s using pnpm v11.10.0
```

## Feito

- T0: Go 1.27.4 em `~/.local/go`, pnpm 11.10.0 em `~/.local/bin`, `pnpm install --frozen-lockfile` na worktree.
- Transferência de OpenCode/DeepSeek para Codex: revisei as alterações não commitadas recebidas em Compose, Dockerfiles e scripts locais; mantive os pins e diagnósticos corretos e não encontrei defeitos que exigissem correção. Registrei as evidências da revisão abaixo.
- T1 parcial: manifests remotos confirmam linux/amd64 e linux/arm64 para todas as imagens externas; builds Go cruzados, `go vet`, `go test`, validação JavaScript e sintaxe shell passaram.
- `infrastructure/local/lab.mjs` informa em pt-BR como instalar/iniciar runtime ausente e executa o preflight antes de preparar o laboratório; os novos scripts cobrem pré-requisitos locais e manifests multi-arquitetura.
- T1 item 2: instalador limitado a Debian 13 trixie AMD64, verifica dependências antes de alterações, mantém configuração existente root:root/0600, rejeita destinos inesperados e salva binário/unidade anteriores para rollback; unit base torna `/var/vmail` inacessível, com `ReadOnlyPaths` apenas no drop-in opt-in de coleta e isolamento de `/proc` reforçado. Nginx foi revisado e mantido: TLS 1.3, SNI padrão rejeitado, validação do Host, cabeçalhos de proxy definidos e logs de acesso desligados.
- T1 item 4: `docs/LABORATORIO.md` contém procedimentos de instalação/verificação no Mac com OrbStack ou Docker Desktop e no Debian 13 trixie AMD64, incluindo checksum de Node, Compose v2, preflight, execução e encerramento. O preflight exige pnpm 11.10.0 e OpenSSL 3, ambos necessários para o ambiente documentado.
- T1 item 5: `docs/ROLLBACK.md` e `docs/operacao.md` descrevem backup criptografado do PostgreSQL administrativo e MariaDB, restore em instância/volume isolado, recibos do `postgrid_agent`, grants recriados separadamente, dependência independente do Maildir e rollback do agente/painel sem reverter mutações de e-mail já confirmadas. O dump de MariaDB exige declaração explícita `MAIL_WRITES_ENABLED=0|1` para não omitir os recibos por engano.
- T1 item 4 e confirmação de item d: overlay de produção usa `${POSTGRID_MAIL_WRITES:-0}` e a aplicação habilita escrita apenas se o valor for exatamente `1`; o unit base do agente também não define `MAIL_WRITE_ENABLED` (requer drop-in explícito).

## Em andamento

- T1 local concluído. Permanecem validações dependentes de host Linux/runtime Docker (ShellCheck, `systemd-analyze verify`, subida/testes de laboratório e restore ensaiado); o host macOS não tem Docker e ShellCheck.

## Próximo passo

- Quando houver runtime Linux/Docker, executar `pnpm lab:up`, `pnpm lab:smoke`, `pnpm lab:test`, `shellcheck` e `systemd-analyze verify`.

## Bloqueios

- Sem runtime de contêiner no host (`docker` ausente): `pnpm lab:up`, `lab:smoke` e `lab:test` não podem ser executados. Instalação de OrbStack/Docker Desktop é decisão do responsável.

### Evidências da transferência e revisão (27/11/2026)

- `node infrastructure/local/verify-images.mjs`: sucesso; todas as imagens externas têm manifest linux/amd64 e linux/arm64 e versão fixada.
- `node infrastructure/local/lab.mjs up`: falhou como esperado, com instrução em pt-BR de que `docker` não existe e referência a `docs/LABORATORIO.md`.
- `node infrastructure/local/preflight-lab.mjs`: Node 24.22.3, pnpm 11.10.0, cURL SMTP/IMAPS e portas livres; bloqueios reportados para Docker, Engine e Compose v2.
- Em `agent/`: `GOOS=linux GOARCH=amd64 CGO_ENABLED=0 go build ./...`; equivalente para `arm64`; `go vet ./...`; `go test ./...` — sucesso (`ok postgrid/agent (cached)`).
- `bash -n` em todos os `*.sh`/`*.bash`; `node --check` nos três scripts locais; `git diff --check` — sucesso.
- `bash -n infrastructure/deploy/*.sh`: sucesso. `shellcheck` e `systemd-analyze` não estão instalados/disponíveis no macOS; as verificações desses binários ficam pendentes no Debian 13.
- Correção de visibilidade Maildir após revisão: `bash -n` passou; checagem estática confirmou `InaccessiblePaths=-/var/vmail` no unit base e `InaccessiblePaths=` + `ReadOnlyPaths=/var/vmail` + `AGENT_MAIL_ROOT` apenas nos drop-ins documentados em DEPLOY/SEGURANCA. `systemd-analyze` segue indisponível neste macOS.
- Item 4: `node --check infrastructure/local/preflight-lab.mjs` e `git diff --check` passaram. O preflight marcou Node 24.22.3, pnpm 11.10.0, cURL SMTP/IMAPS, espaço e portas como OK; bloqueou Docker ausente e OpenSSL 4.1.0, conforme requisitos documentados de OpenSSL 3. `bash -n` validou o bloco shell Mac, incluindo seleção de tarball por arquitetura e checksum, e os blocos Debian do laboratório.
- Item 5: `bash -n` passou nos quatro blocos de shell de `docs/ROLLBACK.md` e no bloco de shell de `docs/operacao.md`; `git diff --check` passou. A variável de escrita exige valor explícito, e os dumps incluem `postgrid_agent` apenas quando `1`. Backup/restore em banco real não foi executado: este host não tem runtime Docker/MariaDB e nenhuma infraestrutura real foi acessada.
- Item d: checagem estática por Node confirmou `compose.prod.yaml` usa fallback `0` e `mail-operations.ts` compara estritamente com `'1'`; `rg` confirmou que o unit base não define `MAIL_WRITE_ENABLED`, que só aparece no procedimento opt-in de escrita.

## Pedidos

- Nenhum até agora.

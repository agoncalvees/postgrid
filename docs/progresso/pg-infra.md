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

## Em andamento

- T1: compilação cruzada do agente, `go vet`/`go test`, revisão dos scripts de deploy, manifests de imagem, laboratório.

## Próximo passo

- Compilar o agente para linux/amd64 e linux/arm64 e rodar `go vet ./...` e `go test ./...`.

## Bloqueios

- Sem runtime de contêiner no host (`docker` ausente): `pnpm lab:up`, `lab:smoke` e `lab:test` não podem ser executados. Instalação de OrbStack/Docker Desktop é decisão do responsável.

## Pedidos

- Nenhum até agora.

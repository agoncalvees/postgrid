# Orquestração multi-agent · RC de homologação (30/11/2026)

Run Orca: `run_3fe77801b35b`. Branch de integração: `integracao/rc` (local, sem remoto). `main` contém somente a baseline importada e não recebe merge sem aprovação do responsável.

## Estado real auditado em 27/11/2026 (Mac ARM64)

- O pacote não era repositório git. Foi criado git local com a baseline `cb09c65` em `main` e a branch `integracao/rc`.
- Ausentes no host: Docker/Compose (nenhum runtime de contêiner instalado), Go, pnpm (há `corepack` e Node 24.22.3), Homebrew.
- O laboratório (`pnpm lab:up`, `pnpm lab:test`) e toda a homologação P0 de protocolos dependem de um runtime Docker. **Bloqueio externo**: requer instalação de OrbStack ou Docker Desktop pelo responsável.
- Funcionalidades já implementadas e com evidência estão em `STATUS.md`. Não refazer.

## DAG

```
T0 toolchain (infra) ──┬─> T2 validação nativa completa (QA) ──> T6 regressão final (QA)
                       ├─> T1 laboratório Docker (infra) [bloqueado: runtime] ──> T5 homologação de protocolos (QA)
                       └─> T3 backend/segurança (tech lead) ──┐
T4 frontend/UX (claude) ──────────────────────────────────────┴─> T7 integração e RC (tech lead)
```

## Agentes, worktrees e arquivos permitidos

| Agente | Papel | Pode editar | Não edita |
| --- | --- | --- | --- |
| Codex `pg-techlead` | Arquitetura, backend, segurança, integração | `agent/**`, `apps/web/src/server/**`, `apps/web/src/app/api/**`, `packages/**`, `docs/arquitetura.md`, `docs/agente.md`, `docs/SEGURANCA.md`, `STATUS.md`, `docs/orquestracao.md` | componentes visuais |
| Claude `pg-frontend` | Frontend e UX administrativo | `apps/web/src/components/**`, `apps/web/src/app/(panel)/**`, `apps/web/src/app/{entrar,ativar-gestor}/**`, `apps/web/src/app/globals.css`, `apps/web/src/app/layout.tsx`, `apps/web/src/i18n/**`, `apps/web/src/lib/**` (somente utilidades de UI), `DESIGN.md` | `server/**`, `api/**`, contratos |
| OpenCode/DeepSeek `pg-infra` | Toolchain, laboratório, deploy | `infrastructure/**`, `compose*.yaml`, `.github/**`, `docs/LABORATORIO.md`, `docs/DEPLOY.md`, `docs/ROLLBACK.md`, `docs/operacao.md` | código da aplicação |
| OpenCode/DeepSeek `pg-qa` | Testes e documentação de homologação | `tests/**`, `playwright*.config.ts`, `vitest.config.ts`, `docs/HOMOLOGACAO.md`, `docs/implementacao.md` | código da aplicação (abre achado para o dono) |

Mudanças fora do escopo: registrar no log de progresso e pedir ao dono do arquivo via tech lead.

## Continuidade

- Cada agente mantém `docs/progresso/<agente>.md` na sua worktree: feito, evidências (comando + resultado), em andamento, próximo passo, bloqueios. Commit a cada etapa concluída na própria branch.
- Se o coordenador Claude ficar indisponível, o Codex assume com `orca orchestration run-use run_3fe77801b35b` e passa a receber os `worker_done`.
- Se Claude (frontend) ou DeepSeek ficarem indisponíveis, o Codex lê `docs/progresso/<agente>.md` e o `git log` da branch do agente e continua dali, sem reiniciar.
- Integração: somente o tech lead faz merge das branches dos agentes em `integracao/rc`, depois de revisar o diff e rodar lint, tipos, Vitest, build e Go.

## Critérios de aceitação do RC

1. `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `go vet ./...`, `go test ./...` verdes em `integracao/rc` no Mac.
2. Playwright e2e verde contra build de produção; laboratório `lab:up` + `lab:test` verde quando houver runtime Docker.
3. Binários do agente Linux AMD64 e ARM64 compilados; imagens multi-arch quando houver Docker.
4. Escrita desabilitada por padrão no overlay de produção, verificada por teste.
5. `STATUS.md` e `docs/HOMOLOGACAO.md` com checklist presencial atualizado.

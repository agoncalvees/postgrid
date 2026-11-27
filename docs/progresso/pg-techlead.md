# Progresso · pg-techlead

## T3 · Backend e segurança

### Feito

- Revisei as rotas em `apps/web/src/app/api/**`, os serviços em `apps/web/src/server/**`, a validação de destino/mTLS do agente e os handlers Go.
- A revisão confirmou escopo de instalação/empresa/servidor/domínio derivado do PostgreSQL, autorização de papel no servidor, busca do agente apenas após escopo, UUID de operação persistido antes da chamada, reconciliação por recibo sem reenvio e limites de corpo/tempo/resposta. Não encontrei defeito reproduzível que justificasse alteração funcional nesta etapa.
- Não havia `docs/progresso/pg-frontend.md` nem pedidos ao backend publicados para atender nesta worktree.

### Evidências

- `pnpm lint` — passou.
- `pnpm typecheck` — passou.
- `pnpm test` — passou: 5 arquivos, 24 testes.
- `pnpm build` — passou; Next.js compilou e gerou rotas.
- `go vet ./...` em `agent/` — passou.
- `go test ./...` em `agent/` — passou (`postgrid/agent`, 0,586 s).
- `pnpm exec playwright test --list` — encontrou 4 testes; não executei e2e porque esta worktree não tem fixture/credenciais locais configuradas. A homologação e2e prévia permanece documentada em `STATUS.md`.
- `git branch --all --verbose` — no momento da auditoria, as branches `agente/pg-frontend`, `agente/pg-infra`, `agente/pg-qa` e `integracao/rc` ainda apontavam para a baseline `da0fbd1`; portanto não havia diff commitado disponível para revisão ou integração T7.

## P1 · Contrato de API e visão operacional

### Feito

- `packages/contracts` agora define `apiError`, códigos estáveis e status HTTP, os estados de escrita e o contrato de `overviewSummary`.
- As rotas de e-mail e de administração retornam envelope `{ code, message }` com mensagens pt-BR sem detalhes de exceção. Sessão, permissão, escrita desabilitada, escopo ausente, UUID usado, limite, entrada inválida, agente e PostgreSQL ficam distinguíveis. `POST /api/mailboxes` e `/api/aliases` não repetem alterações; o 202 indeterminado leva `code: agent_unavailable` para orientar reconciliação. Recusa 403 do agente em leitura/escrita é distinguida como `writes_disabled` no recibo da operação.
- `GET /api/overview` usa o actor autenticado, filtra empresas e domínios pelo escopo atual, limita a lista de servidores ao master/operator, consulta health mTLS com timeout de 2,5 s e cache em memória de 15 s, e expõe último resultado de auditoria apenas ao master.
- O overlay de produção tem teste Vitest para o fallback `POSTGRID_MAIL_WRITES:-0`, opt-in estrito `=== '1'`, habilitação explícita do writer Go e ausência de opt-in na unidade/base de configuração.
- Documentei o contrato, cache e limites do resumo em `docs/SEGURANCA.md`.

### Evidências

- `pnpm lint` — passou.
- `pnpm typecheck` — passou (`tsc` raiz e Next typegen/typecheck).
- `pnpm test` — passou: 6 arquivos, 27 testes; inclui contrato de erros, escopo/estado de escrita e padrão de produção somente leitura.
- `pnpm build` — passou; Next compilou 20 rotas, incluindo `/api/overview`.
- `go vet ./...` e `go test ./...` em `agent/` — passaram.
- `pnpm e2e` — tentou 4 testes; 3 falharam sem credenciais fictícias e o teste HTTP sem sessão não alcançou `localhost:3000` (`ECONNREFUSED`). Sem banco de fixtures local, não foi possível executar E2E autenticado.

### Próximo passo

- Integrar o commit desta etapa e adaptar `request-feedback.ts` e a visão geral do frontend para consumirem os códigos e o resumo operacional tipados.
- Integrar QA e infra após revisão; rodar novamente toda a suíte no RC.

### Em andamento / próximo passo

- Aguardar commits dos agentes paralelos; revisar diffs e integrar em `integracao/rc` quando disponíveis, sem tocar em `main`.
- Executar Playwright e2e após disponibilização das fixtures locais e, para T7, repetir a suíte completa na branch de integração.

### Bloqueios

- T7 depende de commits dos demais agentes e de ambiente local de e2e configurado. Nenhum desses insumos estava disponível nesta auditoria.

### Pedidos

- Sem pedidos ao backend registrados pelos demais agentes até esta etapa.

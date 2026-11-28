# pg-frontend · log de continuidade

Branch `agente/pg-frontend`. Escopo: componentes, páginas do painel, `entrar`, `ativar-gestor`, `globals.css`, `layout.tsx`, `i18n`, utilidades de UI em `lib`, `DESIGN.md`.

## Auditoria das telas (27/11/2026)

Prioridade para o piloto: P1 bloqueia uso diário, P2 confunde o operador, P3 polimento.

| Prio | Tela | Lacuna |
| --- | --- | --- |
| P1 | Caixas e aliases | `submitMailAction` converte 400/401/403/404/429 em `agent_rejected`; 409 (UUID já usado) vira "indeterminado". O operador não distingue escrita desabilitada, permissão negada, sessão expirada, limite e conflito idempotente. |
| P1 | Caixas e aliases | Nenhum aviso de modo somente leitura: sem escrita, os botões apenas somem. |
| P1 | Aliases, armazenamento, detalhe da caixa | Erro de leitura sempre "inventário indisponível"; 503 (agente fora) não é identificado; sem botão de tentar novamente em aliases e armazenamento. |
| P1 | Visão geral | Só três links com contagem; não mostra escrita, escopo, servidores nem domínios por servidor. |
| P2 | Caixas | Recibo "Operação concluída." não diz qual ação nem qual endereço; sem tom visual de sucesso/erro. |
| P2 | Aliases | Sem busca (o contrato `inventoryQuery` aceita `search`), sem contagem, formulário inline sem foco inicial; status de carregamento sem `role` consistente. |
| P2 | Todas as tabelas | Vazio igual para "sem registros" e "nenhum resultado para o filtro". |
| P2 | Shell | Sem indicação de escopo (todas as empresas vs. N vinculadas) e de modo de escrita; sem link "pular para o conteúdo". |
| P2 | Ativar gestor | Sem marca, descrição, confirmação de senha e dica de tamanho (catálogo `adminMessages.activation` existe e não é usado); texto fixo fora do i18n. |
| P3 | Armazenamento | Textos fixos fora do i18n; selects sem `id`. |
| P3 | Servidores | Só nome; sem contagem de domínios por servidor. |
| P3 | Entrar/2FA | Adequado; foco não volta ao campo de código ao trocar fator. |

## Feito

- `086c339` Caixas e aliases: `lib/request-feedback.ts` classifica respostas (400 inválido, 401 sessão, 403 permissão/escrita desabilitada, 404 escopo, 409 conflito idempotente, 429 limite; demais e rede ficam indeterminados com recibo consultável). `OperationNotice` mostra ação + endereço, tom (sucesso/aviso/erro), identificador e "Consultar recibo" também em 409; trata recibo ausente. Diálogo de caixa mostra endereço, efeito da ação, botão de confirmação específico, "Voltar", foco inicial. Aliases ganham busca (`search` já aceito por `inventoryQuery`), limpar busca, editor com título/efeito, rótulos acessíveis por linha, contagem/página. `ReadOnlyNotice` quando sem escrita. Linha de escopo (domínio, servidor, empresa).
- `91eb48f` Visão geral: estado de escrita, escopo da conta e papel, servidores, métricas, domínios por servidor com atalhos (caixas, aliases com escopo pré-selecionado, armazenamento), auditoria recente com falhas (master). Shell: link "Pular para o conteúdo", chips de escopo e modo de escrita na barra superior (layout passa `companies` e `writable`).
- `b87d682` Armazenamento: i18n (`i18n/storage.ts`), falha por domínio com motivo, totais só com leituras disponíveis, cobertura, aviso de truncamento em 40 domínios, atualizar, selects com `id`. `Catalog`: vazio vs. busca sem resultado, contagem com `aria-live`, "página X de Y". Ativar gestor: marca, descrição, confirmação de senha, dica, convite expirado (410/`expired`) e catálogo `adminMessages.activation`.
- `255849d` Servidores com contagem de domínios; foco automático no campo de código ao trocar fator 2FA; seção "Estados e feedback" em `DESIGN.md`.
- Componentes novos: `components/ui/state.tsx` (`Loading`, `Failure`, `Success`, `Empty`, `ReadOnlyNotice`), `i18n/feedback.ts`, `i18n/aliases.ts`, `i18n/overview.ts`, `i18n/storage.ts`.

## Evidências (27/11/2026, Mac ARM64, `PATH=$HOME/.local/bin:$PATH`, pnpm 11.10.0)

- `pnpm install --frozen-lockfile`: Done in 9.8s.
- `pnpm lint`: sem erros (após cada commit).
- `pnpm typecheck`: `tsc --noEmit` raiz + `next typegen && tsc --noEmit` web, sem erros.
- `pnpm test`: 5 arquivos, 24 testes Vitest passaram.
- `pnpm build`: `Compiled successfully`, 19 rotas geradas.
- Playwright não executado: exige PostgreSQL/MariaDB com fixtures e build servido; fica com `pg-qa`. Seletores usados pelos e2e existentes (`Visão geral`, `Buscar por endereço`, `Domínio` exato, `Anterior`/`Próxima`, `Senha` exato no login, links de navegação, `Instalação`) foram preservados.
- Não houve inspeção visual no navegador (sem banco local para subir o painel autenticado).

## Em andamento

Nada em execução.

## Próximo passo

1. Quando o tech lead publicar `apiError` e `/api/overview` em `packages/contracts`: trocar `mailWriteFailure`/`readFailureMessage` para ler `code` do corpo (mantendo status como fallback; 202 indeterminado continua com recibo consultável); distinguir `writes_disabled` de `forbidden` em `feedback.write`; visão geral consumir `writes` (estado) e `servers[].health`/`checkedAt`, com aviso para `agent_read_only` e `unavailable`.
2. Inspeção visual em 1440px e 375px com o painel autenticado (laboratório ou banco local) e Playwright do QA.
3. P3 restantes: auditoria com filtro por resultado; ações de caixa direto na linha da tabela; persistir busca/página na URL.

## Bloqueios

- Sem banco administrativo local nesta worktree para validar visualmente e rodar Playwright.

## Pedidos ao backend (tech lead)

Combinado com `ctx_eaa2f914cb4a` (msg_3b0feba98d15, aceito):
1. Erro tipado `apiError = { code, message }` nas rotas `/api/mailboxes`, `/api/aliases`, `/api/storage`, `/api/mail-operations`: `session_expired` 401, `forbidden` 403, `writes_disabled` 403, `scope_missing` 404, `operation_used` 409, `rate_limited` 429, `invalid_request` 400, `agent_unavailable` 503, `inventory_unavailable` 503. Autorização inalterada (derivada do actor).
2. Estado de escrita `enabled | installation_disabled | role_denied | agent_read_only` em vez de boolean.
3. `GET /api/overview`: `{ writes, scope: { companies: number | 'all' }, servers: [{ id, name, domains, health, checkedAt }], domains, lastAudit? }`; servidores só master/operator; health com timeout e falha isolada.

## Pedidos ao QA (pg-qa)

- Testes unitários para `apps/web/src/lib/request-feedback.ts` (`mailWriteFailure`, `readFailureMessage`) em `tests/unit` (fora do meu escopo).
- E2E: aviso "Somente leitura" com `POSTGRID_MAIL_WRITES` desligado; recibo "Caixa postal criada: x@dominio." após criação; 409 mostra "Consultar recibo"; busca de aliases; ativação com senhas diferentes mostra "As senhas devem ser iguais.".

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

(ver seções abaixo, atualizadas a cada commit)

## Evidências

## Em andamento

## Próximo passo

## Bloqueios

## Pedidos ao backend

## Pedidos ao QA

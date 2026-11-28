# Redesign piloto: shell, Visão geral e Empresas

Base RC `6c9b981` + fundação `480081f` (aplicada aqui como `6af64bc`, só para validar; não integrar de novo). Worktree `pg-redesign-piloto`, dispatch `ctx_d13991a3ec46`.

## Entregue

- **Shell** (`components/shell.tsx`): sidebar branca de 256 px com separador `border-secondary`, grupos Inventário/Segurança, `NavItemBase` oficial e `RouterProvider` do React Aria ligado ao App Router. O rodapé mostra a instalação, o escopo, o estado de escrita, o perfil (`Avatar`) e Sair (`ButtonUtility`). No mobile há cabeçalho fixo, gaveta modal acessível (Esc e foco preso) e uma faixa "Somente leitura". O skip link foi mantido. Visibilidade por papel inalterada: servidores aparecem para master e operador, auditoria só para master.
- **PageHeading**: título `text-display-xs`, descrição `text-tertiary` e o slot opcional `actions`. A API anterior continua compatível.
- **Brand**: mesma API, tokens oficiais. O login e a ativação herdam a marca.
- **Visão geral**: quatro métricas reais (empresas, domínios, servidores com agente, escrita) em grade com divisórias. Tabela oficial "Domínios por servidor" com badge de saúde e atalhos. EmptyState quando não há domínios. Auditoria recente (master) com falhas em tabela. Sem gráficos.
- **Empresas**: abas Empresas/Gestores/Convites, com uma única tabela montada por vez. Cada tabela densa (`TableCard` sm) tem busca sem acento, paginação pt-BR de 10 linhas e ações por linha. Os formulários ficam em modais (`FormModal` sobre o Modal oficial): cadastrar e editar empresa, criar gestor, gerar convite com cópia do link e gerenciar gestor (vincular, revogar vínculo e desativar com confirmação inline; reativar). A revogação de convite pede confirmação em modal. Comandos e mensagens de erro são os mesmos de `AdminForm`, enviados para `/api/admin`. A autorização permanece no servidor e o diretório só é carregado para o master.
- **Adapters** em `components/redesign/`: `admin-command` (hook e form), `form-modal`, `native-select`, `table-pagination`, `overview-panels`, `aria-router` e `copy` (textos novos em pt-BR).

## Validação

- `pnpm typecheck`, `pnpm lint` (0 erros; avisos `<img>` só em arquivos oficiais), `pnpm build` e Vitest 36/36 passaram.
- Go não foi executado porque o binário `go` não existe nesta máquina. O agente não foi alterado.
- Teste não destrutivo no dev local (porta 3104, banco de dev vazio): seletores de login e E2E, Instalação, Sair, Configurações, skip link, navegação client-side, `aria-current`, abas por teclado, modais com Esc, Cancelar e validação nativa, e menu mobile. Sem overflow em 1440 e 390 px.

## Pendências

1. **E2E `getByRole('table')`**: o `Table` oficial (React Aria) expõe `role="grid"`. `tests/e2e/inventory.spec.ts` (linhas 20 e 44) e `tests/lab/admin.spec.ts` (linhas 22, 48 e 49) precisam usar `getByRole('grid')` em /empresas. Os testes estão fora do escopo deste piloto.
2. A suíte Playwright não rodou: o banco de dev compartilhado está vazio e não tem a conta de gestor. O estado populado (tabela densa com linhas e o modal Gerenciar) também não teve captura.
3. Revisar no gate o tom do `bg-overlay` e o dark mode, que não foi exercitado.

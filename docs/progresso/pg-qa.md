# Continuidade pg-qa · transferência Codex · 27/11/2026

## Transferência

OpenCode/DeepSeek interrompeu a tarefa por limite gratuito antes de registrar commit. O log anterior não existia no checkout (`docs/progresso/pg-qa.md` ausente); esta entrada registra a transferência de modelo e o estado encontrado na branch `agente/pg-qa`. O tech lead já havia comprovado lint, typecheck, 24 Vitest, build, `go vet` e `go test`; não repeti essa validação básica.

## Feito nesta etapa

- Acrescentei testes Vitest para origem de navegador, `Sec-Fetch-Site`, conteúdo JSON inválido/ausente e limite do corpo. O Vitest precisa mapear `server-only` para shim vazio de teste, pois importar o módulo de fronteira fora de Next lançava exceção antes do teste.
- Acrescentei testes Go para modo de escrita desabilitado, validação de endereços e destino de alias entre domínios.
- Ampliei os specs do laboratório com escopos de aliases/storage e tentativas administrativas por operador; o spec de protocolos exercita ciclo/entrada inválida de alias, troca de senha, suspensão com sessão IMAP aberta, reativação, atualização/remoção de alias e continuidade SMTP/IMAP com `web` e `agent` parados.
- Ampliei o checklist presencial com comandos Debian 13 AMD64, diretório protegido para evidências, critérios de aprovação e rollback por etapa.

## Evidências executadas

- `pnpm exec vitest run tests/unit/http-boundaries.test.ts` — passou, 1 arquivo / 2 testes. Uma tentativa inicial falhou antes de coletar testes ao importar o guard `server-only`; o shim de Vitest corrigiu o ambiente de teste.
- `(cd agent && go test ./...)` — passou (`postgrid/agent`, 0,659 s).
- `pnpm exec playwright test -c playwright.lab.config.ts --list` — passou; descobriu 6 testes em 3 arquivos, incluindo os novos cenários de protocolo.
- `docker --version` — indisponível (`command not found`); não executei os testes de protocolo. O runtime Docker continua bloqueio externo já identificado em `docs/orquestracao.md`.

## Em andamento / pedidos

- Não alterei código de aplicação. Nenhum pedido a outro dono de arquivo nesta etapa.
- A execução integral do laboratório, em particular a sessão IMAP já aberta durante suspensão e o e-mail com Postgrid parado, aguarda Docker Engine local.
- As respostas parciais e timeouts do agente ainda não têm teste de transporte dedicado; investigar possibilidade de teste sem mudar código de aplicação.

## Próximo passo

Com Docker disponível, executar `pnpm lab:up`, `pnpm lab:test` e `pnpm lab:down`; registrar saídas sanitizadas e ajustar os specs conforme comportamento observado. Em seguida executar novamente a suíte de validação final em `integracao/rc` pelo tech lead.

## Bloqueios

- Sem Docker no host Mac ARM64, T5 não tem evidência de execução. A suíte foi apenas descoberta pelo Playwright.

## Aditivo · pedidos do pg-frontend

- Base de referência lida sem merge: `git show 2d04d60:apps/web/src/lib/request-feedback.ts` e `git show 086c339:...`; o código e as mensagens ainda não existem no checkout `agente/pg-qa`, mas estão no commit de implementação do frontend `086c339`.
- Acrescentei testes unitários para 401, 403, 409, 429, 503 e textos de escrita desabilitada/somente leitura; cenários e2e para aviso somente leitura (execução requer `POSTGRID_MAIL_WRITES=0`), sucesso com endereço da caixa, consulta de recibo após 409 e confirmação de senha divergente na ativação.
- `./node_modules/.bin/vitest run tests/unit/request-feedback.test.ts` em worktree temporária destacada de `086c339`, com apenas teste/configuração copiados — passou, 6 testes. A primeira tentativa com `pnpm exec` nesse worktree falhou ao tentar instalar/recriar `node_modules` sem TTY; usei o binário Vitest já instalado e removi a worktree temporária.
- `pnpm exec playwright test --list` — passou, 5 testes em 3 arquivos. `pnpm exec playwright test -c playwright.lab.config.ts --list` — passou, 7 testes em 3 arquivos. `git diff --check` passou.
- A solicitação do frontend acrescentou expectativa de recibo após criação, teste visual do 409 seguido de recibo 404, aviso somente leitura em caixas e aliases, e erro de confirmação divergente no convite. `pnpm exec eslint` nos arquivos alterados passou (aviso informativo de detecção da versão React).
- Execução real dos e2e ainda depende do build frontend integrado, banco/fixtures e runtime; Docker permanece ausente. Não integrei nem alterei código de aplicação.

## Redesign · continuidade do QA do piloto 27/11/2026

- Retomada da worktree `pg-redesign-evidencia` após o limite do worker Codex. Branch dedicada `pg-redesign-qa` criada a partir do commit integrado `5d00483`; nenhuma alteração em `integracao/rc`, `redesign/untitled-ui` ou código do produto.
- Roteiro `../pg-infra/.local/redesign-evidence/qa/validar-piloto.mjs` executado contra `pg-redesign` (`redesign/untitled-ui` com os ajustes não commitados do arquiteto), build das 18:39, porta 3115, banco fictício `postgrid_redesign_15128a9e51ca`. Oito etapas passaram, sem ocorrências de console, página, rede ou HTTP. Evidência: `execucao-mwzirp7j-747fe4/resultado.json` e capturas 1440/390.
- Causa da falha anterior no cadastro: o componente oficial `Label` inclui `*` no nome acessível dos campos obrigatórios. O roteiro passou a casar por prefixo (`/^Nome\b/`, `/^Identificador\b/`, `/^E-mail\b/`, `/^Senha inicial/`). Ajuste de seletor do teste, sem defeito de produto.
- `tests/e2e/inventory.spec.ts` e `tests/lab/admin.spec.ts` passaram a usar `grid`, `rowheader` e `gridcell` da tabela oficial em Empresas; commit `0c89bb7`. O patch também está em `../pg-infra/.local/redesign-evidence/qa/seletores-empresas.patch`, validado com `git apply --check` na worktree integrada antes do commit.
- Validação nesta branch: `pnpm typecheck`, `pnpm lint` (0 erros, 7 avisos `<img>` em componentes oficiais), `pnpm test` (36/36), `pnpm build`, `pnpm exec playwright test --list` (5 testes), `go vet ./...` e `go test ./...`. Não havia Go no `PATH` do shell; usei `/Users/arthurgoncalves/.local/go/bin/go`.
- Pendência: o gate visual e a aprovação das mudanças continuam com o responsável; a execução e2e autenticada dos specs ajustados depende das credenciais e do banco de fixture completos.

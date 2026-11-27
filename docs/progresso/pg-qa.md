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

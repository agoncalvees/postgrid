# Postgrid · MVP e homologação

Base `62a68e9`. Branch local `codex/mvp-homologacao`. O host desta sessão é Windows x86-64. O ambiente de desenvolvimento solicitado é macOS ARM64 e o alvo presencial é Debian 13 AMD64.

## Plano e entrega

- P0. Operações de caixas, política de escrita, autorização, auditoria, recibos e laboratório isolado. Escrita exige opt-in no painel e no agente.
- P1. Empresas, provisionamento e revogação de gestores, cadastro e descoberta de agentes, vínculos de domínios, aliases locais e cache de uso do Maildir.
- P2. Overlay de produção, proxy HTTPS, instalador Linux, unidade systemd, preflight de leitura, operação e rollback.

## Decisões

- O schema legado `mailserver` foi preservado. As migrations do painel operam somente sobre PostgreSQL. O schema separado `postgrid_agent` permite gravar a mutação e o recibo na mesma transação MariaDB.
- O painel autoriza a empresa e deriva o ID legado pelo par servidor e domínio. A repetição de UUID tem tratamento explícito. Após perda da resposta, o painel consulta o recibo sem repetir a mutação.
- Aliases novos usam um único destino do mesmo domínio e precisam terminar numa conta ativa. A trava MariaDB serializa alterações pelo Postgrid. Alterações de outros sistemas ficam fora dessa trava.
- A coleta Linux abre o Maildir por descritores sem seguir links ou montagens descendentes. Mede metadados em segundo plano e expõe quando a leitura é parcial. A janela depende da configuração do agente e o volume do laboratório é montado somente para leitura.
- O fluxo de produção começa com escrita de e-mail desabilitada. Nenhuma infraestrutura da empresa foi acessada.

## Evidências desta sessão

- `pnpm lint`, `pnpm typecheck`, `pnpm test` (24 Vitest), `pnpm build`, `go test ./...` e `go vet ./...` executados.
- Quatro testes Playwright de MVP passaram contra o build de produção em Windows, com criação e convite de gestor, escrita e concorrência de caixas, origem HTTP, operador e escopo. O teste Docker de protocolos foi mantido na suíte integral e ficou fora desta execução nativa.
- A suíte de regressão Playwright passou em execução isolada (4/4), incluindo TOTP. Uma primeira rodada em paralelo com a suíte do MVP falhou no login do caso TOTP.
- Binários do agente foram compilados para Linux AMD64 e ARM64. O teste específico de Maildir foi compilado para Linux e sua execução ficou pendente.
- PostgreSQL e MariaDB 11.8.6 nativos com fixtures. Migration e seed executados em um banco administrativo local dedicado.
- Requisições diretas mTLS ao agente com MariaDB real confirmaram criação, redefinição, suspensão e reativação, duplicidade, isolamento de domínio, recibo e reenvio idempotente com o mesmo UUID. Confirmaram criação, listagem e remoção de alias e recusa de ciclo.
- `docker compose config --quiet` passou para a distribuição de produção com parâmetros fictícios e para a composição do laboratório. `bash -n` passou em sete scripts. Os manifests conferidos de MariaDB 11.8.6 e Roundcube 1.6.20 oferecem AMD64 e ARM64.
- O diretório `.local` contém certificados, credenciais fictícias e binários de verificação e está fora do Git.

## Pendências de homologação

- Subir e executar integralmente `pnpm lab:up` e `pnpm lab:test` em Engine Linux no Mac ARM64 e conferir a execução AMD64. O host Windows não tem Docker Engine operacional.
- Confirmar no laboratório a autenticação dos três esquemas legados, limites de senha no Dovecot alvo, Roundcube, fluxo SMTP/LMTP, primeira criação do Maildir e consumo após entrega. O teste de protocolos está incluído e exige os serviços reais.
- Exercitar falhas dos serviços, sessões IMAP já abertas, endereços com aliases para caixas suspensas e o tratamento de mensagens que já estavam em fila.
- Exercitar reinicialização, falha e independência do e-mail com o Postgrid desligado. Ensaiar backup, restauração e rollback antes do piloto.
- Realizar as verificações locais de [HOMOLOGACAO.md](docs/HOMOLOGACAO.md) em 30/11/2026 e obter aprovação para qualquer escrita em ambiente real.

## Orquestração 27/11/2026 (Mac ARM64)

- Git local criado: baseline `cb09c65` em `main`, integração em `integracao/rc`. Plano, DAG, donos de arquivos e regras de continuidade em [orquestracao.md](docs/orquestracao.md).
- Run Orca `run_3fe77801b35b` com quatro agentes em worktrees próprias: `pg-techlead` (Codex, dispatch `ctx_1601b9629ccd`), `pg-frontend` (Claude, `ctx_ce0cf31db5fe`), `pg-infra` (OpenCode/DeepSeek v4.1 flash, `ctx_4998735b3b56`), `pg-qa` (OpenCode/DeepSeek v4.1 flash, `ctx_5378a5ff2857`).
- Bloqueio externo: o host não tem runtime Docker. `lab:up`, `lab:test` e a homologação de protocolos (SMTP, IMAP, LMTP, Roundcube) aguardam instalação de OrbStack ou Docker Desktop pelo responsável. Go e pnpm são instalados em espaço de usuário por `pg-infra`.
- 27/11: os workers OpenCode/DeepSeek atingiram o limite de uso gratuito. Infra e QA foram transferidos para Codex nas mesmas worktrees (`ctx_50d6eea5475a`, `ctx_30648a164a16`). Para voltar a usar DeepSeek é preciso conectar um provedor pago ao OpenCode.

## Integração incremental RC · 27/11/2026

### Entregas e decisões

- Branch atual `integracao/rc`; nenhum merge ou alteração em `main`. Frontend até `2d04d60` integrado em `75fd492` e `33822ce`; QA até `8d38391` em `5d4b57a`; infra até `516e1f7` em `8c048d9`; backend P1 `b2d74eb` em `d9f47bc` e ajuste de escopo `ab11f69` em `e79eb8b`. O primeiro commit de toolchain Go/pnpm da infra (`b5bf676`) está em `6f0dd7e`.
- O backend publica `apiError` com códigos estáveis, mantém os status HTTP e fornece `GET /api/overview` com estado de escrita, contagem de escopo e dados operacionais. Domínios e servidores são filtrados pelo actor; a saúde mTLS é cacheada por 15 s, e nome/ID de servidores e auditoria permanecem restritos aos papéis autorizados. O resumo de saúde do gestor consulta somente servidores que hospedam seus domínios, sem expor identificadores ou nomes de servidor.
- O painel agora interpreta os códigos do envelope para distinguir sessão expirada, permissão, escrita desabilitada, escopo, conflito/recibo, limite e indisponibilidade do agente; visão geral apresenta estado de escrita, escopo e saúde por servidor.
- O unit base do agente executa sem privilégios e torna `/var/vmail` inacessível. Coleta de armazenamento requer drop-in opt-in, ACL revisada e montagem somente leitura. Revisão estática confirma que o instalador Debian 13 não habilita Maildir por padrão.
- Teste automatizado `tests/unit/production-write-default.test.ts` confirma fallback `${POSTGRID_MAIL_WRITES:-0}`, opt-in estrito `=== '1'` no painel e `MAIL_WRITE_ENABLED == "1"` no agente; unit base e exemplo de ambiente não ativam escrita.
- O lint encontrou imports não usados em `infrastructure/local/verify-images.mjs`; removidos no candidato antes do merge de infra.

### Evidências no candidato integrado

- `pnpm lint && pnpm typecheck && pnpm test && pnpm build && (cd agent && go vet ./... && go test ./...) && git diff --check` — passou após os merges de techlead e infra; Vitest: 8 arquivos e 36 testes; Next build: 20 rotas, incluindo `/api/overview`; `go vet` e `go test` passaram. Repetido após remover os imports não usados; lint terminou sem avisos.
- Na worktree `pg-techlead`, a mesma sequência completa passou para o ajuste de escopo do gestor antes do merge.
- `bash -n infrastructure/deploy/*.sh`, `node --check` nos scripts locais `lab.mjs`, `preflight-lab.mjs`, `verify-images.mjs`, e `pnpm exec playwright test --list` passaram; Playwright descobriu 5 testes em 3 arquivos.
- `pnpm e2e` executou 5 testes: 4 falharam por falta das credenciais fictícias e do painel local (`ECONNREFUSED localhost:3000`); 1 teste de escrita foi pulado com escrita desabilitada. Não há evidência e2e autenticada neste host.

### Pendências e bloqueios

- Neste Mac, `shellcheck`, `systemd-analyze` e Docker não estão instalados. Permanecem pendentes `shellcheck` e `systemd-analyze verify` em Debian 13, ensaio de instalação/restore/rollback, laboratório de protocolos e e2e com banco, servidor e credenciais fictícias. Não foi acessada infraestrutura real.
- Nenhum commit novo dos agentes estava pendente após integrar os heads reportados (`pg-frontend 2d04d60`, `pg-infra 516e1f7`, `pg-qa 8d38391`). Próximo passo é executar HOMOLOGACAO.md quando o ambiente Debian/Docker e fixtures estiverem disponíveis.

## Piloto visual V2 · 28/11/2026

- A worktree `pg-redesign-evidencia`, na branch `pg-redesign-qa`, reúne App Shell, Visão geral, Empresas, modal Nova empresa e Auditoria. Claude implementou o shell e a Visão geral. O worker Codex implementou Empresas e o formulário. A integração incluiu o catálogo de auditoria, a gaveta, a coleta de uso e a revisão de acessibilidade.
- A V1 foi executada a partir de `df6cbc4`. A [galeria local](.local/v2-evidence/index.html) apresenta 56 capturas em 1280 × 800, 1440 × 900, 1920 × 1080 e 390 × 844. O conjunto inclui instalação inicial, registros preenchidos, identificador duplicado e agente indisponível com coleta parcial. Os PNGs e relatórios de verificação ficam em `.local/v2-evidence/`.
- A revisão encontrou sobreposição de colunas na Auditoria, contraste insuficiente no erro do formulário e métricas que ocupavam a primeira dobra móvel. O piloto incorpora as correções de largura, contraste, semântica da gaveta e ordem dos conteúdos.
- Passaram lint com sete avisos preexistentes de imagens do Untitled UI, typecheck, build, 36 testes Vitest e `go vet`/ `go test`. O Playwright passou nos cinco testes de regressão e no fluxo de cadastro pelo modal, descoberta de domínios e ativação por convite. O teste adicional de Auditoria confirmou que nomes de outra instalação ficam indisponíveis. O axe registrou zero violações nas 22 verificações dos estados a 1440 e 390 px.
- As capturas usam PostgreSQL administrativo isolado e respostas fictícias por mTLS em loopback. A escrita de e-mail fica desabilitada. A infraestrutura da TRIADE e o schema `mailserver` ficaram fora do laboratório.
- O laboratório Docker de protocolos SMTP, IMAP, LMTP e Roundcube segue pendente neste host.
- A propagação do padrão para as demais páginas depende da aprovação visual. As mudanças permanecem na worktree, sem publicação na main.

## Postgrid V3 · Gate 1 · 28/11/2026

- O [laboratório](http://127.0.0.1:3422/prototypes/postgrid-v3) demonstra Índice, Editorial e Estações nos contextos global e de empresa. Inclui detalhe navegável de empresa, auditoria com expansão inline e configuração inicial ilustrada. A rota retorna HTTP 404 no build padrão e funciona no build local com `POSTGRID_V3_PREVIEW=1`.
- A [revisão do Gate 1](docs/postgrid-v3/gate-1.md) reúne a comparação, as fontes, a matriz de interações, 30 capturas V3 e seis novas capturas de baseline V2. O [inventário de arte](docs/postgrid-v3/arte.md) contém os três originais do ImageGen, as versões web e os prompts. A fundação está condicionada ao Gate 1 no run `run_afa5a1938652` do Orca.
- Passaram lint com sete avisos preexistentes do Untitled UI, typecheck, build, 36 testes Vitest, `go vet`, `go test` e cinco testes Playwright no build novo. A primeira execução contra o processo anterior da V2 falhou em inventário e TOTP. A execução no build novo passou os dois fluxos. O [laboratório V3](docs/postgrid-v3/evidencias/verificacao.json) passou 92 verificações de estado e layout em 320, 390, 1280 e 1440 px, com 32 execuções axe sem violações.
- O laboratório de protocolos SMTP, IMAP, LMTP e Roundcube segue pendente neste host sem Docker. A direção visual, os assets P0 e a migração dependem das aprovações previstas.
- A navegação **Índice** foi aprovada e registrada em [DESIGN.md](DESIGN.md). A revisão rejeitou as três pranchas iniciais e definiu a linguagem Swiss Technical com identidade do Postgrid. [Estudos, prompts e capturas](docs/postgrid-v3/arte-swiss-technical.md)
- A segunda rodada passou lint com os mesmos sete avisos do Untitled UI, typecheck, build, 36 testes Vitest, Go e cinco testes Playwright. A [verificação do laboratório](docs/postgrid-v3/evidencias/swiss-technical/verificacao.json) cobre 108 estados, 36 execuções axe sem violações e 38 capturas. O Gate 1 de arte no Orca aguarda a escolha entre Corte modular e Camadas axonométricas para liberar a fundação.

## Postgrid V3 · Pilotos e Gate 2

- O Gate 1 aprovou **Índice + Swiss Technical, Corte modular**. A V3 roda em `pg-v3-pilotos`, com a V2 e o explorador preservados na worktree `pg-redesign-evidencia`. [Dossiê dos pilotos](docs/postgrid-v3/gate-2.md)
- O Gemini entregou as duas visões gerais e a configuração inicial. O Sonnet entregou a exploração de Empresas e Auditoria. A cota do Sonnet foi atingida no retorno da revisão. O coordenador preservou o checkpoint, restringiu os campos do detalhe por papel e integrou a expansão com tabela semântica e foco retido.
- O [pacote P0](docs/postgrid-v3/arte-p0.md) tem quatro originais PNG e quatro WebP para login, primeiro servidor, instalação pronta para vincular domínios e primeiros passos da empresa. A validação usa PostgreSQL de laboratório e agente mTLS local, com escrita de e-mail desativada.
- A primeira rodada autenticada encontrou uma falha de serialização de ícones React e seletores antigos no Playwright. As correções foram exercitadas no build dos pilotos. Em uma tentativa inicial de captura, o snapshot de erro do Playwright mostrou uma senha fictícia do laboratório. O capturador passou a limpar o campo e registrar apenas o status HTTP se o login falhar.
- O Gate 2 `gate_7af2ee4592f5` do Orca condiciona a migração restante à aprovação visual. Os protocolos SMTP, IMAP, LMTP e Roundcube continuam pendentes neste host sem Docker.
- Validação final dos pilotos: lint com sete avisos preexistentes, typecheck, build, 36 Vitest, Go e sete Playwright aprovados. As 28 capturas em 390, 1280 e 1440 px incluem estados preenchidos, vazios e de falha. O axe executou 19 verificações sem violações. [Evidência](docs/postgrid-v3/evidencias/pilotos/verificacao.json)
- Gate 2 aprovado. Publicação dos pilotos na main de `agoncalvees/postgrid` autorizada. Servidores, domínios, caixas, aliases, armazenamento e segurança continuam na trilha de migração.

## Postgrid V3 · Migração dos recursos · 28/11/2026

- A migração dos recursos restantes foi concluída na worktree `pg-v3-pilotos`: servidores, domínios, caixas postais, aliases, armazenamento, segurança da conta e ativação de gestor. O [dossiê da migração](docs/postgrid-v3/migracao.md) registra escopo, decisões e evidências.
- Servidores e domínios ganharam detalhe com URL estável e validação de escopo no servidor. Caixas passaram a ter detalhe próprio com badge de situação. Os componentes compartilhados `Catalog`, `AdminForm` e os estados de consulta adotaram os controles aprovados, sem dependência de `lucide-react` no painel.
- O estado vazio de domínios e servidores usa marcação estática: subcomponentes de `EmptyState` são client components e não funcionam como filhos diretos de um Server Component. O agente fictício do laboratório passou a responder `/v1/mailbox`, necessário para o detalhe da caixa.
- Os testes de inventário e TOTP foram ajustados ao novo papel da tabela (`grid`) e ao rótulo exato de "Senha", distinguindo o campo do botão de visibilidade.
- Validação: lint com sete avisos preexistentes, typecheck, build, 36 Vitest e sete Playwright aprovados. O [verificador da migração](docs/postgrid-v3/verify-migration.mjs) registrou 36 capturas em 1440 e 390 px, com 36 execuções axe sem violações, em três bancos de laboratório e escrita de e-mail desabilitada.
- O laboratório Docker de SMTP, IMAP, LMTP e Roundcube segue pendente neste host sem Docker. Nenhuma infraestrutura real foi acessada.

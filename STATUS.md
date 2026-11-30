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

## Compatibilidade com o Papa1 · 30/11/2026

A homologação presencial encontrou divergências entre o schema simulado e o MariaDB real. Esta entrega corrige a compatibilidade para uma nova sessão **somente leitura**. Nenhum acesso ao Papa1 foi feito, o schema legado não foi alterado e só foram usados dados fictícios.

### Mudanças

- **Identificadores.** O agente Go usa `uint32` para `virtual_domains.id` (`INT UNSIGNED`) e `uint64` para caixas e aliases (`BIGINT UNSIGNED`). Esses IDs trafegam na API como texto decimal canônico (`json:",string"`), porque passam de 2^53. Contratos TypeScript: `legacyDomainId` de 1 a 4294967295 e `resourceId` em texto validado até 18446744073709551615. PostgreSQL: migration `0003_legacy_unsigned_identifiers` muda `legacy_id` para `bigint` com limite e `resource_id` para `numeric(20,0)` com limite. Recibos em `postgrid_agent` passam a `INT UNSIGNED`/`BIGINT UNSIGNED`, com `ALTER` idempotente. Novos IDs são lidos pela chave única, e não por `LastInsertId`, que é `int64` em `database/sql`.
- **Fixtures.** `01-schema.sql` reproduz o schema real: InnoDB, `UNSIGNED`, `VARCHAR(255/320)`, `UNIQUE(source, destination)` e chaves estrangeiras. O servidor A ganhou um alias com dois destinos. O servidor B usa domínio `4000000002`, caixas acima de 2^53 e aliases próximos do limite de `BIGINT UNSIGNED`. Escopos do laboratório, seed e testes de laboratório foram alinhados.
- **Preflight.** As verificações MariaDB exigem a estrutura real e informam contagens agregadas: colunas que aceitam `NULL`, origens com vários destinos e IDs acima de 2^53 ou 2^31 − 1. O esquema de senha é avaliado em cada `passdb sql` a partir de `doveconf -n`, por [dovecot-passdb-scheme.awk](infrastructure/deploy/dovecot-passdb-scheme.awk), em vez do `default_password_scheme` global. O parser só emite nome e esquema.
- **Aliases com vários destinos.** A listagem mostra todas as linhas e marca a origem repetida na página. O agente permite remover uma linha e recusa, com `alias_multiple_destinations`, a edição de uma linha do grupo e cadeias novas que passem por ele. Endereços legados de até 320 caracteres são aceitos na leitura e como testemunha de concorrência. Colisões com o índice composto viram `address_conflict`, e não 503. `active` nulo é tratado como suspenso, como nos filtros `active = 1` do Postfix e do Dovecot.
- **Escrita.** Continua desabilitada por padrão nas duas pontas, coberta por `production-write-default.test.ts` e pelo teste Go do handler sem escritor.

### Evidências neste host (Windows x86-64, sem Docker)

- `pnpm lint`: 0 erros, 7 avisos preexistentes do Untitled UI. `pnpm typecheck` e `pnpm build` passaram.
- `pnpm test`: 13 arquivos e 50 testes Vitest. Os novos `legacy-identifiers.test.ts` e `preflight-legacy.test.ts` cobrem os limites, a precisão acima de 2^53, endereços de 320 caracteres, o parser do Dovecot e as expectativas do preflight.
- Go 1.25.14 (toolchain oficial com checksum conferido, em diretório temporário): `gofmt`, `go vet ./...` e `go test ./...` com 15 testes passaram, além de `go vet` e build para Linux AMD64. `-race` exige cgo e ficou para a CI.
- `bash -n` no preflight e `node --check` no smoke do laboratório passaram. `drizzle-kit generate` produziu somente a migration 0003.
- Playwright: `--list` encontrou 9 testes e2e e 7 de laboratório. Eles **não foram executados** aqui porque exigem PostgreSQL, agente e MariaDB.

### Ensaio isolado com MariaDB 11.8.6 nativo (Windows, loopback)

MariaDB 11.8.6 winx64 oficial, com checksum conferido, rodou em duas instâncias temporárias em `127.0.0.1`, uma para cada servidor do laboratório. O agente desta release foi compilado e chamado por mTLS TLS 1.3 com PKI fictícia. Fixtures, `write-plane.sql` e permissões por coluna foram carregados a partir do repositório. Nada saiu da máquina, e as senhas aleatórias ficaram só em arquivos temporários.

- **Preflight MariaDB.** O bloco SQL do script, extraído sem alteração, retornou `1` nas oito verificações nas duas instâncias. Contagens: um alias com vários destinos em cada servidor; no B, seis IDs acima de 2^53 e um domínio acima de 2^31 − 1. Contra o schema simulado anterior, quatro verificações retornaram `0`: IDs sem sinal, `domain_id` sem sinal, tamanhos e unicidade composta.
- **Upgrade do `write-plane.sql`.** Aplicado duas vezes sobre a tabela de recibos da versão anterior, com uma linha existente. As colunas passaram a `int unsigned`, `varchar(600)` e `bigint unsigned`, e a linha foi preservada.
- **Leitura, agente sem escrita.** O health informou `writes:false` e a escrita recebeu 403. A descoberta devolveu o domínio `4000000002`. A paginação de caixas e aliases foi exata com cursores `9007199254740993` e `18446744073709550003`. O detalhe da caixa `9007199254740993` foi correto. A busca devolveu as duas linhas do alias `equipe@`. Escopo trocado, ID de domínio acima de `UINT_MAX` e ID de caixa acima de `UINT64_MAX` foram recusados.
- **Operações, agente com credencial de escrita isolada.** Foram 18 verificações aprovadas. Caixa criada com ID `9007199254740998` e alias com ID `18446744073709550006`, ambos idênticos no recibo e no MariaDB. Suspensão pelo ID textual com reenvio idempotente e recibo durável. UUID reutilizado recebeu 409 e ID numérico JSON recebeu 400. Edição de linha do grupo e cadeia nova pelo grupo foram recusadas com `alias_multiple_destinations`. Origem existente recebeu `address_conflict` e destino suspenso recebeu `invalid_destination`. Remover uma linha do grupo foi aceito, e com destino único a edição voltou a ser aceita. Testemunha antiga recebeu `stale_alias`. O hash gravado usa `{BLF-CRYPT}$2y$12$`, conferido por consulta booleana, sem exibir o hash.
- Fora deste ensaio: Postfix, Dovecot, Roundcube, painel com PostgreSQL e Playwright.

### Pendências antes da sessão presencial

- Executar `pnpm lab:up` e `pnpm lab:test` em Engine Linux, que inclui as consultas com IDs largos pelo painel, o alias com vários destinos, a entrega SMTP a todos os destinos e o parser contra o `doveconf -n` dos contêineres. Executar a suíte e2e com `go test -race` na CI.
- Aplicar a migration 0003 no PostgreSQL administrativo da homologação antes de subir o painel. Em instalações com `postgrid_agent` já criado, reaplicar `write-plane.sql` somente se a escrita for autorizada no futuro.
- Seguir a seção [Release de compatibilidade com o Papa1](docs/HOMOLOGACAO.md#release-de-compatibilidade-com-o-papa1-somente-leitura) do roteiro presencial.

## Candidato de release Papa1 somente leitura · 30/11/2026

Pacote em [release/papa1-readonly/](release/papa1-readonly/README.md), versão `2026.11.30-papa1-readonly-rc1`. O arquivo de transferência e seu SHA-256 ficam em `release/`, gerados por [build-papa1-readonly.sh](infrastructure/release/build-papa1-readonly.sh). Nenhum servidor da TRIADE foi acessado. O pacote não contém credenciais, chaves, certificados ou dados reais, e não instala Docker, PostgreSQL nem outros serviços.

- **Build somente leitura.** Com `-tags readonly`, o agente sai com erro se `MAIL_WRITE_ENABLED`, `MAIL_WRITE_DSN_FILE`, `AGENT_MAIL_ROOT` ou um `AGENT_LISTEN` diferente de `127.0.0.1:8443` estiverem configurados. O padrão também é `127.0.0.1:8443`. `postgrid-agent --version` informa `(read-only)`, o instalador exige isso, e o log de início informa `writes false, storage false`. A build padrão mantém o comportamento anterior. A CI passa a testar as duas.
- **Binário.** Linux AMD64 estático, SHA-256 `6865e3da5506eb8388b4c47277bc4d8fc797ea3b1729dc1c5c2722bed5870926`, reprodutível em recompilação independente.
- **Pacote.** Instalador Debian 13 que confere o manifesto, o ELF e o modo somente leitura e não inicia o serviço. Unidade com usuário sem privilégios, `IPAddressDeny=any`/`IPAddressAllow=localhost`, `SocketBindAllow=tcp:8443` e filtro de syscalls. SQL de credencial com `SELECT` em 10 colunas. Script de provisionamento que não exibe a senha. Gerador de PKI. Procedimentos de certificados, túnel SSH e rollback. Preflight corrigido, `validar.sh` e relatório de testes.
- **Ensaio isolado** (MariaDB 11.8.6 nativo e agente `readonly` do mesmo código-fonte): 28/28 verificações de privilégio, com `password`, `INSERT`, `UPDATE` e `DELETE` recusados pelo próprio MariaDB; 20/20 do agente (único socket `127.0.0.1:8443`, outra CA, pin incompatível, sem certificado e TLS 1.2 recusados, escrita 403, armazenamento 503); 8/8 inícios recusados com configuração insegura. Detalhes em [RELATORIO-TESTES.md](release/papa1-readonly/RELATORIO-TESTES.md).
- **Correção encontrada no ensaio.** `SHOW GRANTS` imprime o hash da senha. `verificar-leitor.sql` passou a usar `information_schema` e `mysql.user` sem a coluna de senha.
- Suítes: lint com 0 erros, typecheck, build, 56 testes Vitest (incluindo `release-papa1.test.ts`), `go vet` e `go test` nas duas builds, e `bash -n` nos scripts.

### Pendências obrigatórias de validação em ambiente isolado

1. Migration PostgreSQL `0003_legacy_unsigned_identifiers` sobre cópia restaurada do PostgreSQL administrativo, com ensaio de rollback.
2. Integração do painel com o agente pelo túnel SSH. O painel recusa destinos de loopback fora do laboratório local e roda em contêiner; é preciso mudança de código ou de topologia e testes de pin, escopo, papéis e indisponibilidade.
3. Laboratório completo de protocolos (`pnpm lab:up` e `pnpm lab:test`), com SMTP, IMAP, LMTP, Roundcube e Playwright.
4. Binário Linux e unidade systemd num Debian 13 isolado: `systemd-analyze verify` e `security`, `shellcheck`, `instalar.sh`, `validar.sh`, `rollback.sh` e `provisionar-leitor.sh` executados de fato.
5. Túnel SSH restrito (`permitopen`) num `sshd` Debian isolado.

## Integração do painel por túnel SSH · 30/11/2026 (em andamento)

A autorização da TRIADE para o piloto somente leitura foi recebida. Nenhum servidor da TRIADE foi acessado. RC1 permanece congelada: arquivos somente leitura, conferidos contra o próprio `SHA256SUMS`, e o build recusa regerá-la. RC2 está em preparação em `release/papa1-readonly-rc2/`.

### Entregue e validado nesta estação (Windows 10, sem Docker)

- **Modo túnel do painel (`POSTGRID_AGENT_TUNNELS`).**
  - O operador configura um mapa estático de origem lógica para uma porta local em `127.0.0.1` ou `[::1]`.
  - O nome lógico não é resolvido por DNS e é o nome TLS conferido contra o SAN, junto com a CA e o pin.
  - Loopback continua bloqueado fora do mapa, configurações inválidas falham fechadas e redirecionamentos não são seguidos.
  - Modelo de ameaças em [TUNEL-PAINEL.md](docs/TUNEL-PAINEL.md). 15 testes novos em `agent-tunnel.test.ts`.
- **Correção de diagnóstico.** O painel mostrava "Não foi possível concluir a operação" para qualquer erro administrativo, inclusive agente indisponível, porque a API devolve códigos `snake_case`. O mapeamento foi corrigido em `admin-messages.ts`, com teste.
- **PostgreSQL 18.4 dedicado.** Binários oficiais EDB por HTTPS, que não são assinados nem têm checksum publicado (hash registrado: `7effe34c…7858`). Instância local em `127.0.0.1:55432`, com SCRAM e papéis `postgrid`/`postgrid_app` separados.
  - Migrations completas, incluindo a `0003`, aplicadas em bases limpas.
  - Atualização de uma base com 0000–0002 e dados no limite antigo (`2147483647`): 16/16 verificações, com dados preservados, tipos ampliados e limites `INT UNSIGNED`/`BIGINT UNSIGNED` aplicados pelo banco.
  - Comportamento documentado: `numeric(20,0)` arredonda `1.5`. O controle efetivo é o contrato da aplicação, que aceita só texto canônico.
- **Laboratório nativo** ([native-lab.mjs](infrastructure/windows/native-lab.mjs)): PostgreSQL dedicado, dois MariaDB 11.8.6 com o schema real e a credencial do pacote, o agente `readonly` como "Papa1", um segundo agente e túneis locais de laboratório.
- **Integração pela interface: Playwright aprovado.**
  - `tests/integration/tunnel.spec.ts`, 8/8 em base limpa:
    - **Servidores:** cadastro via túnel com mTLS e pin; recusa de 4 origens não autorizadas, incluindo loopback, e de pin errado; recusa de duplicidade.
    - **Empresas e domínios:** cadastro de empresas, descoberta e vínculo de domínios.
    - **Inventário:** caixas com IDs acima de 2^53 (exatos, sem colisão em 2^53 ± 1); paginação; aliases com vários destinos e IDs próximos de 2^64.
    - **Permissões:** escrita bloqueada no painel e no agente; isolamento do gestor, que não cadastra endpoint.
    - **Operação:** agente indisponível com recuperação; auditoria sem segredos; TOTP do master.
  - `tests/integration/operator.spec.ts`: 1/1.
  - Suíte e2e existente via túneis: 9/9 (`mail-feedback` com `POSTGRID_MAIL_WRITES=0` explícito).
- **Estação Windows** ([workstation.mjs](infrastructure/windows/workstation.mjs), [ESTACAO-WINDOWS.md](docs/ESTACAO-WINDOWS.md)): painel nativo em `127.0.0.1:3230`, PostgreSQL dedicado em `55433`, segredos com ACL só do usuário e túnel do Papa1 em `28443`. Validado numa instalação descartável: init, migrations, bootstrap, importação de PKI, login no navegador, cadastro do Papa1 pela porta 28443 e descoberta.
- **Runbook presencial** em 14 etapas, cada uma com resultado esperado, critério e rollback: [RUNBOOK-PAPA1.md](release/papa1-readonly-rc2/RUNBOOK-PAPA1.md).
- **Suítes:** lint com 0 erros, typecheck, 78 testes Vitest, e Go nas duas builds.

### Bloqueio atual

- Validação Debian 13 com systemd, `sshd` real e laboratório de protocolos: aguarda o **reinício do Windows** para ativar o WSL2. O componente foi instalado pelo responsável e falta o reboot. O script dos gates está pronto em [validar-debian13.sh](infrastructure/debian/validar-debian13.sh).
- O pacote RC2 final (binário, manifesto e arquivo) será gerado depois desses gates.

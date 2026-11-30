# Homologação presencial de 30/11/2026

Este roteiro é para segunda-feira, 30/11/2026, com os responsáveis pela infraestrutura, pelo e-mail e pelo Postgrid. Use a release identificada por commit e digests e registre versão, evidência, responsável, horário e aprovação em cada etapa. Consulte o [status de desenvolvimento](../STATUS.md) para as evidências já produzidas. Os itens seguintes aguardam validação no ambiente presencial.

## Release de compatibilidade com o Papa1 (somente leitura)

A homologação de 30/11/2026 encontrou divergências entre o schema simulado e o MariaDB real do Papa1. Esta release corrige a compatibilidade e se destina a uma nova sessão presencial **somente em modo leitura**. As etapas 1 a 4 se aplicam. A etapa 5 permanece fora do escopo até nova autorização escrita, e `POSTGRID_MAIL_WRITES` e `MAIL_WRITE_ENABLED` continuam ausentes ou iguais a `0`.

Ambiente confirmado: Debian 13.7 AMD64, Postfix 3.10.13, Dovecot 2.4.1-4, MariaDB 11.8.6, Roundcube 1.6.20, Maildir, LMTP, `BLF-CRYPT` no bloco `passdb sql` e cache de autenticação desabilitado.

| Item do schema real | Tratamento nesta release |
| --- | --- |
| `virtual_domains.id INT UNSIGNED`, `name VARCHAR(255) UNIQUE` | Agente usa `uint32`; painel valida 1 a 4294967295 e guarda em `bigint`. |
| `virtual_users.id` e `virtual_aliases.id BIGINT UNSIGNED` | Agente usa `uint64`; a API trafega texto decimal; o painel guarda `numeric(20,0)`. Nenhum ID passa por `Number`. |
| `domain_id INT UNSIGNED` com chave estrangeira | Preflight exige o tipo e as duas chaves estrangeiras. |
| `email`, `source` e `destination VARCHAR(320)` | Leitura e recibos aceitam até 320 caracteres. Endereços novos continuam limitados a 254. |
| `UNIQUE(source, destination)` em aliases | Preflight exige o índice composto. Origens com vários destinos são listadas linha a linha, e o agente recusa editá-las (`alias_multiple_destinations`). |
| InnoDB | Preflight exige InnoDB nas três tabelas. |
| `BLF-CRYPT` dentro de `passdb sql` | Preflight lê `doveconf -n` e avalia o esquema efetivo de cada passdb SQL, em vez do valor global. |

**Use a RC2** (`release/papa1-readonly-rc2`) e o roteiro [RUNBOOK-PAPA1.md](../release/papa1-readonly-rc2/RUNBOOK-PAPA1.md), em 14 etapas, cada uma com resultado esperado, critério e rollback. A RC1 permanece como referência, mas **sua instrução de túnel SSH não deve ser usada**: sem `permitlisten`, a conta de túnel podia abrir portas no servidor com `ssh -R`. A correção foi provada contra `sshd` real na RC2. O pacote de instalação somente leitura anterior está em [release/papa1-readonly](../release/papa1-readonly/README.md) e tem sequência própria de instalação, validação e rollback. Pendências obrigatórias de validação em ambiente isolado, antes de qualquer uso além da homologação do agente: migration PostgreSQL 0003, integração do painel pelo túnel SSH, laboratório completo de protocolos, unidade systemd em Debian 13 isolado e túnel SSH restrito.

Pontos a registrar durante a sessão, sem copiar dados:

- [ ] Preflight sem `REVISAR` nas linhas de MariaDB e Dovecot. Registre as linhas informativas: colunas que aceitam `NULL`, origens de alias com vários destinos, IDs de conta ou alias acima de 2^53 e IDs de domínio acima de 2^31 − 1. São contagens agregadas, sem endereços.
- [ ] Na consulta do inventário, abra pelo menos um domínio com aliases de vários destinos, se houver, e confirme que todas as linhas aparecem e que os IDs exibidos em `/api/aliases` e `/api/mailboxes` são idênticos aos do MariaDB para uma amostra autorizada.
- [ ] Health mTLS informa `writes:false` e as telas de caixas e aliases mostram o aviso de somente leitura.

## Preparação da sessão e registro

- [ ] Confirme Debian 13 (`trixie`), `x86_64` e `amd64` com `cat /etc/os-release`, `uname -m` e `dpkg --print-architecture`. Registre as saídas e compare com AMD64; divergência bloqueia a sessão.
- [ ] Registre as versões de `docker --version`, `docker compose version`, `go version`, `systemctl --version`, `mariadb --version`, `postfix -v`, `dovecot --version` e Roundcube, além dos digests das imagens usadas. Não imprima arquivos de ambiente ou segredos.
- [ ] Crie o diretório protegido e o índice da sessão:

```bash
sudo install -d -m 0700 -o "$USER" -g "$(id -gn)" /var/lib/postgrid/homologacao/2026-11-30
umask 077
date --iso-8601=seconds | tee /var/lib/postgrid/homologacao/2026-11-30/inicio.txt
git rev-parse HEAD | tee /var/lib/postgrid/homologacao/2026-11-30/release.txt
docker image ls --digests --format '{{.Repository}}:{{.Tag}} {{.Digest}}' > /var/lib/postgrid/homologacao/2026-11-30/imagens.txt
```

  Em cada etapa, anote `APROVADO`, `REPROVADO` ou `BLOQUEADO`, responsável, horário, comando, resultado resumido e caminho da evidência. Remova segredos e dados pessoais dos registros. Não salve senhas, tokens, DSNs, hashes, chaves ou conteúdo de mensagens.
- [ ] Se um resultado divergir, execute o rollback da etapa, registre o ponto de retorno e obtenha autorização antes de repetir uma escrita.

## 1. Verificações somente leitura

- [ ] Confirme autorização para o host, período, observações permitidas e responsáveis. Registre os contatos para escalonamento e o ponto de retorno.
- [ ] Execute o preflight abaixo a partir do checkout da release, porque ele usa `infrastructure/deploy/dovecot-passdb-scheme.awk` ao lado do script. Registre apenas seu resumo. Ele consulta o sistema, valores selecionados, metadados MariaDB e contagens agregadas pelo socket. Um resultado `REVISAR` exige avaliação antes de prosseguir. Em implantação Roundcube a partir de código, informe `--roundcube-root` com o caminho local. Use `--db-socket` e `--db-user` apenas quando o DBA precisar indicar outra identidade autenticada pelo socket.
- [ ] Confirme Debian 13 AMD64, Postfix 3.10.13, Dovecot 2.4.1 (pacote 2.4.1-4), MariaDB 11.8.6 e Roundcube 1.6.20. Documente diferenças de versão e confirme compatibilidade com os responsáveis.
- [ ] Em sessão local protegida, confira os mapas Postfix de domínios, contas ativas e aliases, o filtro de autenticação do Dovecot, as diretivas LMTP, Maildir, cache e o esquema padrão. Registre somente a conclusão das comparações. Preserve configurações e identidades existentes.
- [ ] Confirme resolução DNS, rotas privadas, relógio, porta, PKI e estado de carga e armazenamento. Combine o domínio e a caixa de teste, o remetente e o destinatário autorizados. Valide em ambiente isolado o backup e a restauração antes de autorizar instalação ou escrita.

```bash
sudo bash infrastructure/deploy/preflight-agent.sh
```

- [ ] **Aprovação:** preflight sem falhas, versões e configurações compatíveis, backup restaurado em instância isolada e continuidade de e-mail aprovada. Salve o resumo sanitizado em `preflight.txt`. **Rollback:** não instale; corrija a divergência fora da janela e repita o preflight após nova autorização.

## 2. Instalação autorizada do agente

- [ ] Registre a liberação de instalação do binário Linux AMD64 e verifique seu checksum pelo manifesto aprovado.
- [ ] Provisione somente a credencial leitora, pin, certificados e escopos locais aprovados. Valide a unidade systemd e o firewall antes de iniciar. Siga o [procedimento de instalação](DEPLOY.md#instalar-o-agente-em-modo-somente-leitura).
- [ ] Confirme `writes:false` no health mTLS após o início e após reiniciar o agente. Revise as condições que um processo sem privilégios recebe na unidade.
- [ ] Confirme que Postfix, Dovecot e Roundcube conservam suas versões, configurações e disponibilidade. Valide o serviço de e-mail enquanto painel e agente estiverem parados em uma janela aprovada.
- [ ] **Aprovação:** unidade válida e ativa; health mTLS HTTP 200 informa `writes:false`; serviços de e-mail mantêm versões e disponibilidade. Registre as saídas resumidas de `systemd-analyze verify`, `systemctl is-active` e health em `agente.txt`, sem certificados ou chaves. **Rollback:** `sudo systemctl disable --now postgrid-agent.service`, feche a regra do agente e siga [reverter a integração](ROLLBACK.md#reverter), preservando recibos e configuração.

## 3. Conexão com o painel

- [ ] Suba a release do painel com escritas de e-mail desabilitadas. Confira TLS do ingresso, health do PostgreSQL, sessão do master com segundo fator, origem HTTPS e rede privada.
- [ ] Cadastre a origem, o pin e o servidor pelo master. Faça o teste de conectividade com mTLS e confirme a rejeição de certificado incompatível em escopo isolado. Verifique que a porta do agente fica acessível somente pelo caminho autorizado.
- [ ] Execute as verificações de atualização, reinicialização, backup, restauração e rollback do painel em host isolado com os artefatos da release. Defina a versão segura para retorno.
- [ ] **Comandos e aprovação:** execute `pgc ps`, `pgc exec proxy nginx -t` e `curl --fail --silent --show-error --max-time 5 "https://$PAINEL_HOST/api/health"`. Esperado: proxy válido e health HTTP 200 com `{"status":"ok"}`. Registre status e horário em `painel.txt`. **Rollback:** `pgc stop proxy web`, restaure o digest anterior compatível conforme [atualizar e reverter](ROLLBACK.md#atualizar), depois `pgc up -d --wait web proxy`. Preserve o volume PostgreSQL.

## 4. Consulta do inventário real

- [ ] Descubra e vincule somente os domínios aprovados. Confira a correspondência de ID legado e nome, inclusive quando dois servidores usarem o mesmo ID.
- [ ] **Aprovação:** master, operador e gestor recebem apenas o escopo previsto; URL/corpo adulterados, vínculo revogado e origem indevida são recusados. Confirme saúde e entrega SMTP/IMAP com painel e agente parados em janela aprovada. Registre códigos HTTP e conclusão em `inventario.txt`. **Rollback:** não habilite escritas; restaure vínculo aprovado e retorne o agente à leitura.
- [ ] Valide o inventário como master, operador e gestor. Exercite URL e corpo modificados, domínio de outro cliente, vínculo removido e sessão de gestor revogada. Registre o resultado e a auditoria sem dados sensíveis.
- [ ] Em janela aprovada, comprove que perda de agente, rota ou conexão de leitura apresenta indisponibilidade no painel e que a leitura volta após a recuperação. Simule falhas do banco de e-mail apenas em ambiente isolado. Confira a continuidade do fluxo de e-mail durante a parada do Postgrid.

## 5. Escrita em domínio e caixa de teste autorizados

- [ ] Registre a autorização de escrita, operação e escopo precisos. Confirme que o agente habilitado expõe somente os domínios liberados no piloto, que o DBA provisionou a credencial de escrita e que o serviço oferece recibos. Habilite as duas pontas de acordo com o [procedimento de instalação](DEPLOY.md#habilitar-escrita-na-janela-autorizada).
- [ ] Crie uma caixa pelo painel. Autentique por IMAP e Roundcube com as credenciais recém-criadas. Envie SMTP autenticado para destino local autorizado e comprove o recebimento por Postfix e LMTP e a primeira criação do Maildir.
- [ ] Redefina a senha e comprove autenticação com a nova e rejeição da anterior. Teste caracteres especiais, não ASCII, NUL e limites de 71, 72 e 73 bytes UTF-8 com credenciais descartáveis. Valide login de amostras autorizadas dos formatos SHA512-CRYPT, BLF-CRYPT e CRYPT.
- [ ] Suspenda e reative a caixa. Registre separadamente o resultado de novas autenticações, sessões que já estavam abertas, recebimento SMTP direto, recebimento por alias e mensagens que já estavam em fila.
- [ ] Crie, altere e remova um alias individual autorizado. Comprove a entrega SMTP, a rejeição de destino inválido, o bloqueio de ciclos e o impedimento de encaminhamento externo para gestor.
- [ ] Se a coleta estiver liberada, receba mensagens e compare o consumo na caixa, no domínio, na empresa e no servidor com a medição no volume. Revise a última atualização e o acesso restrito ao Maildir.
- [ ] Exercite duplicidade, concorrência, recusa de escrita pelo operador e proteção entre domínios e servidores. No ensaio de perda de resposta, reconcilie pelo identificador e compare com o estado resultante antes de autorizar nova operação.
- [ ] **Aprovação:** operações autorizadas geram recibo durável; SMTP entrega via Postfix/LMTP; IMAP e Roundcube autenticam; novas sessões após suspensão falham; registre à parte o comportamento da sessão IMAP já aberta. Ciclos, destinos inválidos e outro escopo são recusados. Salve UUIDs fictícios, recibos sem segredo, tempos e observações em `escrita.txt`. **Rollback:** pause escrita nas duas pontas, preserve recibos, reconcilie UUIDs e reverta somente caixas/aliases de teste autorizados. Não reverta mensagens já entregues nem restaure banco de e-mail de produção.

## 6. Liberação gradual

- [ ] Revise as evidências com os responsáveis por e-mail, segurança e operação. Registre quais funções, domínios, identidades e servidores foram aprovados.
- [ ] Libere o escopo em lotes autorizados, com observação de disponibilidade, falhas de autenticação, entrega e auditoria. Estabeleça responsável e prazo por pendência.
- [ ] Se houver perda de confiança nos escopos, recibos, integridade ou disponibilidade, pause escritas nas duas pontas e siga o [procedimento de reversão](ROLLBACK.md#reverter).
- [ ] **Aprovação:** responsáveis de e-mail, segurança e operação aprovam cada escopo; pendências têm responsável e prazo; o índice de evidências fica em `/var/lib/postgrid/homologacao/2026-11-30/indice.txt`. Registre decisão e horário em `encerramento.txt`. **Rollback:** mantenha escrita desligada, preserve recibos e logs, reverta painel/agente pela etapa aplicável e só retome tráfego após aprovação.

# Segurança operacional

## Identidades e limites

| Componente | Credencial e alcance |
| --- | --- |
| Proxy | Certificado HTTPS da instalação e acesso HTTP ao painel na rede interna |
| Painel | Conexão PostgreSQL `postgrid_app` e certificado cliente mTLS para os agentes autorizados |
| Migração e bootstrap | Identidade administrativa PostgreSQL, usada em serviços efêmeros do perfil `setup` |
| Agente | Identidade local dedicada, chave TLS de servidor e credencial MariaDB leitora. A escrita tem credencial e habilitação próprias |
| Postfix, Dovecot e Roundcube | Contas e configurações da instalação de e-mail sob custódia da equipe responsável |

Restrinja a administração do Docker, do host e da PKI a operadores autorizados. Monte os segredos com permissões mínimas. O systemd entrega os arquivos do agente em um diretório de credenciais do serviço. A unidade aplica sistema de arquivos protegido, separação de usuário, ausência de capabilities, limites de famílias de sockets e proteção da configuração do kernel. Mantenha as chaves privadas e os DSNs apenas no cofre e nos arquivos de finalidade específica. O fornecimento do Postgrid concede acesso somente às identidades provisionadas pela instalação.

O painel exige a origem HTTPS cadastrada, sobrescrita de cabeçalhos de endereçamento pelo proxy e passagem ao agente por TLS 1.3 com CA, hostname e pin. Adicione ao `POSTGRID_AGENT_ENDPOINTS` apenas origens autorizadas e fixe IPs quando possível. Confirme a resolução DNS da rede do contêiner. O firewall deve impor a mesma política. Endereços locais do processo, link-local e endereços reservados para metadados devem ficar fora do caminho de integração.

No painel, o master administra a instalação, o operador consulta o inventário e o gestor atua nos domínios vinculados à sua empresa. Valide esses papéis com sessões distintas. O painel deriva os vínculos vigentes do PostgreSQL e o agente confere sua lista de escopos locais e a identidade do domínio no MariaDB. O par servidor e ID legado separa IDs coincidentes. Revogações devem ser verificadas com uma sessão já aberta e uma requisição forjada.

## Erros e estado operacional da API

As APIs de inventário e escrita retornam erros JSON `{code,message}` com códigos tipados em `packages/contracts`. Não inclua texto de exceção, DSN, endpoint privado ou corpo recebido nas mensagens. A interface distingue sessão expirada (401), permissão (403), escrita desabilitada (403), escopo ausente (404), UUID já utilizado (409), limite (429), requisição inválida (400), agente indisponível (503) e inventário PostgreSQL indisponível (503). Uma tentativa cujo resultado de escrita não pode ser confirmado continua com HTTP 202 e recibo `indeterminate` com `agent_unavailable`; consulte o recibo antes de qualquer nova operação.

`GET /api/overview` exige sessão válida e deriva empresas/domínios do mesmo `actor` usado pelo painel. Gestores recebem contagem do próprio escopo, sem inventário global de servidores; apenas master e operador recebem a lista de servidores. Health dos agentes usa mTLS, tempo limite de 2,5 segundos por destino e cache em memória de 15 segundos; cada servidor pode aparecer como indisponível sem ocultar os demais. A resposta é privada e não armazenada pelo navegador. O estado de escrita leva em conta papel, `POSTGRID_MAIL_WRITES` e health do agente, mas a autorização da operação continua sendo verificada no servidor e no agente.

## Operações de e-mail e privilégios

O Compose de produção e a unidade base iniciam somente leitura para o plano de e-mail. Para liberar escrita, os administradores precisam habilitar duas pontas, validar licitude do escopo e provisionar o usuário MariaDB de escrita separadamente. Use os grants de [instalação](DEPLOY.md#habilitar-escrita-na-janela-autorizada). Nenhuma das credenciais Postgrid pode ler a coluna `virtual_users.password`. O usuário de escrita pode inserir a nova credencial derivada ou atualizá-la na coluna indicada, além de alterar `active`. A credencial de runtime PostgreSQL tem acesso apenas às tabelas administrativas necessárias e não aplica migrations.

Mantenha desligados logs de corpo, cabeçalhos de sessão e comandos SQL que contenham credenciais ou seus derivados. Verifique o comportamento de logs do Postfix, Dovecot, MariaDB, PostgreSQL, proxy e ferramentas de diagnóstico antes dos ensaios de senha. Nos registros de incidentes e relatórios, compartilhe somente códigos, identificadores de operação, horários e resultados mínimos. A auditoria e os recibos requerem retenção, controle de acesso e backup próprios.

Se a resposta de escrita for perdida, a mudança de e-mail e o recibo podem já ter sido confirmados em uma transação no MariaDB. Antes de decidir nova operação, verifique o recibo por identificador e compare o estado observado com o esperado. Trate uma consulta indisponível ou um recibo ainda ausente como investigação aberta. Desabilite escrita em ambas as pontas caso haja perda da confiança no resultado.

## Acesso opcional ao Maildir

Ative a medição somente após verificar no Debian alvo a política de acesso ao diretório e a aceitação da coleta pela equipe de e-mail. A unidade base torna `/var/vmail` inacessível. Para habilitar uma release com coleta, configure `AGENT_MAIL_ROOT=/var/vmail` e use um drop-in dedicado.

```ini
[Service]
InaccessiblePaths=
ReadOnlyPaths=/var/vmail
Environment=AGENT_MAIL_ROOT=/var/vmail
```

Conceda ao usuário dedicado travessia nos ancestrais e leitura de diretórios apenas nas árvores aprovadas usando ACLs sob controle da equipe de e-mail. Teste as permissões com caixas atuais e recém-criadas. Mantenha o agente fora do grupo `vmail` e confira que ele consegue ler os metadados esperados, sem conseguir abrir arquivos de mensagem nem escrever na árvore. Se a política local não viabilizar esse isolamento, mantenha a medição desabilitada. A métrica operacional indica espaço de disco usado. Quotas e limites de tamanho de mensagem têm significados próprios.

## Rotação de certificados

Emita e valide os novos pares antes da janela. Confira validade, relógio, cadeia, SAN e finalidades `serverAuth` e `clientAuth`. Calcule novamente os pins das folhas. Cada ponta aceita um só pin nesta versão, então planeje interrupção temporária de inventário para os agentes envolvidos. Preserve os arquivos anteriores sob custódia enquanto forem válidos e aplicáveis ao incidente.

1. Pause operações de escrita e reconcilie as pendentes. Em troca de CA, prepare bundles com a CA atual e a nova nas duas pontas. Recrie o painel para montar o novo arquivo e reinicie os agentes para carregar suas credenciais. A verificação da folha continua ativa durante a sobreposição das CAs.
2. Se a folha do painel mudou, aplique o novo `AGENT_CLIENT_PIN` nos agentes envolvidos. Instale a nova cadeia e chave do painel e recrie o contêiner com `pgc up -d --force-recreate --no-deps web`. Reinicie os agentes afetados para ativar o pin atualizado.
3. Para trocar a folha de um agente, atualize o pin desse servidor no painel conforme o fluxo administrativo disponível na release. Instale a nova cadeia e chave no host correspondente e reinicie somente aquele agente. Faça esse passo individualmente por servidor.
4. Valide o health mTLS e o teste pelo painel, incluindo a rejeição do pin antigo e identidade não autorizada. Remova a CA antiga quando todos os pares tiverem sido verificados. Recarregue as pontas para aplicar os bundles finais. Revogue certificados comprometidos segundo a PKI do cliente e remova seus pins e CAs o quanto antes.
5. Para o certificado HTTPS do proxy, instale a cadeia e chave novas no diretório protegido, valide a renderização com `pgc run --rm --no-deps proxy nginx -t` e use `pgc up -d --force-recreate --no-deps proxy`. Valide a conexão HTTPS de um cliente autorizado. As montagens por arquivo exigem recriação após substituição atômica no host.

Faça rotação de credenciais do banco em uma janela com restauração conhecida. Prepare uma nova identidade com os mesmos grants mínimos quando aplicável, confira o DSN atualizado no arquivo e reinicie o consumidor. Revogue a credencial anterior depois de confirmar os health checks, consultas e reconciliação. Uma mudança de senha do PostgreSQL em arquivo precisa de alteração correspondente no papel do banco. A variável de inicialização do contêiner só atua em volume novo.

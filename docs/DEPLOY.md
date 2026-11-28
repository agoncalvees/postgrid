# Instalação do Postgrid

Use uma release aprovada do painel e do agente. O painel, o proxy HTTPS e o PostgreSQL administrativo rodam em um host Linux com Docker Engine e Compose v2. O agente Linux AMD64 roda no host de e-mail Debian 13 sob systemd. Comece com o inventário em modo somente leitura e siga as etapas autorizadas do [roteiro de homologação](HOMOLOGACAO.md).

## Artefatos da release

Em uma estação de build com acesso ao código, use uma etiqueta imutável para a imagem do painel e produza o agente para Linux AMD64. Distribua a imagem e o binário pelo canal interno aprovado, acompanhados do SHA-256 conferido por um canal confiável. Inclua o Compose, `infrastructure/deploy/`, `infrastructure/agent-sql/write-plane.sql` e estes runbooks. Registre também os digests das imagens oficiais de PostgreSQL 18 e Nginx utilizadas na instalação.

```sh
docker build --platform linux/amd64 -f infrastructure/web.Dockerfile -t "postgrid-web:$RELEASE" .
(cd agent && CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build \
  -trimpath -ldflags='-s -w' -o ../postgrid-agent-linux-amd64 .)
sha256sum postgrid-agent-linux-amd64
```

## Requisitos de rede e PKI

Reserve um DNS com certificado HTTPS para o painel. O proxy publica somente a porta 443 no endereço de ingresso escolhido. O painel fica em redes do Compose e o PostgreSQL fica na rede administrativa interna. Restrinja no host a saída do painel aos resolvedores autorizados e às origens do agente. No host de e-mail, limite o ingresso TCP na porta privada do agente à origem efetiva do painel. Verifique as regras no caminho do Docker, inclusive as de encaminhamento aplicadas aos contêineres. As conexões SMTP, IMAP, LMTP e Roundcube continuam pelas rotas e serviços existentes.

Use a PKI do cliente. Emita um certificado de servidor para cada agente com `serverAuth` e SAN correspondente ao hostname ou IP privado cadastrado. Emita um certificado de cliente com `clientAuth` para o painel. Distribua as cadeias confiáveis, os certificados com os intermediários necessários e as respectivas chaves somente aos processos que precisam deles. Preserve a chave privada da CA no sistema de emissão.

Calcule o pin da folha de cada certificado em formato DER. O resultado é o SHA-256 hexadecimal de 64 caracteres, fornecido sem espaços ou separadores.

```sh
set -o pipefail
openssl x509 -in "$CERTIFICADO_FOLHA" -outform DER | openssl dgst -sha256 -r | cut -d ' ' -f 1
```

O agente recebe o pin da folha cliente em `AGENT_CLIENT_PIN`. O master cadastra o pin da folha de cada servidor no painel. Consulte a [rotação coordenada](SEGURANCA.md#rotação-de-certificados) antes de trocar folhas ou CA.

## Subir o painel

Crie `/etc/postgrid/compose.env`, com acesso restrito aos operadores, e ajuste os nomes de exemplo. Use somente o nome DNS em `POSTGRID_HTTPS_HOST`. Informe o endereço IPv4 de ingresso do host em `POSTGRID_HTTPS_BIND` ou um IPv6 entre colchetes. O UUID identifica o provedor desta instalação. As origens dos agentes têm o formato `https://host:porta`, separadas por vírgulas. Fixe os IPs esperados de cada origem depois de `=`, separados por `|`. A aplicação também aceita CIDR aprovado.

```dotenv
POSTGRID_WEB_IMAGE=postgrid-web:RELEASE_APROVADA
POSTGRID_POSTGRES_IMAGE=postgres:18@sha256:DIGEST_APROVADO
POSTGRID_PROXY_IMAGE=nginx:stable@sha256:DIGEST_APROVADO
POSTGRID_HTTPS_HOST=painel.exemplo.test
POSTGRID_HTTPS_BIND=192.0.2.10
POSTGRID_PROVIDER_ID=UUID_DO_PROVEDOR
POSTGRID_PROVIDER_NAME=Exemplo
POSTGRID_AGENT_ENDPOINTS=https://agente-a.exemplo.test:8443=192.0.2.20,https://agente-b.exemplo.test:8443=192.0.2.21
POSTGRID_SECRETS_DIR=/etc/postgrid/secrets
```

Provisione em `POSTGRID_SECRETS_DIR` arquivos independentes, com uma linha para cada valor textual. Use senhas únicas, aleatórias e cuidadosamente codificadas nos URLs. A imagem do painel deste repositório usa UID `1000` e precisa de leitura apenas nos segredos de seus serviços. Verifique o mapeamento de UID se usar Docker rootless ou remapeamento de usuários. Use ACL de leitura para o UID apropriado ou entrega equivalente pelo gerenciador de segredos. Mantenha o diretório protegido e as chaves de proxy legíveis pelo processo mestre do Nginx.

| Arquivos | Destino |
| --- | --- |
| `postgres-password` | Senha inicial do proprietário `postgrid` no PostgreSQL |
| `admin-database-url` | Conexão `postgresql://postgrid:<senha-codificada>@postgres:5432/postgrid` para migração e bootstrap |
| `runtime-database-url` | Conexão `postgresql://postgrid_app:<senha-codificada>@postgres:5432/postgrid` do painel |
| `auth-secret` | Segredo do Better Auth, independente das credenciais do banco |
| `bootstrap-email`, `bootstrap-password` | Conta inicial do master. Use uma senha de 14 a 128 caracteres |
| `https-fullchain.pem`, `https-key.pem` | Cadeia e chave do proxy HTTPS |
| `agent-ca.pem`, `agent-client.pem`, `agent-client-key.pem` | CA dos agentes, cadeia e chave cliente do painel |

Execute no diretório da release. `pgc` abaixo mantém o mesmo projeto, arquivo de ambiente e Compose em todos os passos.

```sh
pgc() { docker compose --env-file /etc/postgrid/compose.env -f compose.prod.yaml "$@"; }
pgc --profile setup config --quiet
pgc up -d --wait postgres
pgc exec postgres psql -X -v ON_ERROR_STOP=1 -U postgrid -d postgrid
```

Na primeira instalação, crie o papel de runtime no `psql` e use o prompt de `\password` com o segredo que corresponde a `runtime-database-url`.

```sql
CREATE ROLE postgrid_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
\password postgrid_app
\quit
```

```sh
pgc run --rm migrate
pgc run --rm bootstrap
pgc up -d --wait web proxy
```

Após o bootstrap, retire seus dois arquivos temporários de credenciais do host, preserve o acesso do master no cofre e habilite o segundo fator. Guarde o acesso administrativo do PostgreSQL com a equipe autorizada. O painel monta somente a credencial de runtime. Configure a primeira empresa, gestores, servidores e vínculos de domínio pelos fluxos disponíveis ao master.

Verifique o estado do Compose, a configuração do Nginx e o endpoint HTTPS. A resposta saudável do painel é HTTP 200 com `{"status":"ok"}` e confirma a consulta ao PostgreSQL. Para confirmar o agente, faça o teste do cadastro de servidor e consulte um domínio aprovado.

```sh
pgc ps
pgc exec proxy nginx -t
curl --fail --silent --show-error --max-time 5 "https://$PAINEL_HOST/api/health"
```

## Instalar o agente em modo somente leitura

Faça o [preflight](HOMOLOGACAO.md#1-verificações-somente-leitura) e registre a autorização. O instalador confere SHA-256 e formato ELF AMD64, provisiona a identidade de serviço e instala o binário e a unidade. A inicialização fica para depois da configuração e da revisão do firewall.

```sh
sudo bash infrastructure/deploy/install-agent.sh --confirm-install \
  ./postgrid-agent-linux-amd64 "$AGENT_SHA256"
```

Preencha `/etc/postgrid-agent/agent.env` com o IP privado e porta de `AGENT_LISTEN`, o pin do painel e `MAIL_DOMAIN_SCOPES` no formato `id:nome,id:nome`. Use IDs e nomes obtidos por pessoa autorizada no servidor correspondente. Liste até 512 pares únicos. Instale os arquivos a seguir como `root:root`, modo `0600`, em `/etc/postgrid-agent/secrets/`.

O unit base executa como `postgrid-agent`, sem privilégios, e mantém `/var/vmail` inacessível. A leitura de snapshots de armazenamento é opt-in e exige validação da política de acesso no Debian alvo. Para habilitá-la, conceda ao usuário `postgrid-agent` somente leitura e travessia necessárias por ACL revisada pela equipe de e-mail e crie `/etc/systemd/system/postgrid-agent.service.d/30-storage.conf` com:

```ini
[Service]
InaccessiblePaths=
ReadOnlyPaths=/var/vmail
Environment=AGENT_MAIL_ROOT=/var/vmail
```

O drop-in remove o bloqueio do unit base apenas para a instalação aprovada e mantém a árvore somente leitura. Recarregue o systemd e reinicie o agente; teste permissões em caixas atuais e recém-criadas conforme [Acesso opcional ao Maildir](SEGURANCA.md#acesso-opcional-ao-maildir). Mantenha o agente fora do grupo `vmail` e não conceda acesso a arquivos de mensagem ou escrita.

| Arquivo | Conteúdo |
| --- | --- |
| `panel-ca.pem` | CA que valida o cliente mTLS do painel |
| `agent.pem`, `agent-key.pem` | Cadeia e chave TLS deste agente |
| `mail-read.dsn` | DSN exclusivo do leitor de `mailserver` |

O DBA cria `postgrid_reader` restrito a `localhost`, com senha única pelo fluxo administrativo seguro da instalação, e aplica [os grants de leitura](../infrastructure/deploy/mariadb-reader.sql). Crie a conta pelo socket privilegiado em sessão protegida e sem gravação. Se usar o cliente interativo, opere com `MYSQL_HISTFILE=/dev/null` e coordene o tratamento das instruções de conta com o DBA responsável pelos logs e pela auditoria. Os arquivos SQL de grants contêm somente privilégios. Use `postgrid_reader:<credencial>@unix(/run/mysqld/mysqld.sock)/mailserver` como formato do DSN. Ajuste o caminho do socket ao observado no host. Para um MariaDB em rede, o DBA deve restringir a conta à origem exata do agente, exigir TLS validado e conferir a identidade com o certificado do servidor e a cadeia disponível no host.

```sh
sudo systemd-analyze verify /etc/systemd/system/postgrid-agent.service
sudo systemctl enable --now postgrid-agent.service
systemctl is-active postgrid-agent.service
```

Use uma requisição mTLS de diagnóstico a partir de origem autorizada. O HTTP 200 confirma o ping ao MariaDB. Em modo somente leitura, o corpo informa `"writes":false`. Para validar também o pin e as restrições de destino, use o teste pelo painel.

```sh
curl --fail --silent --show-error --max-time 6 --tlsv1.3 \
  --cacert "$AGENT_CA" --cert "$PANEL_CERT" --key "$PANEL_KEY" \
  "https://$AGENT_HOST:8443/v1/health"
```

## Habilitar escrita na janela autorizada

Após a aprovação da etapa de escrita, o DBA aplica [o DDL operacional](../infrastructure/agent-sql/write-plane.sql) na instância que contém `mailserver`, cria `postgrid_writer` com senha distinta e origem restrita, e aplica [os grants de escrita e reconciliação](../infrastructure/deploy/mariadb-writer.sql). O esquema `postgrid_agent` contém os recibos e a trava transacional da aplicação. O leitor ganha somente leitura dos campos de recibo necessários. `mailserver` conserva as tabelas e os privilégios dos serviços de e-mail.

Instale `/etc/postgrid-agent/secrets/mail-write.dsn` como `root:root` com modo `0600`. Use o mesmo socket ou endpoint do leitor, com a identidade distinta e `mailserver` como banco padrão. Configure um drop-in do agente em `/etc/systemd/system/postgrid-agent.service.d/20-write.conf`.

```ini
[Service]
LoadCredential=mail_write_dsn:/etc/postgrid-agent/secrets/mail-write.dsn
Environment=MAIL_WRITE_DSN_FILE=%d/mail_write_dsn
Environment=MAIL_WRITE_ENABLED=1
```

Conserve no piloto somente os domínios aprovados nos escopos do agente habilitado. A permissão de escrita no agente cobre todos os seus escopos locais. Recarregue a unidade com `sudo systemctl daemon-reload`, reinicie somente `postgrid-agent.service` e confira `"writes":true`. Em seguida inclua `POSTGRID_MAIL_WRITES=1` no ambiente do Compose e use `pgc up -d --wait web proxy` para recriar o serviço se a configuração mudou. Observe a auditoria durante o teste. Quando houver resultado indeterminado, use o identificador de operação para consultar o recibo e verifique o estado resultante antes de autorizar qualquer nova tentativa. O POST sensível deve aguardar esclarecimento do primeiro resultado.

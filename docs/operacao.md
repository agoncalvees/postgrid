# Operação

## Instalação e privilégios

O Compose base distribui painel e PostgreSQL. A sobreposição demonstrativa acrescenta MariaDB e o agente em redes separadas. O único porto publicado é o do painel em loopback. Em uma instalação do produto, coloque o painel atrás de um proxy HTTPS com a origem exata em `BETTER_AUTH_URL`. Quando usar `TRUSTED_CLIENT_IP_HEADER`, configure no proxy um cabeçalho sobrescrito pelo próprio proxy e mantenha o painel inacessível por outros caminhos. Sem esse cabeçalho há um limite de autenticação compartilhado por rota.

Use segredos únicos por instalação e uma CA controlada pelo cliente. Guarde e distribua chaves fora do repositório. Os segredos TLS do painel e do agente são montados individualmente. Restrinja permissões de leitura às identidades operacionais e mantenha os arquivos de ambiente fora de logs e backups sem proteção. Use credenciais distintas para proprietário PostgreSQL, papel `postgrid_app` e leitor MariaDB. `db:migrate` executa com a credencial administrativa e pode conceder os privilégios do papel de runtime com `POSTGRID_INSTALL_GRANTS=1`. O papel de runtime só insere e lê auditoria.

Para inicializar uma instalação vazia, use `pnpm db:seed` com a conexão administrativa, ID UUID em `POSTGRID_PROVIDER_ID`, `POSTGRID_PROVIDER_NAME`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` e as credenciais iniciais `POSTGRID_ADMIN_EMAIL` e `POSTGRID_ADMIN_PASSWORD`. No Compose base, execute primeiro o serviço de perfil `migrate` e use `docker compose run --rm -e POSTGRID_PROVIDER_NAME -e POSTGRID_ADMIN_EMAIL -e POSTGRID_ADMIN_PASSWORD bootstrap` com as três variáveis provisionadas no ambiente do operador. O Compose injeta a conexão administrativa e a configuração da instalação. O modo demonstrativo usa `POSTGRID_DEMO=1` exclusivamente com a infraestrutura fictícia. Um master pode cadastrar empresas, servidores, gestores e vínculos de domínio pelo painel. O destino de cada agente precisa estar aprovado em `POSTGRID_AGENT_ENDPOINTS` na configuração do operador. Retire as credenciais iniciais do ambiente de execução depois do bootstrap. O fornecedor do software não tem conta, túnel ou acesso remoto provisionado automaticamente.

O agente pode rodar junto do servidor de e-mail como usuário não privilegiado. Restrinja o listener a interfaces/rede privadas, habilite o firewall local e posicione o MariaDB em socket local ou em rede dedicada com TLS verificado. A credencial é lida de `MAIL_DSN_FILE`. O agente usa `MAIL_DOMAIN_SCOPES`, `AGENT_TLS_CA`, `AGENT_TLS_CERT`, `AGENT_TLS_KEY` e `AGENT_CLIENT_PIN`. A integração usa binário Linux amd64 em Debian 13. O piloto requer validar a infraestrutura efetiva antes de qualquer acesso a dados reais.

## Banco legado e senhas

O ambiente fictício reproduz as tabelas `virtual_domains(id, name)`, `virtual_users(id, domain_id, email, password, active)` e `virtual_aliases(id, domain_id, source, destination)`. A inicialização MariaDB aplica-se somente ao contêiner fictício. Migrations do produto aplicam-se exclusivamente ao PostgreSQL.

A meta de homologação é Debian 13 amd64 com Postfix 3.10.13, Dovecot 2.4.1 e MariaDB 11.8. O Postfix/Dovecot devem conservar seus filtros de contas ativas, LMTP, Maildir e cache de autenticação desligado. O [laboratório de e-mail](LABORATORIO.md) inclui SMTP, IMAPS e LMTP. Consulte [STATUS.md](../STATUS.md) para as evidências de execução.

Ao desenvolver operações de escrita, preserve `{SHA512-CRYPT}`, `{BLF-CRYPT}` e `{CRYPT}` legados, inclusive os valores que dependem do esquema padrão da instalação. Senhas novas devem receber `{BLF-CRYPT}` com bcrypt compatível com o alvo. Valide senha em bytes UTF-8 antes de gerar hash, com máximo de 72 bytes e rejeição de NUL. Homologue a representação gerada, caracteres não ASCII e os limites de 71, 72 e 73 bytes contra `doveadm pw` no Debian/Dovecot alvo. Os testes precisam também comprovar autenticação de hashes legados, suspensão imediata e entrega LMTP. A geração no agente usa bcrypt custo 12 e prefixo explícito `{BLF-CRYPT}$2y$`. O contrato de escrita e a reconciliação estão descritos em [agente.md](agente.md). [Esquemas de senha no Dovecot 2.4.1](https://doc.dovecot.org/2.4.1/core/config/auth/schemes.html) · [Limites do bcrypt em Go](https://pkg.go.dev/golang.org/x/crypto/bcrypt)

## Backup, restauração e rollback

Antes de uma manutenção, capture no mesmo intervalo o PostgreSQL administrativo e o MariaDB legado, anote os horários UTC e teste as cópias em destinos isolados. Use arquivos cifrados com a chave pública de recuperação aprovada e mantenha a chave privada fora dos servidores. Os comandos completos, inclusive criptografia e restore, estão em [ROLLBACK.md](ROLLBACK.md); não coloque credenciais, hashes, chaves ou linhas de cliente em histórico ou logs.

O PostgreSQL guarda provedores, escopos, usuários administrativos, auditoria e operações do painel. Faça seu backup custom format via Compose e restaure primeiro para outro projeto e volume novos. Um corte para snapshot antigo pode perder dados administrativos e auditoria após a captura; não substitua o volume original antes da validação.

O MariaDB guarda `mailserver` e, quando a escrita está autorizada, os recibos em `postgrid_agent`. Para backup lógico consistente, execute como DBA local:

```bash
set -euo pipefail
umask 077
test -d "$BACKUP_DIR"
schemas=(mailserver)
case "${MAIL_WRITES_ENABLED:?declare 1 ou 0 depois de conferir os dois processos do agente}" in
  1) schemas+=(postgrid_agent) ;;
  0) ;;
  *) printf '%s\n' 'MAIL_WRITES_ENABLED aceita somente 0 ou 1.' >&2; exit 2 ;;
esac
backup_tmp=$(mktemp -p "$BACKUP_DIR" .mailserver.XXXXXXXX)
trap 'rm -f -- "$backup_tmp"' EXIT
sudo mariadb-dump --no-defaults --protocol=socket --user=root --single-transaction --quick \
  --routines --events --triggers --databases "${schemas[@]}" \
  | gpg --batch --yes --encrypt --recipient "$BACKUP_RECIPIENT" --output "$backup_tmp"
test -s "$backup_tmp"
backup_file="$BACKUP_DIR/mailserver-$(date -u +%Y%m%dT%H%M%SZ).sql.gpg"
mv -n -- "$backup_tmp" "$backup_file"
test ! -e "$backup_tmp"
```

Se a escrita do agente nunca foi habilitada, faça o dump apenas de `mailserver`. Guarde também o backup independente do Maildir com a equipe de e-mail. Restaure a cópia MariaDB para uma instância vazia isolada da mesma versão antes de planejar cutover; não canalize dump na instância em produção.

Desabilitar ou reverter o painel não desfaz mutações já confirmadas no MariaDB. Para retornar a leitura, retire `POSTGRID_MAIL_WRITES=1` do painel e desabilite escrita no agente, depois confirme `writes:false` nos dois lados. Preserve recibos e reconcilie operações pendentes antes de qualquer nova tentativa. Não restaure snapshots para desfazer uma única criação, suspensão ou alteração de alias; use uma nova operação autorizada e auditada.

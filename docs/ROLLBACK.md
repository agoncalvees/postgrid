# Backup, atualização e rollback

Execute estes procedimentos em janela autorizada. Use o ambiente e o Compose da [instalação](DEPLOY.md). Registre os digests de imagens, o checksum do agente, a versão das migrations, o local de cada backup, os responsáveis e o horário UTC de captura. Proteja os arquivos de backup como produção: cifra no cliente, armazenamento controlado, retenção aprovada e teste periódico em alvos isolados. Não registre senhas, hashes de senha, chaves privadas ou conteúdo de cliente.

## Backup do PostgreSQL administrativo

Proteja o dump como dado sensível. Ele contém dados cadastrais, auditoria e credenciais derivadas. O exemplo requer GnuPG já configurado com a chave pública de recuperação verificada. Use armazenamento cifrado, retenção aprovada e ao menos uma cópia fora do host. Os arquivos de configuração e itens da PKI devem ter custódia própria no cofre da instalação.

```bash
set -euo pipefail
umask 077
backup_tmp=$(mktemp -p "$BACKUP_DIR" .postgrid.XXXXXXXX)
trap 'rm -f -- "$backup_tmp"' EXIT
pgc exec -T postgres pg_dump -U postgrid -d postgrid -Fc --no-owner --no-acl \
  | gpg --batch --yes --encrypt --recipient "$BACKUP_RECIPIENT" --output "$backup_tmp"
test -s "$backup_tmp"
backup_file="$BACKUP_DIR/postgrid-$(date -u +%Y%m%dT%H%M%SZ).dump.gpg"
mv -n -- "$backup_tmp" "$backup_file"
test ! -e "$backup_tmp"
```

O plano de recuperação inclui o UUID do provedor, configuração de ingresso e saídas, versões das imagens e acesso aos segredos pelo cofre. O dump do PostgreSQL não inclui configurações, PKI, imagens nem segredos. Coordene backup do MariaDB e backup separado do Maildir com a equipe de e-mail; dump SQL não contém mensagens. Inclua `postgrid_agent` no dump se estiver habilitada a escrita. Teste cada recuperação em instância isolada.

## Backup do MariaDB legado

Execute no servidor MariaDB em sessão DBA aprovada. A autenticação por socket evita colocar credencial em argumento ou histórico. `--single-transaction` fornece snapshot consistente porque as tabelas legadas usadas pelo agente são InnoDB. Se o agente puder escrever, confirme que `postgrid_agent` existe e inclua o schema junto com `mailserver`; os recibos são necessários para reconciliar operações pendentes. A cópia não contém o Maildir nem substitui o backup do sistema de e-mail.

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

`BACKUP_RECIPIENT` deve identificar a chave pública de recuperação já validada; a chave privada fica no cofre de recuperação. Guarde a saída do horário, o estado da escrita e a confirmação de inclusão de `postgrid_agent` no registro da mudança, sem imprimir conteúdo SQL.

## Restaurar e validar

Prepare um projeto Compose isolado com outro nome, volume e diretório de segredos. Use o Compose e a imagem correspondentes à versão do dump. Suba exclusivamente o serviço PostgreSQL, crie `postgrid_app` com `\password` e execute a restauração em um banco novo e vazio. Não monte o volume de produção nem restaure sobre ele. Use `pgc_restore` apontando para o ambiente isolado e confirme a identidade da instância antes de executar.

```bash
pgc_restore() {
  docker compose --env-file /etc/postgrid-restore/compose.env -f compose.prod.yaml \
    -p postgrid-restore "$@"
}
pgc_restore up -d --wait postgres
# Crie o papel de runtime conforme DEPLOY.md antes de restaurar.
set -o pipefail
gpg --decrypt "$BACKUP_FILE" \
  | pgc_restore exec -T postgres pg_restore -U postgrid -d postgrid \
    --no-owner --no-acl --exit-on-error --single-transaction
pgc_restore run --rm migrate
```

Na instância isolada, verifique a versão de schema, o provedor, a capacidade do papel de runtime consultar o banco, os vínculos, eventos de auditoria e operações. Faça as verificações sem imprimir dados de clientes. Para subir uma cópia do painel, bloqueie sua saída para agentes reais, mantenha escrita desabilitada, use origem HTTPS isolada e restrinja acesso. Teste login e segundo fator com responsável autorizado. Registre duração e ponto restaurado. Só direcione tráfego ao banco recuperado depois das verificações e da aprovação da equipe operadora.

### Restaurar MariaDB legado em alvo isolado

Provisione uma segunda instância MariaDB 11.8.6 vazia, sem tráfego de e-mail e acessível somente à equipe de recuperação. Execute no host dessa instância. A entrada do cliente é o SQL descriptografado e os comandos não exibem o conteúdo:

```bash
set -euo pipefail
gpg --batch --decrypt "$MAIL_BACKUP_FILE" \
  | sudo mariadb --no-defaults --protocol=socket --user=root
sudo mariadb --no-defaults --protocol=socket --user=root --batch --skip-column-names \
  --execute="SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME IN ('mailserver','postgrid_agent') ORDER BY SCHEMA_NAME"
```

A consulta lista somente os nomes dos schemas restaurados. Compare a presença de `postgrid_agent` com o registro do backup; confira tabelas/índices e grants com DBA, sem consultar ou imprimir mensagens, endereços ou hashes. O dump com `--databases` recria os nomes originais, portanto restaure somente no alvo vazio. Não o canalize para a instância de e-mail em produção. Para cutover, pare novas operações do Postgrid, coordene a parada/retomada do Postfix e Dovecot com a equipe de e-mail, atualize de forma controlada os endpoints dos serviços e do agente, e valide entrega SMTP/LMTP e IMAP. O estado do Maildir requer restauração própria e alinhada ao ponto do banco. Preserve a instância original para retorno até validar o corte.

O dump não recria contas e privilégios MariaDB. No alvo isolado, recrie as contas de serviço com credenciais novas ou recuperadas pelo cofre e reaplique os grants aprovados de [`mariadb-reader.sql`](../infrastructure/deploy/mariadb-reader.sql) e, apenas no modo de escrita aprovado, [`mariadb-writer.sql`](../infrastructure/deploy/mariadb-writer.sql). Não copie credenciais para o dump, shell history ou logs.

## Atualizar

1. Registre estado do inventário e dos serviços de e-mail, interrompa operações sensíveis novas e reconcilie pendentes. Para retornar a leitura, remova `POSTGRID_MAIL_WRITES=1` do ambiente do painel e do shell usado pelo Compose. Para escrita do agente, remova o drop-in, recarregue o systemd e reinicie somente o agente. Confirme `writes:false` em ambas as pontas.
2. Faça o backup administrativo. Leia as migrations e valide a release seguinte contra uma restauração isolada. Defina se a versão anterior suporta o esquema resultante.
3. Confira a versão do binário e a configuração de destino do Compose. Em atualização com migrations, pare o painel e o proxy com `pgc stop proxy web`. Aponte o manifesto para a nova imagem e execute `pgc run --rm migrate`. Suba novamente com `pgc up -d --wait web proxy`.
4. Para atualizar o agente, use o instalador com o binário e seu SHA-256 aprovado. Revise a unidade e faça `sudo systemctl restart postgrid-agent.service` na janela. Valide os dois health checks, o teste de conectividade, a autorização e o inventário. Os serviços SMTP, IMAP, LMTP e Roundcube continuam nas unidades originais.
5. Registre resultados. Reative operações de escrita pelo [procedimento de habilitação](DEPLOY.md#habilitar-escrita-na-janela-autorizada) e somente para o escopo liberado.

## Reverter

1. Desabilite novas escritas nas duas pontas. Preserve o estado atual do PostgreSQL para investigação e o conjunto de identificadores em reconciliação. Restabeleça primeiro a leitura quando possível.
2. Se a imagem anterior for compatível com o esquema atual, aponte para o digest anterior e recrie painel e proxy com `pgc up -d --wait web proxy`. Preserve o volume. Se a compatibilidade exigir o esquema anterior, pare o painel, preserve o volume atual e restaure o backup em volume novo seguindo a seção anterior. O corte para o backup recupera o PostgreSQL no instante do dump, com perda de alterações cadastrais, sessões e auditoria posteriores.
3. Se o agente for a causa, reinstale o binário da última release compatível com checksum conferido. O instalador mantém o pacote anterior em `/var/lib/postgrid-agent/rollback/`. Se os dois arquivos `.previous` existirem, restaure binário/unidade e recarregue o systemd:

   ```bash
   sudo install -o root -g root -m 0755 /var/lib/postgrid-agent/rollback/postgrid-agent.previous /usr/local/libexec/postgrid-agent
   sudo install -o root -g root -m 0644 /var/lib/postgrid-agent/rollback/postgrid-agent.service.previous /etc/systemd/system/postgrid-agent.service
   sudo systemctl daemon-reload
   if sudo systemctl is-active --quiet postgrid-agent.service; then sudo systemctl restart postgrid-agent.service; fi
   ```

   Para retirar sua integração, execute `sudo systemctl disable --now postgrid-agent.service`, feche sua regra de ingresso e revogue apenas as credenciais do agente depois de preservar recibos necessários.
4. Valide painel, teste de conectividade, inventário, registros administrativos e continuidade do e-mail. Compare as operações posteriores ao backup com os recibos e o estado atual do MariaDB antes de liberar novas escritas. Uma reversão de painel ou de PostgreSQL deixa válidas as alterações já confirmadas no MariaDB. Trate correções de caixa ou alias individualmente com autorização e auditoria.

Preserve os volumes e backups até encerrar o incidente. Um rollback do painel ou do PostgreSQL administrativo **não** restaura `mailserver` nem desfaz mudanças de caixas/aliases que já foram confirmadas no MariaDB. Comandos de parada, como `pgc stop`, são suficientes para retirar o painel de serviço durante a análise.

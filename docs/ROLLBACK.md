# Backup, atualização e rollback

Execute estes procedimentos em janela autorizada. Use o ambiente e o Compose da [instalação](DEPLOY.md). Registre os digests de imagens, o checksum do agente, a versão das migrations, o local do backup, os responsáveis e a hora de corte. Preserve os artefatos da release anterior e os metadados de operações de escrita pendentes.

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
sha256sum "$backup_file"
```

O plano de recuperação inclui o UUID do provedor, configuração de ingresso e saídas, versões das imagens e acesso aos segredos através do cofre. Coordene a política de backup do MariaDB e do Maildir com a equipe de e-mail, incluindo os recibos de `postgrid_agent` quando a escrita estiver habilitada. Teste a recuperação de cada backup periódico em uma instância de restauração isolada.

## Restaurar e validar

Prepare um projeto Compose isolado com outro nome, volume e diretório de segredos. Use o Compose e a imagem correspondentes à versão do dump. Suba exclusivamente o serviço PostgreSQL, crie `postgrid_app` com `\password` e execute a restauração em um banco novo e vazio. Use `pgc_restore` apontando para o ambiente isolado. Confirme a identidade da instância antes de executar.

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

Na instância isolada, verifique as migrations, o provedor, a capacidade do papel de runtime consultar o banco, os vínculos, os eventos de auditoria e os registros de operações. Faça as verificações sem imprimir dados de clientes. Para subir uma cópia do painel, bloqueie sua saída para os agentes reais, mantenha as escritas desabilitadas, use uma origem HTTPS isolada e restrinja quem pode acessá-la. Teste login e segundo fator com responsável autorizado. Registre a duração e o ponto restaurado. Para recuperação da instalação, só direcione tráfego ao banco restaurado após essas verificações e aprovação da equipe operadora.

## Atualizar

1. Registre o estado do inventário e dos serviços de e-mail, interrompa novas operações sensíveis e reconcilie as pendentes. Retire `POSTGRID_MAIL_WRITES=1` do ambiente do painel e do shell usado pelo Compose. Para a manutenção do agente, remova o drop-in de escrita, recarregue o systemd e reinicie somente o agente. Confirme que o health reporta `writes:false`.
2. Faça o backup administrativo. Leia as migrations e valide a release seguinte contra uma restauração isolada. Defina se a versão anterior suporta o esquema resultante.
3. Confira a versão do binário e a configuração de destino do Compose. Em atualização com migrations, pare o painel e o proxy com `pgc stop proxy web`. Aponte o manifesto para a nova imagem e execute `pgc run --rm migrate`. Suba novamente com `pgc up -d --wait web proxy`.
4. Para atualizar o agente, use o instalador com o binário e seu SHA-256 aprovado. Revise a unidade e faça `sudo systemctl restart postgrid-agent.service` na janela. Valide os dois health checks, o teste de conectividade, a autorização e o inventário. Os serviços SMTP, IMAP, LMTP e Roundcube continuam nas unidades originais.
5. Registre resultados. Reative operações de escrita pelo [procedimento de habilitação](DEPLOY.md#habilitar-escrita-na-janela-autorizada) e somente para o escopo liberado.

## Reverter

1. Desabilite novas escritas nas duas pontas. Preserve o estado atual do PostgreSQL para investigação e o conjunto de identificadores em reconciliação. Restabeleça primeiro a leitura quando possível.
2. Se a imagem anterior for compatível com o esquema atual, aponte para o digest anterior e recrie painel e proxy com `pgc up -d --wait web proxy`. Preserve o volume. Se a compatibilidade exigir o esquema anterior, pare o painel, preserve o volume atual e restaure o backup em volume novo seguindo a seção anterior. O corte para o backup recupera o PostgreSQL no instante do dump, com perda de alterações cadastrais, sessões e auditoria posteriores.
3. Se o agente for a causa, reinstale o binário da última release compatível com o checksum correspondente. Reaplique a configuração privada conhecida, valide a unidade e reinicie somente o agente. Para retirar sua integração, execute `sudo systemctl disable --now postgrid-agent.service`, feche sua regra de ingresso e revogue apenas as credenciais do agente após preservar os recibos necessários.
4. Valide painel, teste de conectividade, inventário, registros administrativos e continuidade do e-mail. Compare as operações posteriores ao backup com os recibos e o estado atual do MariaDB antes de liberar novas escritas. Uma reversão de painel ou de PostgreSQL deixa válidas as alterações já confirmadas no MariaDB. Trate correções de caixa ou alias individualmente com autorização e auditoria.

Preserve os volumes e backups até encerrar o incidente. Comandos de parada, como `pgc stop`, são suficientes para retirar o painel de serviço durante a análise.

# Contrato do agente v1

A conexão direta ao agente exige TLS 1.3, CA, nome do servidor e SHA-256 do certificado folha nos dois sentidos. O painel valida a origem cadastrada contra `POSTGRID_AGENT_ENDPOINTS`, valida os resultados DNS e fixa o endereço usado na conexão. O agente opera apenas sobre pares `id:nome` de `MAIL_DOMAIN_SCOPES` verificados no legado.

| Método e rota | Parâmetros e retorno |
| --- | --- |
| `GET /v1/health` | `{status:"ok",writes:false}` com MariaDB acessível. `writes` indica configuração e disponibilidade do registro operacional. |
| `GET /v1/domains` | `{items:[{id,name}]}` dos escopos locais confirmados. |
| `GET /v1/mailboxes` | `domainId,domainName,limit[,after,search,status]` → `{items:[{id,email,active}],next}`. |
| `GET /v1/mailbox` | `domainId,domainName,mailboxId` → `{id,email,active}`. |
| `GET /v1/aliases` | `domainId,domainName,limit[,after,search]` → `{items:[{id,source,destination}],next}`. |
| `GET /v1/storage` | `domainId,domainName` → `{sampledAt,complete,items:[{id,email,diskBytes,logicalBytes,available}]}`. |
| `POST /v1/operations` | Alteração com JSON versionado abaixo. Retorna recibo transacional. |
| `GET /v1/operations` | `domainId,domainName,operation` → recibo durável ou 404 enquanto ausente. |

Os identificadores seguem o schema legado. `domainId` é `INT UNSIGNED` (1 a 4294967295) e trafega como número JSON. IDs de caixa e de alias (`id`, `mailboxId`, `aliasId`, `after`, `next` e `resourceId`) são `BIGINT UNSIGNED` (1 a 18446744073709551615). Eles trafegam como texto decimal canônico, sem zeros à esquerda, porque excedem o maior inteiro exato do JavaScript (2^53 − 1). O painel guarda `resourceId` em `numeric(20,0)` e o ID de domínio em `bigint`. O limite de listagem vai de 1 a 100. A pesquisa trata curingas SQL como literais. `status` aceita `active` ou `suspended`. `next` é nulo quando não há outra página. `active` representa `virtual_users.active = 1`.

## Operações

Todos os pedidos têm `operation` UUID v4, `domainId`, `domainName` e `action`. O painel resolve a identificação legada a partir do escopo autorizado.

| Ação | Campos adicionais |
| --- | --- |
| `mailbox.create` | `email,password` |
| `mailbox.password` | `mailboxId,password` |
| `mailbox.suspend`, `mailbox.reactivate` | `mailboxId` |
| `alias.create` | `source,destination` |
| `alias.update` | `aliasId,source,destination,previousSource,previousDestination` |
| `alias.remove` | `aliasId,previousSource,previousDestination` |

O agente grava `{operation,status,code,resourceId}` com status `applied` ou `rejected` na mesma transação MariaDB que a alteração. O recibo mora em `postgrid_agent`, schema separado de `mailserver`. O UUID é vinculado a domínio, ação e alvo. Um recibo já existente nunca reaplica a alteração. O painel registra a tentativa antes do envio e reconcilia por consulta. Um timeout pode ocorrer após o commit. Resultado ausente permanece indeterminado e o painel nunca reenvia a operação automaticamente.

A criação e redefinição usam `{BLF-CRYPT}$2y$`, bcrypt custo 12, de 12 a 72 bytes UTF-8 e rejeição de NUL. Apenas criação ou redefinição grava o hash. As demais alterações preservam os hashes existentes. O agente não oferece exclusão de caixa.

Cada linha de `virtual_aliases` é um par origem e destino com `UNIQUE(source, destination)`. Uma origem legada com vários destinos aparece como várias linhas, cada uma com seu ID, e o Postfix entrega a todas. O agente lista todas as linhas e permite remover uma delas. Ele recusa com `alias_multiple_destinations` a edição de uma linha desse grupo e qualquer cadeia nova que passe por ele. A criação e edição de aliases aceitam um destino do mesmo domínio para todos os papéis. Cada cadeia deve terminar numa caixa ativa e a validação rejeita ciclos, ambiguidades, encaminhamentos entre servidores e catch-all. Uma rota legada que dependa de um alias removido pode exigir manutenção separada. Alterações externas ao agente não participam da trava de concorrência.

O status HTTP 400 indica dados inválidos, 403 modo de leitura, 404 falta de escopo ou de recurso, 409 reutilização incompatível de UUID e 503 falha de serviço. Segredos são omitidos de recibos, auditoria e respostas.

## Coleta de armazenamento

`AGENT_MAIL_ROOT` habilita snapshots periódicos. No Linux o agente abre os diretórios com descritores, rejeita links e travessia de montagem e usa metadados para medir bytes alocados e tamanho lógico em `cur`/`new`. O limite atual é de 500 caixas por domínio. Coleta truncada ou com erros é mostrada como parcial. Totais agregam as caixas visíveis e podem contar alocações compartilhadas entre Maildirs diferentes. A coleta não corresponde a quotas.

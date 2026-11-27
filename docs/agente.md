# Contrato do agente v1

O painel abre uma conexão HTTPS privada diretamente com o agente cadastrado. A versão mínima é TLS 1.3. O painel valida CA, nome no certificado e SHA-256 da folha DER. O agente exige certificado de cliente válido e pin SHA-256 da folha DER. A lista de escopos locais contém pares únicos `id:nome`, cadastrados por quem administra o host.

## GET /v1/mailboxes

Consulta idempotente e sem efeitos no MariaDB. Parâmetros obrigatórios `domainId`, `domainName`, `limit`. Parâmetros opcionais `after` e `search`. Cada parâmetro admite um único valor. IDs e cursor são inteiros positivos de 32 bits com sinal. O limite vai de 1 a 100. O domínio segue o formato DNS ASCII em minúsculas. A busca tem até 80 caracteres e trata curingas SQL como literais.

```json
{
  "items": [{ "id": 42, "email": "contato@aroeira.test", "active": true }],
  "next": null
}
```

A ordenação é crescente por ID. `next` é o ID do último item da página quando há mais resultados. O próximo pedido conserva domínio, pesquisa e limite. Um domínio sem contas produz `items: []`. `active` indica exclusivamente que `virtual_users.active = 1`.

| Status | Significado |
| --- | --- |
| 200 | Página válida |
| 400 | Parâmetros inválidos |
| 404 | Escopo não permitido ou vínculo legado divergente |
| 503 | Consulta ao MariaDB indisponível |

Há um contrato complementar em TypeScript em `packages/contracts`. O navegador usa `GET /api/mailboxes?server=<uuid>&domain=<nome>` e o painel deriva `domainId` do registro administrativo autorizado. Adicione `after` e `search` quando necessário. A API do painel responde também com 401 por falta de sessão e 429 ao atingir 60 consultas por minuto por usuário. Respostas são privadas e sem cache HTTP.

O agente usa somente SELECT com parâmetros e uma lista explícita de colunas. O usuário MariaDB carece de privilégio até para ler `virtual_users.password`. O agente não tem acesso ao Maildir nesta etapa.

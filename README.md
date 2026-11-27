# Postgrid

Fundação proprietária e self-hosted para administração de e-mail corporativo. A interface em português brasileiro oferece visão geral, consultas de empresas, domínios, caixas postais, servidores, auditoria e configuração do segundo fator.

## Laboratório de e-mail

Use `pnpm lab:up` para provisionar duas instâncias fictícias com escrita opt-in e checagens de protocolo. Use `pnpm lab:test` para a suíte de navegador. Consulte os requisitos e portas em [Laboratório](docs/LABORATORIO.md) e as evidências em [STATUS.md](STATUS.md).

## Ambiente demonstrativo

Requisitos: Node.js 24, pnpm 11, Docker com Compose v2 e OpenSSL 3. Em Windows, informe o caminho do OpenSSL pela variável `OPENSSL_BIN` se ele estiver fora do PATH. O ambiente usa apenas dados em domínios reservados `.test`.

```sh
pnpm local:init
docker compose --env-file .local/compose.env -f compose.yaml -f compose.demo.yaml build
docker compose --env-file .local/compose.env -f compose.yaml -f compose.demo.yaml run --rm migrate
docker compose --env-file .local/compose.env -f compose.yaml -f compose.demo.yaml run --rm seed
docker compose --env-file .local/compose.env -f compose.yaml -f compose.demo.yaml up -d --wait
```

Abra [o painel local](http://localhost:3000). As contas e senhas geradas do admin e do gestor ficam em `.local/compose.env`. As chaves locais expiram após 30 dias. Para repetir a inicialização com chaves novas, gere um novo diretório `.local` e use novos volumes de demonstração. Senhas e pins são vinculados ao bootstrap.

## Validação

```sh
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm test
pnpm build
(cd agent && go vet ./... && go test ./...)
pnpm exec playwright install chromium
node --env-file=.local/compose.env node_modules/@playwright/test/cli.js test
```

Execute Playwright com o ambiente demonstrativo ativo. Os testes entram pela interface, consultam o MariaDB pelo agente Go, verificam isolamento e exercitam o segundo fator. Para parar os serviços preservando os dados, use os mesmos argumentos de Compose com `down`.

## Documentação

- [Arquitetura e limites desta etapa](docs/arquitetura.md)
- [Contrato mTLS do agente](docs/agente.md)
- [Operação e preparação de uma instalação](docs/operacao.md)
- [Diretrizes da interface](DESIGN.md)

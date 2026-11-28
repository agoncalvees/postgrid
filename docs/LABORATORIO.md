# Laboratório local

O projeto Compose `postgrid-lab` cria duas instâncias fictícias de e-mail. O painel e o PostgreSQL administrativo são compartilhados; cada instância tem MariaDB, agente mTLS, Postfix, Dovecot e Roundcube próprios. Os serviços e contas usam dados descartáveis do laboratório. Redes de e-mail são internas, Postfix restringe destinos e as portas publicadas escutam somente em loopback.

## Pré-requisitos

- Node.js 24.14 ou superior, pnpm **11.10.0**, Git e acesso HTTPS aos registries de imagens.
- Engine Docker local em Linux e Docker Compose v2; o laboratório não aceita endpoint Docker remoto.
- Pelo menos 8 GB livres no disco que contém `.local/` e portas TCP locais 3000, 8080, 8081, 1587, 1993, 2587 e 2993 livres.
- cURL com SMTP e IMAPS habilitados e OpenSSL 3. O OpenSSL gera a PKI descartável; configure `OPENSSL_BIN` quando o executável padrão não for OpenSSL 3.

O script `node infrastructure/local/preflight-lab.mjs` verifica esses requisitos, o engine, o Compose, o socket local e as portas. `pnpm lab:up` também o executa antes de gerar certificados ou credenciais. Corrija todos os itens `BLOQUEIO`; `REVISAR` informa uma condição que precisa ser avaliada antes do uso.

## Mac com OrbStack ou Docker Desktop

1. Baixe OrbStack em [orbstack.dev/download](https://orbstack.dev/download), abra o `.dmg`, arraste OrbStack para Applications e inicie o app. Aguarde o ícone indicar que o engine Docker está pronto. O CLI `docker`, Compose e o contexto `orbstack` são fornecidos pelo app. Em Apple Silicon, as imagens multi-arquitetura usam ARM64 nativo.
2. Abra um terminal novo e confirme que `docker` e Compose estão disponíveis no contexto local:

   ```sh
   docker context use orbstack
   docker info --format '{{.OSType}} {{.ServerVersion}}'
   docker compose version --short
   docker context inspect --format '{{.Endpoints.docker.Host}}'
   ```

   O primeiro resultado precisa começar com `linux`, Compose precisa ser v2 e o endpoint precisa ser socket local. Não use `DOCKER_HOST` para apontar a outro host.

   **Alternativa Docker Desktop:** baixe o `.dmg` Apple Silicon ou Intel em [Install Docker Desktop on Mac](https://docs.docker.com/desktop/setup/install/mac-install/), abra-o, arraste Docker para Applications, inicie o app e aceite o contrato exibido. Aguarde o engine ficar pronto, selecione o contexto Desktop e execute os mesmos quatro comandos de verificação:

   ```sh
   docker context use desktop-linux
   docker info --format '{{.OSType}} {{.ServerVersion}}'
   docker compose version --short
   docker context inspect --format '{{.Endpoints.docker.Host}}'
   ```

   Confirme os termos/licença atuais do Docker Desktop para o uso pretendido.
3. Instale Node.js 24.22.3 do tarball oficial e confira o SHA-256 publicado no mesmo diretório. No Mac Apple Silicon use `darwin-arm64`; em Mac Intel use `darwin-x64`:

   ```sh
   set -euo pipefail
   NODE_VERSION=24.22.3
   case "$(uname -m)" in
     arm64) NODE_ARCH=darwin-arm64 ;;
     x86_64) NODE_ARCH=darwin-x64 ;;
     *) printf '%s\n' 'Arquitetura Mac não suportada.' >&2; exit 1 ;;
   esac
   mkdir -p "$HOME/.local/src" "$HOME/.local/node-v$NODE_VERSION" "$HOME/.local/bin"
   cd "$HOME/.local/src"
   curl -fsSLO "https://nodejs.org/dist/v$NODE_VERSION/node-v$NODE_VERSION-$NODE_ARCH.tar.xz"
   curl -fsSLO "https://nodejs.org/dist/v$NODE_VERSION/SHASUMS256.txt"
   grep "node-v$NODE_VERSION-$NODE_ARCH.tar.xz$" SHASUMS256.txt | shasum -a 256 -c -
   tar -xJf "node-v$NODE_VERSION-$NODE_ARCH.tar.xz" --strip-components=1 -C "$HOME/.local/node-v$NODE_VERSION"
   export PATH="$HOME/.local/node-v$NODE_VERSION/bin:$HOME/.local/bin:$PATH"
   npm install --global --prefix "$HOME/.local" corepack@0.36.0
   corepack enable --install-directory "$HOME/.local/bin" pnpm
   ```

   Instale Homebrew pelo procedimento oficial em [brew.sh](https://brew.sh/) se ainda não estiver presente e rode `brew install openssl@3 curl`. Configure:

   ```sh
   export OPENSSL_BIN="$(brew --prefix openssl@3)/bin/openssl"
   export PATH="$(brew --prefix curl)/bin:$HOME/.local/bin:$PATH"
   pnpm --version
   curl -V
   "$OPENSSL_BIN" version
   ```

   `pnpm --version` deve imprimir `11.10.0`; em `curl -V`, a lista `Protocols` deve conter `smtp` e `imaps`; OpenSSL deve mostrar versão 3.
4. Na raiz do repositório, instale dependências, rode o preflight e inicie o laboratório:

   ```sh
   pnpm install --frozen-lockfile
   node infrastructure/local/preflight-lab.mjs
   pnpm lab:up
   pnpm exec playwright install chromium
   pnpm lab:test
   ```

## Debian 13 trixie AMD64

Use Debian 13 `trixie` em AMD64. A instalação do Engine abaixo usa o repositório oficial Docker; veja também [Install Docker Engine on Debian](https://docs.docker.com/engine/install/debian/). Avalie os pacotes Docker preexistentes antes de continuar: não remova pacotes nem diretórios de dados automaticamente.

1. Confirme distribuição e arquitetura e instale as ferramentas do repositório:

   ```sh
   . /etc/os-release
   test "$ID" = debian && test "$VERSION_ID" = 13 && test "$VERSION_CODENAME" = trixie
   test "$(dpkg --print-architecture)" = amd64
   sudo apt-get update
   sudo apt-get install -y ca-certificates curl xz-utils openssl
   sudo install -m 0755 -d /etc/apt/keyrings
   sudo curl -fsSL https://download.docker.com/linux/debian/gpg -o /etc/apt/keyrings/docker.asc
   sudo chmod a+r /etc/apt/keyrings/docker.asc
   ```

2. Adicione o repositório para trixie/amd64 e instale Engine, CLI, Buildx e Compose v2:

   ```sh
   sudo tee /etc/apt/sources.list.d/docker.sources >/dev/null <<'EOF'
   Types: deb
   URIs: https://download.docker.com/linux/debian
   Suites: trixie
   Components: stable
   Architectures: amd64
   Signed-By: /etc/apt/keyrings/docker.asc
   EOF
   sudo apt-get update
   sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
   sudo systemctl enable --now docker
   ```

3. Instale Node.js 24.22.3 do tarball oficial em espaço do operador e confira o SHA-256 publicado. Instale Corepack em `~/.local` e ative o pnpm:

   ```sh
   set -euo pipefail
   NODE_VERSION=24.22.3
   mkdir -p "$HOME/.local/src" "$HOME/.local/node-v$NODE_VERSION" "$HOME/.local/bin"
   cd "$HOME/.local/src"
   curl -fsSLO "https://nodejs.org/dist/v$NODE_VERSION/node-v$NODE_VERSION-linux-x64.tar.xz"
   curl -fsSLO "https://nodejs.org/dist/v$NODE_VERSION/SHASUMS256.txt"
   grep "node-v$NODE_VERSION-linux-x64.tar.xz$" SHASUMS256.txt | sha256sum -c -
   tar -xJf "node-v$NODE_VERSION-linux-x64.tar.xz" --strip-components=1 -C "$HOME/.local/node-v$NODE_VERSION"
   export PATH="$HOME/.local/node-v$NODE_VERSION/bin:$HOME/.local/bin:$PATH"
   npm install --global --prefix "$HOME/.local" corepack@0.36.0
   corepack enable --install-directory "$HOME/.local/bin" pnpm
   ```

4. O socket Docker concede poderes equivalentes a root. Para um operador local autorizado que precisa executar `pnpm lab:*`, conceda acesso ao grupo `docker` e faça logout/login; não use essa conta para acesso compartilhado ou não confiável:

   ```sh
   sudo usermod -aG docker "$USER"
   ```

   Após novo login, confirme o runtime e mantenha o contexto local:

   ```sh
   docker info --format '{{.OSType}} {{.ServerVersion}}'
   docker compose version --short
   docker context inspect --format '{{.Endpoints.docker.Host}}'
   ```

   `docker info` deve mostrar `linux`; o endpoint deve ser local. Evite `DOCKER_HOST`/contextos remotos. O preflight requer cURL com protocolos SMTP e IMAPS, OpenSSL 3, 8 GB livres e as portas indicadas acima. `sudo apt-get install` acima fornece cURL/OpenSSL; confirme `curl -V` contém `smtp imaps` e `openssl version` mostra versão 3.
5. Na raiz do repositório, rode:

   ```sh
   pnpm install --frozen-lockfile
   node infrastructure/local/preflight-lab.mjs
   pnpm lab:up
   sudo env "PATH=$PATH" pnpm exec playwright install-deps chromium
   pnpm exec playwright install chromium
   pnpm lab:test
   ```

   O primeiro `pnpm lab:up` gera certificados e credenciais fictícios sob `.local/lab/`, prepara MariaDB, executa migração/seed e sobe os serviços. Se já existir `.local/lab/compose.env`, `local:init` conserva o ambiente; use `pnpm lab:down` antes de remover deliberadamente o estado para iniciar com novos dados.

## Usar e encerrar

Após `pnpm lab:up`, o painel fica em `http://localhost:3000`, os webmails em `http://localhost:8080` e `http://localhost:8081`; SMTP submission e IMAPS ficam em 1587/1993 e 2587/2993. A CA fictícia está em `.local/lab/ca.pem`. Rode `pnpm lab:smoke` para os protocolos e `pnpm lab:test` para Playwright.

```sh
pnpm lab:down
```

`lab:down` preserva volumes nomeados e os arquivos `.local/lab/`; isso mantém os dados de teste para a próxima execução. Para apagar o estado de laboratório, confirme que a composição `postgrid-lab` está parada e remova somente seus volumes nomeados explicitamente. Não use `docker system prune` como limpeza do projeto.

## Versões e evidências

O Dockerfile verifica as versões upstream de Postfix 3.10.13 e Dovecot 2.4.1 pelos metadados dos pacotes instalados no Debian 13. As referências Compose são MariaDB 11.8.6 e Roundcube 1.6.20. Use `node infrastructure/local/verify-images.mjs` para conferir pins e manifests AMD64/ARM64 das imagens externas. Registre saída de `pnpm lab:up`, `pnpm lab:smoke` e `pnpm lab:test` em cada arquitetura antes de afirmar paridade. A execução depende de Engine Linux; a ausência do runtime é reportada pelo `lab.mjs` em português claro.

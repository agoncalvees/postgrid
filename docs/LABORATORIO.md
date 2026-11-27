# Laboratório local

O projeto Compose `postgrid-lab` cria duas instâncias fictícias de e-mail. O painel e o PostgreSQL são compartilhados, e cada instância tem MariaDB, agente com mTLS, Postfix, Dovecot e Roundcube próprios. As duas usam IDs legados 1 e 2 com nomes diferentes. As redes de e-mail são internas. Postfix restringe o trânsito aos destinos locais de cada instância. As portas publicadas usam loopback.

## Iniciar no Mac

Instale Docker Desktop ou outro Engine Linux compatível com Docker Compose v2, Node.js 24, pnpm 11, cURL com SMTP/IMAP/TLS e OpenSSL 3. No macOS use `OPENSSL_BIN` se o binário padrão for LibreSSL sem as opções necessárias. As imagens são construídas para a plataforma do Engine. Use AMD64 explicitamente apenas quando uma imagem não oferecer a arquitetura nativa.

```sh
pnpm install --frozen-lockfile
pnpm lab:up
pnpm exec playwright install chromium
pnpm lab:test
pnpm lab:down
```

O bootstrap grava credenciais e certificados sob `.local/lab/`. O arquivo `compose.env` contém as contas geradas. O painel usa `http://localhost:3000`, os webmails usam `http://localhost:8080` e `http://localhost:8081`. Os pares SMTP submission e IMAPS são 1587/1993 e 2587/2993. Use a CA fictícia `.local/lab/ca.pem` para verificar TLS dos protocolos.

## Versões e evidências

O Dockerfile do laboratório verifica Postfix 3.10.13 e Dovecot 2.4.1 no Debian 13. O Compose declara MariaDB 11.8.6 e Roundcube 1.6.20. As revisões de segurança Debian podem variar. Verifique o resultado de build, os manifests das imagens e os protocolos em cada arquitetura antes de considerar a paridade comprovada. [Pacote Debian Postfix](https://packages.debian.org/trixie/mail/postfix) · [Pacotes de e-mail Debian](https://packages.debian.org/stable/mail/) · [Notas do Roundcube](https://roundcube.net/news/)

A configuração Compose foi analisada em Windows com o cliente Compose. Execução Docker e protocolos Linux estão sujeitos à validação descrita em [STATUS.md](../STATUS.md) e [HOMOLOGACAO.md](HOMOLOGACAO.md).

# Postgrid

Produto proprietário self-hosted. Interface em português brasileiro.

- Preserve o esquema `mailserver`. Migrations são exclusivas do PostgreSQL administrativo.
- Leia [arquitetura](docs/arquitetura.md) e [contrato do agente](docs/agente.md) antes de alterar fronteiras.
- Autorize operações no servidor e derive escopos do PostgreSQL. Consulte e-mail somente pelo agente.
- Nunca inclua senhas, hashes, chaves privadas ou dados de produção em logs, testes ou commits.
- Valide lint, tipos, build, Vitest, Go e Playwright antes de entregar mudanças.

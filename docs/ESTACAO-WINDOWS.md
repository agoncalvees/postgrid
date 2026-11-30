# Painel Postgrid na estação Windows

Modo de execução do piloto Papa1: o painel e um PostgreSQL 18 dedicado rodam como processos do usuário na estação Windows da TRIADE, ambos em `127.0.0.1`. O agente é alcançado por um túnel SSH aberto pelo operador. Não há Docker, serviço do Windows, privilégio de administrador nem porta exposta à rede. Decisões e modelo de ameaças estão em [TUNEL-PAINEL.md](TUNEL-PAINEL.md).

| Componente | Endereço |
| --- | --- |
| Painel | `http://127.0.0.1:3230` |
| PostgreSQL dedicado | `127.0.0.1:55433`, papéis `postgrid` (proprietário) e `postgrid_app` (runtime) |
| Túnel para o Papa1 | `127.0.0.1:28443` → `127.0.0.1:8443` no Papa1 |
| Estado e segredos | `%USERPROFILE%\postgrid-local\producao`, com ACL somente para o usuário |

## Requisitos

- Node.js 24.14 ou superior e pnpm 11.10 (`corepack enable; corepack prepare pnpm@11.10.0 --activate`).
- Binários do PostgreSQL 18 para Windows x64 (zip oficial da EnterpriseDB) extraídos em `%USERPROFILE%\postgrid-local\pgsql`. Outro caminho pode ser indicado em `POSTGRID_PG_BIN`.
- Git for Windows, que fornece OpenSSL 3 e Git Bash para a PKI, e o cliente OpenSSH do Windows.
- A cópia integral do código-fonte da release, com o build do painel:

```powershell
pnpm install --frozen-lockfile
pnpm build
```

## Instalação

```powershell
node infrastructure\windows\workstation.mjs init
```

Cria o PostgreSQL dedicado com SCRAM e somente loopback, os papéis separados, aplica todas as migrations (incluindo `0003`) e concede os privilégios de runtime. Também gera os segredos (`BETTER_AUTH_SECRET`, senhas e ID da instalação) em `secrets\postgrid.env`.

Bootstrap do master, com a senha digitada de forma oculta e removida da sessão em seguida:

```powershell
$env:POSTGRID_ADMIN_EMAIL = 'master@empresa.exemplo'
$env:POSTGRID_ADMIN_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR((Read-Host 'Senha do master (14+)' -AsSecureString)))
node infrastructure\windows\workstation.mjs bootstrap
Remove-Item Env:POSTGRID_ADMIN_PASSWORD
```

Importe o certificado cliente do painel gerado por `pki/gerar-certificados.sh` (pacote do agente). A chave da CA **não** é importada.

```powershell
node infrastructure\windows\workstation.mjs pki-import $HOME\postgrid-papa1-pki
```

## Operação

```powershell
node infrastructure\windows\workstation.mjs tunnel postgrid-tunnel@PAPA1   # mostra o comando ssh do túnel
node infrastructure\windows\workstation.mjs start
node infrastructure\windows\workstation.mjs status
node infrastructure\windows\workstation.mjs stop
```

O painel inicia com `POSTGRID_MAIL_WRITES=0` e `POSTGRID_AGENT_ENDPOINTS` vazio. Só a origem `https://postgrid-agent.papa1.internal:8443` é aceita, pelo túnel local `28443`. O master cadastra o servidor com essa origem e o pin de `agent.pin`. Gestores e operadores não cadastram servidores.

Para abrir na estação, use `http://127.0.0.1:3230`. O painel não é acessível por outras máquinas.

## Backup e remoção

- **Backup:**
  ```powershell
  & $env:USERPROFILE\postgrid-local\pgsql\bin\pg_dump.exe -h 127.0.0.1 -p 55433 -U postgrid -Fc -f postgrid.dump postgrid
  ```
  A senha de `postgrid` está em `secrets\postgrid.env`.
- **Remoção:** `workstation.mjs stop` e apague `%USERPROFILE%\postgrid-local\producao`. Nada é instalado no sistema.

## Laboratório

[native-lab.mjs](../infrastructure/windows/native-lab.mjs) sobe a mesma topologia com dados fictícios para testes. Ela inclui PostgreSQL dedicado, dois MariaDB 11.8.6, o agente `readonly` e túneis locais de laboratório. Execute as suítes:

```powershell
node infrastructure\windows\native-lab.mjs init
node infrastructure\windows\native-lab.mjs reset prod
node --env-file=.local/native/native.env node_modules/@playwright/test/cli.js test -c playwright.integration.config.ts tests/integration/tunnel.spec.ts
node infrastructure\windows\native-lab.mjs reset demo
node --env-file=.local/native/native.env node_modules/@playwright/test/cli.js test
```

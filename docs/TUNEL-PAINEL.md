# Conexão do painel por túnel SSH

Modalidade para instalações self-hosted em que o agente escuta somente em `127.0.0.1:8443` no servidor de e-mail, como no Papa1, e o painel o alcança por um túnel SSH aberto pelo operador da instalação.

```
estação Windows (painel nativo)                                  Papa1
painel 127.0.0.1:3210 ─mTLS─▶ 127.0.0.1:18443 ═ssh -L (22)═▶ sshd ─▶ 127.0.0.1:8443 agente readonly ─socket─▶ MariaDB
        └─▶ PostgreSQL 18 dedicado 127.0.0.1:55432
```

## Configuração estática do operador

O operador da instalação, e não o master nem os gestores, define no ambiente do processo do painel:

```dotenv
POSTGRID_AGENT_TUNNELS=https://postgrid-agent.papa1.internal:8443=127.0.0.1:18443
```

- A chave é uma **origem lógica**, `https://NOME:PORTA`. O nome precisa ser DNS (com ponto), não pode ser IP, `localhost` nem `*.localhost`, e precisa constar no SAN do certificado do agente (`pki/gerar-certificados.sh --agent-name`).
- O destino é **somente** `127.0.0.1:PORTA` ou `[::1]:PORTA`, com porta entre 1024 e 65535 e sem repetição.
- No máximo 32 entradas. Qualquer entrada inválida faz todas as chamadas a agentes falharem, sem degradar para outro modo.
- A mesma origem não pode estar também em `POSTGRID_AGENT_ENDPOINTS`.

O master cadastra o servidor pela interface com essa origem lógica e o pin SHA-256 da folha do agente. Uma origem fora da configuração é recusada antes de qualquer conexão.

## Comportamento do cliente

| Etapa | Modo direto (inalterado) | Modo túnel |
| --- | --- | --- |
| Origem cadastrada | Precisa constar em `POSTGRID_AGENT_ENDPOINTS` | Precisa constar exatamente em `POSTGRID_AGENT_TUNNELS` |
| DNS | Resolve, recusa loopback, link-local, metadados e multicast e confere a faixa permitida | **Não resolve** o nome lógico |
| Destino TCP | Endereço resolvido e validado, porta da origem | Endereço e porta locais do túnel, da configuração estática |
| TLS | 1.3, CA, SNI e `checkServerIdentity` com o nome da origem, pin da folha e certificado cliente | Idêntico, com o nome lógico |
| Redirecionamentos | Qualquer status diferente de 200 é erro; nenhum redirecionamento é seguido | Idêntico |

## Modelo de ameaças

| Ameaça | Controle |
| --- | --- |
| SSRF por cadastro de servidor que aponte o painel para serviços locais (`127.0.0.1`, `localhost`, metadados) | Fora do mapa estático, loopback continua bloqueado no modo direto, inclusive quando o DNS resolve para loopback. O túnel só existe para origens listadas pelo operador. Testes: `tests/unit/agent-tunnel.test.ts` e o primeiro cenário de `tests/integration/tunnel.spec.ts`. |
| Gestor ou operador escolhendo endpoint | `server.create` exige master (`assertMaster` e `can(...,'manage')`). Gestor recebe 403 e operador também. Testado na integração. |
| Master apontando para destino arbitrário | Só funcionam as origens do mapa estático do ambiente, que o master não altera pela interface. |
| Processo local qualquer escutando na porta do túnel (porta sequestrada) | O painel exige a CA privada, o SAN do nome lógico e o pin da folha. Um serviço impostor não completa o handshake. Testado com pin incorreto e com CA intrusa. |
| Cliente indevido no agente através do túnel | O agente exige certificado cliente da CA e o pin `AGENT_CLIENT_PIN`. TLS 1.2, ausência de certificado e outro pin são recusados (`release/papa1-readonly/RELATORIO-TESTES.md`). |
| Abuso da conta SSH de túnel | Conta sem shell, chave dedicada com `restrict,port-forwarding,permitlisten="127.0.0.1:1",permitopen="127.0.0.1:8443",command="/usr/sbin/nologin"`. `port-forwarding` religa `-L` e `-R`: `permitopen` limita `-L` ao agente e `permitlisten` impede que a conta abra portas no Papa1 com `-R`. Achado do ensaio Debian: a linha da RC1, sem `permitlisten`, permitia `-R` e foi corrigida na RC2. O SSH transporta bytes já cifrados pelo TLS. |
| Exposição da porta do agente | O binário `readonly` só aceita `127.0.0.1:8443`. A unidade tem `IPAddressDeny=any` e `IPAddressAllow=localhost`. Nenhuma regra de firewall é aberta. |
| Exposição do painel na rede da estação | O painel nativo escuta em `127.0.0.1`. O Better Auth só aceita HTTP fora de HTTPS quando a origem é loopback. |
| Credenciais SSH no painel | O painel não armazena nem usa credenciais SSH. O túnel é aberto pelo operador com a própria chave. |
| Escrita acidental | Painel sem `POSTGRID_MAIL_WRITES=1`, agente `readonly` que recusa iniciar com escrita configurada e credencial MariaDB somente `SELECT`. |
| Configuração malformada | Uma entrada inválida falha fechada para todos os agentes. |

### Fora do escopo desta fase

- Abertura automática do túnel pelo painel, ou credenciais SSH guardadas pelo produto.
- Painel em contêiner usando o túnel. Exigiria publicar a porta do túnel numa interface alcançável pelo contêiner ou rodar o `ssh` dentro da rede do Compose. O modo nativo no Windows evita isso, e o túnel continua escutando só em `127.0.0.1` da estação.

## Decisões

1. **Painel nativo no Windows** para o piloto. Elimina a rede de contêineres, e PostgreSQL, painel e túnel ficam em loopback na estação.
2. **Mapa estático** em vez de liberar loopback por flag. `POSTGRID_LOCAL_LAB` continua restrito ao laboratório HTTP.
3. **Nome lógico obrigatório** para manter a validação de SAN e hostname, que não teria significado com `127.0.0.1` porque qualquer serviço local poderia apresentar esse SAN.
4. **Pin e CA inalterados.** O túnel não reduz nenhuma verificação TLS.

# Relatório de testes · Papa1 somente leitura · RC2

## Identificação

| Item | Valor |
| --- | --- |
| Versão | `2026.11.30-papa1-readonly-rc2` |
| Binário | `bin/postgrid-agent`, ELF 64-bit x86-64, estático, `CGO_ENABLED=0`, build `-tags readonly` |
| SHA-256 do binário | `650838e3e6233244edfbc84835cef7bd1c1e1d3a81314146755f1bd744490fae` |
| Código do agente | Idêntico ao da RC1; muda apenas a versão embutida (`-X main.version`) |
| Toolchain | Go 1.25.14 oficial |
| Referência anterior | RC1 `2026.11.30-papa1-readonly-rc1`, preservada e congelada (arquivos somente leitura, conferidos contra o próprio manifesto) |

Nenhum servidor da TRIADE foi acessado. Só foram usados dados fictícios. Senhas, chaves e DSNs dos ensaios ficaram em diretórios locais protegidos e não aparecem aqui.

## Mudanças em relação à RC1

| Mudança | Motivo |
| --- | --- |
| `authorized_keys` passa a incluir `permitlisten="127.0.0.1:1"` (TUNEL-SSH e RUNBOOK) | **Achado de segurança no `sshd` real.** `port-forwarding` religa `-L` e `-R`, e `permitopen` limita só `-L`. Com a linha da RC1, a conta de túnel abria portas na loopback do servidor com `ssh -R`. Corrigido e provado no Debian 13: `-L` para 8443 funciona e `-R` é recusado. `permitlisten="none"` invalida a chave e não é usado. **Não use a instrução de túnel da RC1.** |
| `sql/provisionar-leitor.sql` sem o marcador da senha no comentário | A substituição colocava a senha também numa linha de comentário. |
| Preflight sem avisos do shellcheck | `SC2034` (variável não usada) e `SC2088` (literal `~/Maildir` intencional, anotado) |
| Integração com o painel pelo túnel (`POSTGRID_AGENT_TUNNELS`) documentada | Nova modalidade do painel, entregue e testada nesta etapa |
| `RUNBOOK-PAPA1.md` | Roteiro presencial em 14 etapas, cada uma com resultado esperado, critério e rollback |

## Gates em Debian 13 com systemd: 63/63 aprovados

Ambiente: distro WSL2 descartável importada do rootfs oficial `debian:trixie` (camada com digest conferido), Debian **13.8**, kernel 6.18 WSL2, systemd 257 como PID 1, MariaDB **11.8.9** do repositório Debian, OpenSSH 10.0 e shellcheck 0.10. O Papa1 usa Debian 13.7 e MariaDB 11.8.6: a única linha `REVISAR` de MariaDB no preflight foi a versão exata, como esperado. O script é `infrastructure/debian/validar-debian13.sh`. As evidências, sem segredos, estão em `docs/evidencias/debian13-rc2/` no código-fonte.

| Grupo | Gates |
| --- | --- |
| shellcheck (`-S warning`) de `instalar.sh`, `rollback.sh`, `validar.sh`, `provisionar-leitor.sh`, `gerar-certificados.sh` e `preflight-agent.sh` | 6/6 |
| Integridade, preflight (8 verificações estruturais MariaDB OK, Debian 13 AMD64) | 4/4 |
| Instalação: SHA-256 do manifesto, serviço não iniciado, usuário sem shell e sem home, recusa de hash divergente | 6/6 |
| Credencial: provisionamento pelo socket, 10 privilégios `SELECT` por coluna, nenhum outro, saída sem hash, DSN `0600`; `password`, `INSERT`, `UPDATE` e `DELETE` recusados pelo MariaDB | 10/10 |
| `validar.sh` antes e depois do início; `systemd-analyze verify`; exposição `systemd-analyze security` **1.2 OK** | 3/3 |
| Execução: usuário `postgrid-agent`, `CapEff` zero, único listener `127.0.0.1:8443`, health mTLS `writes:false`, inventário com ID acima de 2^53 | 6/6 |
| mTLS: sem certificado, outra CA e TLS 1.2 recusados; escrita HTTP 403; coleta HTTP 503; porta inacessível por endereço não loopback | 6/6 |
| Maildir inacessível no namespace do agente, inclusive para root; drop-ins de coleta e de escrita fazem o binário recusar iniciar | 4/4 |
| Reinicialização: restart e `Restart=on-failure` após `kill -9` | 3/3 |
| Rollback: remoção, porta fechada, segredos preservados, reinstalação, pacote anterior guardado, `--previous`, retorno | 7/7 |
| `sshd` real: encaminhamento local permitido, health pelo túnel, `permitopen` recusa 3306, conta sem shell, `-R` não abre porta | 5/5 |

## Cadeia real ponta a ponta pelo navegador: 9/9

O painel no Windows, iniciado por `workstation.mjs`, conecta por **OpenSSH real** ao `sshd` do Debian 13. O tráfego chega ao **binário Linux desta RC sob systemd**, que consulta o MariaDB pelo socket.

| Verificação | Resultado |
| --- | --- |
| Login do master | OK |
| Pin incompatível recusado pelo painel | OK |
| Origem loopback direta (`https://127.0.0.1:28443`) recusada | OK |
| Cadastro com a origem lógica do túnel, mTLS e pin | `Conexão validada. Agente em modo somente leitura.` |
| Descoberta dos domínios pelo agente Linux | OK |
| Vínculo do domínio à empresa | OK |
| Caixa com ID `9007199254740997` (acima de 2^53) exibida e exata | OK |
| Interface em somente leitura | OK |
| Auditoria registra a consulta | OK |

## Integração do painel (laboratório nativo Windows)

| Suíte | Resultado |
| --- | --- |
| `tests/integration/tunnel.spec.ts` em base limpa | 8/8: cadastro com mTLS e pin; 4 origens e pin incorreto recusados; empresas; descoberta e vínculos; inventário acima de 2^53 com paginação; aliases com vários destinos; escrita bloqueada; isolamento do gestor; agente indisponível com recuperação; auditoria; TOTP do master |
| `tests/integration/operator.spec.ts` | 1/1: o operador lê todo o inventário e não administra, não audita nem escreve |
| Suíte e2e existente via túneis | 9/9 |
| PostgreSQL 18.4 dedicado: migrations completas e `0003` | Aprovado em bases limpas |
| Atualização de base anterior (0000–0002, dados no limite antigo) | 16/16; limites `INT UNSIGNED` e `BIGINT UNSIGNED` aplicados pelo banco |
| Vitest, lint (0 erros), typecheck, Go (padrão e `readonly`) | Aprovados |

## Laboratório de protocolos (SMTP, IMAP, LMTP, Roundcube)

**Não concluído.** `pnpm lab:up` em Docker 26 dentro do Debian 13 (WSL2) falhou no `apt-get` do build da imagem de e-mail (saída 17), e a causa não foi investigada. Uma tentativa anterior foi interrompida por desligamento externo da VM WSL. SMTP, IMAP, LMTP e Roundcube **não** foram exercitados nesta RC. A RC não altera Postfix, Dovecot nem Roundcube no Papa1.

## Diferenças conhecidas em relação ao Papa1

- Debian 13.8 no ensaio, 13.7 no Papa1. MariaDB 11.8.9 no ensaio, 11.8.6 no Papa1. As verificações estruturais não dependem da versão.
- O ensaio do agente sob systemd foi feito em WSL2. Ele valida a unidade, o namespace, os limites de rede (`IPAddressDeny`, `SocketBindAllow`) e o filtro de syscalls nesse kernel. No Papa1, `validar.sh --running` repete as verificações locais.
- Os binários do PostgreSQL para Windows (EDB) não são assinados e não têm checksum publicado. Foram obtidos por HTTPS do domínio oficial, com o hash registrado.

## Pendências

1. Laboratório de protocolos (acima).
2. No Papa1: confirmar a continuidade do e-mail na etapa 14 do RUNBOOK, com o agente ativo e parado.
3. Preflight Dovecot contra o `doveconf -n` real do Papa1 (etapa 3).

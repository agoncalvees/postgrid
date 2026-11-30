# Arquitetura

```mermaid
flowchart LR
  Browser[Navegador] --> Web[Painel Next.js]
  Web --> PG[(PostgreSQL administrativo)]
  Web -->|TLS 1.3 mútuo| Agent[Agente Go]
  Agent --> Legacy[(MariaDB mailserver)]
  Agent --> Receipt[(MariaDB postgrid_agent)]
  Postfix --> Legacy
  Dovecot --> Legacy
  Postfix -->|LMTP| Dovecot
  Dovecot --> Maildir
  Agent -->|Metadados em Linux| Maildir
```

## Identidade e escopo

Cada processo do painel seleciona um provedor via `POSTGRID_PROVIDER_ID`. O master administra a instalação e o operador consulta o inventário. O painel resolve a associação do gestor com a empresa no PostgreSQL a cada requisição. Uma empresa pode reunir domínios de servidores distintos, e o mesmo ID legado pode identificar domínios diferentes porque a chave inclui o servidor. Chaves estrangeiras compostas limitam os vínculos ao provedor.

O painel autoriza o servidor e o domínio antes de solicitar o recurso ao agente. O navegador nunca escolhe o ID legado. O agente restringe a operação à sua lista local e confirma ID e nome no banco. O destino HTTPS deve constar na allowlist da instalação. A conexão fixa um endereço resolvido aprovado, exige autenticação mútua e valida a impressão digital. O cadastro público permanece fechado. O master inicial é provisionado pelo bootstrap. Convites de gestores expiram e são persistidos como digest.

## Escrita e fronteiras transacionais

`POSTGRID_MAIL_WRITES=1` permite escrita na interface e na API do painel para master e gestores com escopo. `MAIL_WRITE_ENABLED=1` e uma credencial separada habilitam escrita no agente. As migrations do painel só alteram PostgreSQL. A instalação autorizada do agente pode criar o schema operacional `postgrid_agent` no mesmo MariaDB de e-mail, sem alterar `mailserver`.

O painel grava o UUID e a tentativa em PostgreSQL antes de enviar. O agente usa uma transação MariaDB para atualizar o recurso e gravar o recibo. A auditoria registra resultados efetivos, recusas e estados indeterminados. Ausência de resposta não autoriza repetir a mutação. O painel verifica o recibo existente e mantém o estado indeterminado quando ainda não há prova. O registro de operação não contém senha ou hash.

Postfix, Dovecot, Maildir e Roundcube existentes operam sem depender do painel ou do agente do Postgrid. As configurações do laboratório só pertencem às imagens fictícias. [Contrato do agente](agente.md)

## Limites

- Aliases legados com vários destinos são listados linha a linha e só podem ter linhas removidas pelo Postgrid. Destinos novos são individuais, internos ao domínio de origem e devem terminar numa caixa ativa. Essa política elimina novos caminhos entre agentes. Escritas legadas externas ao Postgrid ficam fora da trava de concorrência.
- A validade de novas sessões após troca de estado, sessões já estabelecidas, aliases e filas SMTP depende da configuração do MTA e do Dovecot. O painel mostra o estado legado e não encerra sessões ou filas.
- Armazenamento usa cache do agente e metadados Linux. O limite atual é 500 caixas por domínio e 40 domínios por agrupamento no painel. Amostras incompletas são indicadas e os bytes alocados não correspondem a quotas.
- A homologação de protocolos, das arquiteturas e dos procedimentos de instalação está registrada em [STATUS.md](../STATUS.md). Use o [checklist presencial](HOMOLOGACAO.md) para a próxima etapa.

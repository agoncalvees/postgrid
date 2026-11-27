# Arquitetura

```mermaid
flowchart LR
  Browser[Navegador] -->|Sessão HTTP| Web[Painel Next.js]
  Web -->|Drizzle| PG[(PostgreSQL administrativo)]
  Web -->|HTTPS mTLS| Go[Agente Go]
  Go -->|SELECT com escopo| Maria[(MariaDB mailserver)]
  Postfix --> Maria
  Dovecot --> Maria
  Postfix -->|LMTP| Dovecot
  Dovecot --> Maildir
```

## Fronteiras e isolamento

O monólito separa componentes e rotas, sessão e política, serviços de inventário e persistência. Cada processo do painel seleciona um provedor via `POSTGRID_PROVIDER_ID`. O PostgreSQL contém provedores, servidores, empresas, vínculos de domínio e auditoria. Cada empresa aponta para uma organização do Better Auth. Chaves estrangeiras compostas impedem vincular servidores e empresas de provedores diferentes. Domínios legados são identificados por `(servidor, id legado)`.

O master e o operador têm visibilidade do inventário do provedor, e apenas o master acessa a auditoria. O gestor deriva seu escopo da associação atual de papel `member` na empresa. O escopo é aplicado nas consultas SQL, inclusive quando o usuário monta uma URL manualmente. A sessão não contém uma autorização a ser reutilizada como fonte de verdade. As rotas de organização e cadastro público permanecem fechadas. O bootstrap cria o master localmente.

O inventário de domínios exibe o catálogo de vínculos administrativos. Ao consultar contas, o agente valida o par cadastrado e confirma ID e nome no MariaDB no mesmo SELECT da paginação. Um vínculo divergente falha de forma segura. A integração carece de dependência do sistema de e-mail para funcionar no sentido inverso. Postfix e Dovecot continuam a operar com o esquema e configurações legadas durante qualquer queda do Postgrid.

Sessões ficam no PostgreSQL. Better Auth protege autenticação, TOTP e recuperação. A camada HTTP permite apenas as rotas de autenticação necessárias e exige a origem configurada para POST. A auditoria registra consultas de caixas postais, incluindo recusas por escopo e falhas do agente. Ações e resultados são tipados na origem e o registro não inclui busca, corpo de requisição ou credenciais.

## Limites e próximos passos

- A entrega consulta empresas, domínios, contas e servidores. O gerenciamento de servidores, empresas, gestores e vínculos ainda precisa de workflows administrativos e auditoria das alterações.
- Criação de contas, redefinição de senha e troca de estado ainda precisam de contratos de escrita, validação Dovecot e testes de concorrência. Exclusão definitiva de caixa permanece fora do produto.
- Aliases e armazenamento ainda aguardam implementação. A gestão de aliases deverá verificar ciclos no grafo, tratar concorrência entre alterações e vedar encaminhamentos externos para gestores. Medição de armazenamento deverá confinar a leitura a `/var/vmail/dominio/usuario/Maildir`, sem seguir links para fora da raiz. O legado não possui quotas por conta.
- A lista de empresas e domínios pagina no navegador após consultar o catálogo autorizado. Para catálogos maiores, mover filtro e paginação para o PostgreSQL. A paginação de caixas já ocorre no MariaDB.
- Prever rotação de certificados com janela de sobreposição, vínculo de servidores pelo painel, retenção de auditoria e recuperação administrativa de MFA.

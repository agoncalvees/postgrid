# Postgrid V3 · Migração dos recursos

A migração aplica a linguagem aprovada no Gate 2 a servidores, domínios, caixas postais, aliases, armazenamento e segurança da conta. Os dados continuam vindo das rotas reais do painel, com PostgreSQL administrativo isolado e agente mTLS em loopback. A escrita de e-mail permanece desabilitada no laboratório.

## Escopo entregue

| Área | Mudança |
| --- | --- |
| Servidores | Lista em tabela com contagem de domínios, vínculo por URL para o detalhe e cadastro/verificação em seções identificadas por âncora. Estado vazio com arte P0. |
| Domínios | Tabela com empresa, servidor conforme o papel e link para o detalhe. Descoberta e vínculos separados, com link para cadastro de servidor quando não há servidores. |
| Detalhe do domínio | URL estável, validação do vínculo no servidor e atalhos autorizados para caixas, aliases e empresa. |
| Caixas postais | Tabela com situação em badge e detalhe em URL própria. Filtros, paginação e escopo preservados. |
| Detalhe da caixa | Consulta ao agente por identificador, badge de situação e ações de redefinição, suspensão e reativação quando a escrita está habilitada. |
| Aliases | Controles Untitled UI, tabela densa e ações confirmadas com recibo. |
| Armazenamento | Resumo em cartões, cobertura em badge e tabelas separadas para leituras e coletas. Unidades em kB/MB/GB. |
| Segurança da conta | Formulário de segundo fator com controles e visibilidade de senha do Untitled UI. |
| Ativação de gestor | Mesmo layout de autenticação do login, com arte de identidade e segurança. |
| Componentes compartilhados | `Catalog`, `AdminForm`, estados de consulta e botões de erro passam a usar os controles aprovados, sem `lucide-react` no painel. |

## Decisões

- Servidores e domínios só expõem detalhes ao papel autorizado. O detalhe de domínio valida o vínculo no servidor antes de renderizar; o detalhe de caixa valida o escopo e o identificador da URL.
- O estado vazio usa marcação estática nas páginas do servidor. Subcomponentes de `EmptyState` são client components e não podem ser referenciados diretamente por um Server Component.
- O capturador de evidência usa três bancos: preenchido, vazio e agente indisponível. O agente fictício responde também a `/v1/mailbox`, necessário para o detalhe da caixa.
- O teste de inventário passou a localizar a tabela de caixas por `grid`, que é o papel renderizado pela tabela do Untitled UI. O teste de TOTP usa rótulo exato para "Senha", distinguindo o campo do botão de visibilidade.

## Evidência

O [verificador da migração](verify-migration.mjs) registra 36 capturas em 1440 × 900 e 390 × 844, com 36 execuções axe sem violações. Os cenários cobrem master e gestor, instalação preenchida, instalação vazia e agente indisponível.

| Cenário | Capturas |
| --- | --- |
| Domínios e detalhe | [1440 px](evidencias/migracao/dominios-1440.png) · [390 px](evidencias/migracao/dominios-390.png) · [detalhe](evidencias/migracao/detalhe-dominio-1440.png) |
| Caixas e detalhe | [1440 px](evidencias/migracao/caixas-1440.png) · [390 px](evidencias/migracao/caixas-390.png) · [detalhe](evidencias/migracao/detalhe-caixa-1440.png) |
| Aliases | [1440 px](evidencias/migracao/aliases-1440.png) · [390 px](evidencias/migracao/aliases-390.png) |
| Armazenamento | [1440 px](evidencias/migracao/armazenamento-1440.png) · [390 px](evidencias/migracao/armazenamento-390.png) |
| Servidores e detalhe | [1440 px](evidencias/migracao/servidores-1440.png) · [390 px](evidencias/migracao/servidores-390.png) · [detalhe](evidencias/migracao/detalhe-servidor-1440.png) |
| Segurança da conta | [1440 px](evidencias/migracao/configuracoes-1440.png) · [390 px](evidencias/migracao/configuracoes-390.png) |
| Gestor | [domínios](evidencias/migracao/dominios-gestor-390.png) · [caixas](evidencias/migracao/caixas-gestor-390.png) · [armazenamento](evidencias/migracao/armazenamento-gestor-390.png) |
| Vazio | [domínios](evidencias/migracao/dominios-vazio-1440.png) · [servidores](evidencias/migracao/servidores-vazio-1440.png) |
| Indisponível | [armazenamento](evidencias/migracao/armazenamento-falha-1440.png) |

Resultado completo em [verificacao.json](evidencias/migracao/verificacao.json).

## Validação

`pnpm lint` com sete avisos preexistentes do Untitled UI, `pnpm typecheck`, `pnpm build`, 36 testes Vitest e sete testes Playwright passaram após a migração. O laboratório Docker de SMTP, IMAP, LMTP e Roundcube continua pendente neste host sem Docker.

# Redesign Postgrid

Base RC `6c9b981`, branch `redesign/untitled-ui`, run Orca `run_72f901f9788b`.

| Etapa | Responsável | Depende de | Aceite |
| --- | --- | --- | --- |
| Auditoria e baseline | Codex QA e arquiteto | RC e banco local | Inventário e capturas autenticadas |
| Fundação | Codex arquiteto | Código oficial e revisão de dependências | Componentes MIT, Inter, tokens e tipos |
| Shell e pilotos | Claude Design Engineer | Contratos mínimos e RC | Shell acessível, Visão geral e Empresas, fluxos preservados |
| Integração e evidências | Codex arquiteto e QA | Fundação e pilotos | Capturas desktop/mobile e validação funcional |
| Gate visual | Responsável pelo produto | Comparativo das duas páginas | Aprovação explícita |
| Migração e QA | Codex Frontend Engineer e QA | Gate visual | Demais páginas, remoção do legado e regressão |

Claude `ctx_d13991a3ec46` possui shell, cabeçalho e páginas-piloto. Codex QA `ctx_85776d9703c2` captura o RC em worktree própria. O arquiteto possui dependências, tokens, componentes oficiais e integração. Se o Claude atingir o limite, continue a partir do checkpoint e do diff da worktree `pg-redesign-piloto`.

| Área | Fluxos preservados | Componentes oficiais previstos |
| --- | --- | --- |
| Shell | Navegação por papel, escopo da instalação, perfil e saída | Sidebar Navigation, Avatar, Breadcrumbs, Badge |
| Visão geral | Resumo autorizado, saúde, atalhos, atividade | Page Header, métricas, Table, Empty State |
| Empresas | Edição, convite, criação de gestores, vínculos e revogação | Table, Input, Pagination, Dropdown, Modal, Select |
| Domínios e servidores | Vínculos, cadastro e conectividade | Table, Select, Badge, Modal |
| Caixas e aliases | Busca, filtros, confirmação e recibo | Table, Pagination, Input, Select, Modal, Alert |
| Armazenamento e auditoria | Cobertura, dados parciais e eventos | Table, Badge, Empty State |
| Login, ativação e configurações | Login, TOTP, recuperação, convite e segurança | Input, Button, Verification Code Input, Alert |

React 19, Next.js 16 e Tailwind 4 permanecem. Botões, inputs e tabelas antigos vivem em `components/ui`. Lucide e CSS legado continuam necessários às rotas ainda em migração. Fonte oficial [Untitled UI React](https://github.com/untitleduico/react/tree/bff7606f3ce705f0ba5984f383f11f865024e1f7), com licença MIT em `apps/web/src/styles/untitled/LICENSE`. A referência de membros orienta a tabela. A visão geral segue o ritmo de métricas e divisórias da referência de dashboard, com conteúdo real. A referência de configurações orienta superfícies e seleção.

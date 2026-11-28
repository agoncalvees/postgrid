# Postgrid V3 · Gate 1

**Navegação aprovada** · Índice. **Arte aprovada** · Swiss Technical, Corte modular. [Pacote P0](arte-p0.md)

[Abrir laboratório](http://127.0.0.1:3422/prototypes/postgrid-v3) · [Comparar pranchas](http://127.0.0.1:3422/prototypes/postgrid-v3?pagina=arte) · [Inventário de arte e prompts](arte-swiss-technical.md)

O seletor inferior alterna as propostas com clique, teclas **1–3** ou setas. O controle **Estado**, abaixo da página, permite alternar demonstração, configuração inicial, coleta indisponível e dados extremos. Na configuração inicial, escolha a ilustração separadamente da navegação. O seletor de contexto alterna a instalação global e a empresa fictícia.

| Proposta | Organização do trabalho | Custo | Visão global | Área da empresa |
| --- | --- | --- | --- | --- |
| **Índice** | Sidebar recolhível com destinos agrupados. A instalação abre com totais e passa ao diretório e à atividade. A empresa começa pelos próprios domínios e contas. | A sidebar ocupa mais largura aberta e todos os grupos competem pelo mesmo eixo vertical. | [1440 px](evidencias/indice-global-1440.png) | [1440 px](evidencias/indice-cliente-1440.png) |
| **Editorial** | Contexto no cabeçalho, destinos em uma faixa horizontal, lista de empresas como eixo da tela. A empresa abre com tarefas de domínios, caixas e segurança. | Mais espaço de leitura no canvas. Uma navegação extensa exigiria agrupamento adicional. | [1440 px](evidencias/editorial-global-1440.png) | [1440 px](evidencias/editorial-cliente-1440.png) |
| **Estações** | Trilho de áreas e destinos contextuais. A abertura é um mapa de trabalho acionável nos dois contextos. | A iconografia do trilho exige familiaridade ou rótulos revelados no foco e no hover. Algumas tarefas passam primeiro pela área. | [1440 px](evidencias/estacoes-global-1440.png) | [1440 px](evidencias/estacoes-cliente-1440.png) |

Cada proposta inclui uma [página de empresa](evidencias/indice-empresa-1440.png), [auditoria com expansão inline](evidencias/indice-auditoria-1440.png) e [configuração inicial ilustrada](evidencias/editorial-onboarding-1440.png). As capturas de [auditoria densa em celular](evidencias/estacoes-auditoria-densa-390.png), [coleta indisponível](evidencias/indice-falha-1440.png) e [e-mail longo](evidencias/caixas-dados-extremos-390.png) registram casos do Break UI. A [evidência da V2](evidencias/baseline-v2) contém novas capturas de Visão geral, Empresas e Auditoria em 1440 e 390 px no laboratório legado.

## Referências e escolhas

| Fonte | Aplicação |
| --- | --- |
| [1Password Business](https://1password.com/demos) | A captura 1 orienta o contraste entre título, números e ações. As ilustrações privilegiam explicações de segurança e primeiro uso. |
| [WorkOS Admin Portal](https://workos.com/docs/admin-portal), [Dashboard](https://workos.com/docs/dashboard) e [Clerk Organizations](https://clerk.com/docs/guides/organizations/overview) | As capturas 2 e 5 ajudam a distinguir diretório e detalhe. O contexto ativo fica visível e a troca é explícita. Uma escolha de interface só poderá apontar para escopos autorizados pelo servidor. |
| [Ramp Products](https://ramp.com/products) e [Ramp Reporting](https://ramp.com/reporting) | A captura 3 orienta escala tipográfica e hierarquia entre sumário e registros. A densidade vem dos dados. |
| [Vercel Navigation](https://vercel.com/changelog/dashboard-navigation-redesign-rollout) e [Atlassian Layout](https://atlassian.design/components/navigation-system/layout/usage) | A captura 4 mostra o custo de muitos destinos num eixo horizontal. A documentação do Vercel orienta Índice. Atlassian orienta a divisão entre áreas e destinos em Estações. |
| [Shopify Page](https://shopify.dev/docs/api/app-home/v1.1/web-components/layout-and-structure/page) | Um recurso tem endereço, título, caminho e navegação local. A página de empresa demonstra essa hierarquia. |
| [Carbon Data Table](https://www.carbondesignsystem.com/building-blocks/core/components/data-table/guidelines) e [PatternFly Data List](https://www.patternfly.org/components/data-list/design-guidelines/) | A expansão mantém a ação na linha, conserva o foco e permite níveis separados de informação. |
| [Zoho Mail Admin](https://www.zoho.com/mail/help/adminconsole/overview.html) | Domínios, caixas, armazenamento e acessos orientam a área da empresa. |
| [Untitled UI React](https://www.untitledui.com/react), [componentes](https://www.untitledui.com/react/components) e [repositório](https://github.com/untitleduico/react) | Botões e ícones existentes, React Aria nos controles, composição própria com Tailwind e os tokens do Postgrid. |

A captura 6 orientou paleta e precisão geométrica. Mantive a Inter, a marca e o azul institucional para que a comparação mostrasse o efeito da composição, da escala e da navegação. O laboratório usa o mesmo conjunto de dados fictícios para comparar as alternativas e tem uma rota isolada, indisponível por padrão em builds de produção.

## Matriz de interação

| Padrão | Aplicação |
| --- | --- |
| Expansão inline | Auditoria e atividade. Evento, responsável, recurso, resultado, horário e detalhes técnicos globais quando permitidos. |
| Página de recurso | Empresa nesta rodada. Servidor, domínio e caixa postal entram após aprovação com as seções que os dados e as permissões sustentarem. |
| Master-detail | Candidato para inspeção repetida, como comparação operacional entre servidores. O painel de detalhe teria espaço persistente e URL própria. |
| Edição inline | Campo simples e editável, com autorização, validação e resultado no lugar. |
| Fluxo de página | Configuração inicial e conexão de agente. O protótipo apresenta requisitos e usa uma ilustração por contexto. |
| Modal | Operações sensíveis, confirmação ou formulário curto que exige foco. |
| Drawer | Uso excepcional quando o conteúdo precisa de proximidade com o contexto e a sobreposição resolve a tarefa. |

A atividade da empresa é um cenário fictício. A política atual reserva a auditoria ao papel `master`. Uma futura página de atividade para gestores depende de uma fonte que o papel já possa consultar. O modo somente leitura aparece junto às caixas postais e ao resumo da empresa. Dados de falha são exibidos como indisponíveis. Coleta parcial é indicada por texto no cenário extremo. Busca global e command palette ficaram fora deste protótipo porque a avaliação trata de navegação e escopo. Domínios, aliases e gestores devem manter as operações disponíveis ao integrar a direção aprovada.

## Coordenação

O Orca 1.4.272 registrou o run `run_afa5a1938652` e o Gate 1 `gate_2a8bb5c6394a`. O binário Antigravity 1.5.19 listou Gemini 4 Hydrogen High e Claude Sonnet 4.6 (Thinking). Os dois workers rodaram simultaneamente com o coordenador, na mesma worktree e com arquivos distintos. O coordenador revisou os resultados, integrou as composições com um conjunto de dados compartilhado e verificou o recorte da atividade por empresa no laboratório.

| Tarefa Orca | Responsável | Entrega |
| --- | --- | --- |
| `task_37837cafb6a0` | Antigravity · Gemini 4 Hydrogen High | [Navegação e composição editorial](../v3-exploracao-navegacao.md) |
| `task_8fae69af4bce` | Antigravity · Claude Sonnet 4.6 | [Auditoria e páginas de recursos](../v3-exploracao-recursos.md) |
| `task_58aa2726f71e` | Codex ImageGen | [Primeira rodada de pranchas](arte.md) |
| `task_b2bd5a970150` | Codex ImageGen | [Estudos Swiss Technical](arte-swiss-technical.md) |
| `task_6ac9fd19a2aa` | Codex coordenador | Integração e [evidência Playwright e axe](evidencias/verificacao.json) |
| `task_d6c0133fb216` | Fundação e pilotos | Gate 1 aprovado |

As skills locais verificadas incluem `prototype`, `emil-design-eng`, `break-ui`, `learn-taste`, `unslop-ui`, `remove-animations` e `review-animations`. O protótipo usa troca imediata de tela. O indicador do seletor de comparação respeita a preferência por movimento reduzido. As preferências entram no DESIGN.md com `learn-taste` depois da escolha. [AI for UI](https://aiforui.dev/skills) · [Emil Kowalski Skills](https://github.com/emilkowalski/skills) · [Orca Orchestration](https://orca.dev/docs/cli/orchestration) · [Orca Worktrees](https://orca.dev/docs/model/worktrees)

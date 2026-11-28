# Design do Postgrid

Untitled UI React é a referência visual do painel. Usamos os componentes MIT da biblioteca, React Aria, tokens semânticos do Tailwind e Inter. Os módulos oficiais mantêm os caminhos originais e a licença em `apps/web/src/styles/untitled/`. Composições do Postgrid ficam fora desses módulos.

## Identidade e hierarquia

O painel é uma ferramenta diária para gestores e operadores. A interface usa português brasileiro, com catálogos TypeScript e formatação por locale.

Os tokens do Untitled UI recebem o azul institucional `#1849A9`, a ação principal `#2563EB` e a superfície de marca `#EFF6FF`. Usamos texto `#101828`, fundo `#F8FAFC` e cartões brancos. Os acentos de sucesso, atenção e erro usam `#079455`, `#DC6803` e `#D92D20`. Texto em superfícies semânticas usa tons mais escuros para manter o contraste.

No piloto V2, a sidebar de 252 px concentra a identidade e o contexto da instalação em uma faixa azul. A navegação usa ícones de traço e fundo suave no item ativo. O perfil fica no rodapé. Em telas estreitas, o menu abre em diálogo com botão de fechar e retorno de foco. Breadcrumbs, título e ação da página mantêm a mesma ordem.

## Piloto V2

- A Visão geral orienta a instalação até o primeiro vínculo de domínio. Depois, mostra inventário, agentes, uso e atividade conforme o papel. O painel identifica agentes que responderam à última verificação. A condição de escrita aparece em um aviso separado. As caixas e os bytes em disco vêm das amostras do agente para até quatro domínios autorizados. O cartão informa amostras parciais ou indisponíveis.
- Empresas oferece uma ação de criação por aba. Cada aba tem busca e paginação. No celular, o identificador fica abaixo do nome, com cópia na linha. O modal deriva o identificador do nome e permite personalizá-lo. Validação e unicidade são confirmadas no servidor.
- Auditoria apresenta até 100 eventos em português, com responsável e recurso resolvidos dentro da instalação quando a associação existe. Datas usam o fuso do navegador, visível na linha. A gaveta conserva os valores originais, inclusive a data em UTC. Em telas estreitas, a lista agrupa os campos por evento.
- Ilustrações originais ficam em `apps/web/public/illustrations`. A grade e as conexões da abertura explicam como servidor, empresa e domínio se relacionam. O vazio de Empresas usa a mesma geometria e paleta.
- Animações de entrada e saída acompanham a abertura dos diálogos e da navegação. Skeletons indicam as consultas em andamento. O movimento respeita `prefers-reduced-motion`, com foco visível e operações acessíveis por teclado.

## Estados e feedback

Toda consulta ao agente mostra carregamento (`Loading`, texto com `role="status"`), erro (`Failure`, `role="alert"` com mensagem operacional e "Tentar novamente") e vazio (`Empty`), distinguindo "nenhum registro" de "nenhum resultado para a busca". As mensagens vêm de `i18n/feedback.ts` e diferenciam sessão expirada, permissão negada ou escrita desabilitada, domínio fora do escopo, limite de consultas, conflito idempotente e agente indisponível.

Alterações de e-mail confirmam o efeito antes de enviar e exibem o recibo com a ação e o endereço afetado. Resultado não confirmado ou conflito de identificador oferece "Consultar recibo" em vez de repetir a operação. Sucesso usa verde, aviso âmbar, erro vermelho e informação azul, sempre com ícone e texto.

O contexto da instalação mostra o escopo da conta e o modo de escrita. Sem escrita, caixas e aliases exibem o aviso "Somente leitura" no topo e ocultam os botões de alteração. Cada tabela de domínio mostra a linha de escopo com domínio, servidor e empresa.

## Navegação V3

A V3 adota a proposta **Índice**. O App Shell usa uma sidebar clara e recolhível, com seletor de contexto junto à marca, destinos agrupados por tarefa e perfil no rodapé. A navegação mostra os destinos da instalação ou da empresa conforme o contexto ativo. [Protótipo aprovado](http://127.0.0.1:3422/prototypes/postgrid-v3?v=1)
<!-- Gate 1: "indice" -->

## Direção de ilustração V3

A V3 explora Swiss Technical com o rigor gráfico das referências IBM e identidade própria do Postgrid. A aprovação escolheu um dos dois estudos dessa linguagem. [Exploração Swiss Technical](docs/postgrid-v3/arte-swiss-technical.md)
<!-- Gate 1: "meu gosto é um swiss technical ibm mais com nossa propria identidade" -->

**Corte modular aprovado.** A ilustração usa corte frontal ortogonal, grade de três células, traço fino e peças montadas em compartimentos. O canal com dobra de 45° sugere a distribuição de e-mail. Aplique a ilustração em login, configuração inicial e estados que precisem de orientação. Em páginas preenchidas, mantenha o espaço para dados e ações. [Inventário P0](docs/postgrid-v3/arte-p0.md)
<!-- Gate 1: "modular" -->

## Recursos V3

Servidores, domínios, caixas postais, aliases e armazenamento usam a mesma tabela densa, cartões de resumo e badges de estado das páginas-piloto. Listas vazias mostram a arte Corte modular quando há uma ação de orientação; quando não há, o texto basta. Detalhes de domínio e caixa têm URL estável e validam o vínculo no servidor. O backup dos estados de leitura e escrita continua textual e semântico. [Migração e evidências](docs/postgrid-v3/migracao.md)

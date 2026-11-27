# Design do Postgrid

Untitled UI React é a referência visual do painel. Usamos os componentes MIT da biblioteca, React Aria, tokens semânticos do Tailwind e Inter. Os módulos oficiais mantêm os caminhos originais e a licença em `apps/web/src/styles/untitled/`. Composições do Postgrid ficam fora desses módulos.

A sidebar branca agrupa visão geral, inventário e segurança, com instalação no topo e perfil no rodapé. Cabeçalhos posicionam a ação primária junto ao título. Listagens usam divisórias discretas, busca e paginação. Formulários de Empresas abrem em diálogo. Em telas estreitas, a navegação se recolhe e as tabelas mantêm rolagem na própria região.

A cor de marca é `#175CD3`. Texto `#181D27`, texto de apoio `#717680`, borda `#E9EAEB`, superfície `#FAFAFA` e fundo `#FFFFFF` entram pelos tokens semânticos. Métricas usam os dados autorizados da instalação e informam disponibilidade. Use movimento discreto com suporte a movimento reduzido. Mantenha foco visível e controles operáveis por teclado.

O painel é uma ferramenta diária para gestores e operadores. O foco de cada tela é o inventário correspondente, com busca, contexto de escopo e paginação junto às tabelas.


A interface usa português brasileiro com catálogos TypeScript e formatação por locale. Estado ativo de navegação, foco visível, cabeçalhos semânticos, status por texto e rolagem horizontal preservam o uso por teclado e em telas estreitas. A navegação é reorganizada em telas pequenas.

## Estados e feedback

Toda consulta ao agente mostra carregamento (`Loading`, texto com `role="status"`), erro (`Failure`, `role="alert"` com mensagem operacional e "Tentar novamente") e vazio (`Empty`), distinguindo "nenhum registro" de "nenhum resultado para a busca". As mensagens vêm de `i18n/feedback.ts` e diferenciam sessão expirada, permissão negada ou escrita desabilitada, domínio fora do escopo, limite de consultas, conflito idempotente e agente indisponível.

Alterações de e-mail confirmam o efeito antes de enviar e exibem o recibo com a ação e o endereço afetado. Resultado não confirmado ou conflito de identificador oferece "Consultar recibo" em vez de repetir a operação. Sucesso usa verde, aviso âmbar, erro vermelho e informação azul, sempre com ícone e texto.

A barra superior mostra o escopo da conta e o modo de escrita. Sem escrita, caixas e aliases exibem o aviso "Somente leitura" no topo, e os botões de alteração não aparecem. Cada tabela de domínio mostra a linha de escopo (domínio, servidor, empresa).

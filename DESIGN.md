# Design do Postgrid

O painel é uma ferramenta diária para gestores e operadores. O foco de cada tela é o inventário correspondente, com busca, contexto de escopo e paginação junto às tabelas.

A navegação lateral reúne visão geral, inventário e segurança. A área de trabalho usa superfície clara, linhas finas e destaque azul. A barra lateral escura identifica a instalação e mantém a conta acessível. Barlow dá identidade aos títulos, e Source Sans 3 facilita a leitura de tabelas compactas.

A interface usa português brasileiro com catálogos TypeScript e formatação por locale. Estado ativo de navegação, foco visível, cabeçalhos semânticos, status por texto e rolagem horizontal preservam o uso por teclado e em telas estreitas. A navegação é reorganizada em telas pequenas.

## Estados e feedback

Toda consulta ao agente mostra carregamento (`Loading`, texto com `role="status"`), erro (`Failure`, `role="alert"` com mensagem operacional e "Tentar novamente") e vazio (`Empty`), distinguindo "nenhum registro" de "nenhum resultado para a busca". As mensagens vêm de `i18n/feedback.ts` e diferenciam sessão expirada, permissão negada ou escrita desabilitada, domínio fora do escopo, limite de consultas, conflito idempotente e agente indisponível.

Alterações de e-mail confirmam o efeito antes de enviar e exibem o recibo com a ação e o endereço afetado. Resultado não confirmado ou conflito de identificador oferece "Consultar recibo" em vez de repetir a operação. Sucesso usa verde, aviso âmbar, erro vermelho e informação azul, sempre com ícone e texto.

A barra superior mostra o escopo da conta e o modo de escrita. Sem escrita, caixas e aliases exibem o aviso "Somente leitura" no topo, e os botões de alteração não aparecem. Cada tabela de domínio mostra a linha de escopo (domínio, servidor, empresa).

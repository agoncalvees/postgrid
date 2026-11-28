# Postgrid V3 · Gate 2

A worktree Orca `pg-v3-pilotos` contém os pilotos nas rotas reais do Next.js. A worktree `pg-redesign-evidencia` mantém a V2 e o laboratório de comparação do Gate 1. O [login local](http://127.0.0.1:3425/entrar) abre o ambiente de testes dos pilotos.

## Revisão visual

| Piloto | Desktop | Celular |
| --- | --- | --- |
| Visão geral da instalação | [1440 px](evidencias/pilotos/visao-global-1440.png) | [390 px](evidencias/pilotos/visao-global-390.png) |
| Visão geral da empresa | [1440 px](evidencias/pilotos/visao-empresa-1440.png) | [390 px](evidencias/pilotos/visao-empresa-390.png) |
| Empresas | [1440 px](evidencias/pilotos/empresas-1440.png) | [390 px](evidencias/pilotos/empresas-390.png) |
| Detalhe de empresa | [1440 px](evidencias/pilotos/detalhe-empresa-1440.png) | [390 px](evidencias/pilotos/detalhe-empresa-390.png) |
| Auditoria expandida por teclado | [1440 px](evidencias/pilotos/auditoria-inline-1440.png) | [390 px](evidencias/pilotos/auditoria-inline-390.png) |
| Configuração inicial | [1440 px](evidencias/pilotos/onboarding-inicial-1440.png) | [390 px](evidencias/pilotos/onboarding-inicial-390.png) |
| Login | [1440 px](evidencias/pilotos/login-1440.png) | [390 px](evidencias/pilotos/login-390.png) |
| Diretório vazio | [1440 px](evidencias/pilotos/empresas-vazio-1440.png) | [390 px](evidencias/pilotos/empresas-vazio-390.png) |
| Coleta indisponível | [1440 px](evidencias/pilotos/visao-coleta-indisponivel-1440.png) | [390 px](evidencias/pilotos/visao-coleta-indisponivel-390.png) |

As capturas usam três bancos administrativos de laboratório e um agente mTLS em loopback. Os dados exibidos são fictícios e a escrita de e-mail ficou desativada. Os [quatro assets P0](arte-p0.md) usam Corte modular, linguagem Swiss Technical aprovada. Veja também [navegação móvel aberta](evidencias/pilotos/navegacao-mobile-390.png) e [resultados de acessibilidade](evidencias/pilotos/verificacao.json).

## Decisões dos pilotos

- **Índice.** Sidebar clara e recolhível, navegação expansível no celular e identificação da instalação ou empresa. A página de empresa abre um recurso dentro do escopo já autorizado para a sessão.
- **Visão global.** Inventário de empresas, estado das verificações de agente e auditoria para o papel master. A amostra de contas e armazenamento identifica cobertura parcial ou indisponível.
- **Visão da empresa.** Domínios e tarefas da empresa vinculada. A experiência omite a infraestrutura interna e conserva o limite de acesso do gestor. A política atual reserva a consulta de auditoria ao master.
- **Empresas.** A lista preserva operações de cadastro, gestão e convites. O detalhe tem URL estável e valida o vínculo no servidor. Gestores visualizam apenas os campos e domínios do seu escopo.
- **Auditoria.** Uma tabela abre o evento na própria linha, com foco retido. Os identificadores originais aparecem na segunda expansão.
- **Autenticação.** O novo login usa os controles Untitled UI e o asset de identidade e segurança. Better Auth continua a executar a autenticação, o segundo fator e os códigos de recuperação.

O Gate 2 `gate_7af2ee4592f5` foi aprovado. A migração das demais páginas de recursos foi iniciada. No laboratório, o seletor de contexto mostra o escopo da sessão e oferece os atalhos autorizados, sem trocar o papel da conta.

A migração dos recursos foi concluída e verificada. Servidores, domínios, caixas, aliases, armazenamento e segurança usam os controles aprovados. O [dossiê da migração](migracao.md) reúne as decisões e 36 capturas com verificações de acessibilidade.

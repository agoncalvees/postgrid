export const locale = 'pt-BR'
export const messages = {
  brand: 'Postgrid',
  shell: {
    installation: 'Instalação', navigation: 'Navegação principal', inventory: 'Inventário',
    access: 'Segurança', signOut: 'Sair', roles: { master: 'Admin master', operator: 'Operador', manager: 'Gestor' },
  },
  pages: {
    overview: { title: 'Visão geral', description: 'Acompanhe o inventário de e-mail da sua instalação.' },
    companies: { title: 'Empresas', description: 'Organizações com acesso aos domínios de e-mail.' },
    domains: { title: 'Domínios', description: 'Domínios vinculados a empresas e servidores.' },
    mailboxes: { title: 'Caixas postais', description: 'Consulte as contas e a situação de acesso por domínio.' },
    servers: { title: 'Servidores', description: 'Servidores de e-mail registrados nesta instalação.' },
    audit: { title: 'Auditoria', description: 'Acompanhe alterações administrativas e operações de e-mail registradas na instalação.' },
    settings: { title: 'Configurações', description: 'Gerencie a autenticação da sua conta no painel.' },
  },
  labels: {
    name: 'Nome', identifier: 'Identificador', company: 'Empresa', domain: 'Domínio', server: 'Servidor',
    email: 'Endereço de e-mail', status: 'Situação', active: 'Ativa', suspended: 'Suspensa',
    date: 'Data e hora', actor: 'Identificador do usuário', action: 'Ação', target: 'Recurso', result: 'Resultado',
    search: 'Buscar', filter: 'Buscar nesta lista', empty: 'Nenhum registro encontrado.',
    loading: 'Consultando caixas postais…', previous: 'Anterior', next: 'Próxima', rows: 'Resultados',
    mailboxSearch: 'Buscar por endereço', noDomains: 'Nenhum domínio disponível para a sua conta.',
    read: 'Consulta de caixas postais', success: 'Concluída', denied: 'Negada', unavailable: 'Indisponível',
  },
  auth: {
    title: 'Entrar no Postgrid', description: 'Use a conta fornecida pelo administrador da instalação.',
    email: 'E-mail da conta', password: 'Senha', signIn: 'Entrar', verify: 'Verificar código',
    code: 'Código de 6 dígitos', codeTitle: 'Verificação em duas etapas', back: 'Voltar ao login',
    codeDescription: 'Abra seu aplicativo autenticador e informe o código do Postgrid.',
    invalidEmail: 'Informe um e-mail válido.', invalidPassword: 'Informe sua senha.', invalidCode: 'Use seis dígitos.',
    error: 'Não foi possível autenticar. Confira os dados ou tente novamente em instantes.',
    backup: 'Código de recuperação', useBackup: 'Usar código de recuperação', useTotp: 'Usar aplicativo autenticador',
  },
  settings: {
    title: 'Autenticação em duas etapas', enabled: 'Ativada', disabled: 'Desativada',
    enable: 'Iniciar configuração', disable: 'Desativar', verify: 'Confirmar e ativar',
    secret: 'Chave do autenticador', instruction: 'Cadastre esta chave no autenticador com o tipo baseado em tempo e confirme o código.',
    backup: 'Códigos de recuperação', recovery: 'Guarde estes códigos em um local seguro. Cada código só pode ser usado uma vez.',
    finish: 'Concluir', failed: 'Não foi possível concluir a operação. Revise os dados e tente novamente.',
  },
  api: {
    session: 'Sua sessão expirou. Entre novamente.', rate: 'Muitas consultas. Tente novamente em instantes.',
    invalid: 'Parâmetros de consulta inválidos.', missing: 'Domínio indisponível para esta conta.',
    unavailable: 'O inventário está indisponível no momento. Tente novamente.',
  },
  failure: { title: 'Página indisponível', description: 'Tente carregar a página novamente.', retry: 'Tentar novamente',
    missing: 'Página indisponível para esta conta.', home: 'Voltar à visão geral' },
}

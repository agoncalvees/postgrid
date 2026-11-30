export const adminMessages = {
  errors: {
    invalid: 'Confira os campos informados.',
    denied: 'A operação exige permissão de master.',
    unauthorized: 'Entre no painel novamente para continuar.',
    missing: 'O registro não está disponível no escopo atual. Atualize a página e verifique os vínculos.',
    conflict: 'O registro já existe ou foi alterado. Atualize a página e confira os dados.',
    agentUnavailable: 'O painel não conseguiu validar o agente. Confira o destino autorizado, o certificado e a disponibilidade do serviço.',
    failed: 'Não foi possível concluir a operação. Consulte a auditoria da instalação.',
    expired: 'Este convite é inválido, já foi utilizado, expirou ou foi revogado. Solicite outro convite ao administrador.',
  },
  busy: 'Aguarde…',
  done: 'Operação concluída.',
  name: 'Nome',
  email: 'E-mail',
  company: 'Empresa',
  noCompany: 'Sem empresa inicial',
  chooseCompany: 'Selecione uma empresa',
  edit: 'Editar',
  save: 'Salvar alterações',
  companies: {
    title: 'Gerenciar empresas', add: 'Cadastrar empresa', slug: 'Identificador',
    slugHint: 'Use letras minúsculas, números e hífens.', edit: 'Editar empresas cadastradas',
  },
  managers: {
    title: 'Gestores', add: 'Criar gestor', invite: 'Gerar convite', initialPassword: 'Senha inicial',
    inviteHint: 'Compartilhe o link em um canal privado. Ele expira em 24 horas e permite uma única ativação.',
    linkLabel: 'Link de ativação', copy: 'Copiar link', copied: 'Link copiado.',
    copyFallback: 'Selecione o link para copiar manualmente.', pending: 'Convites pendentes',
    noPending: 'Nenhum convite pendente.', revoke: 'Revogar convite', confirmRevoke: 'Revogar este convite de ativação?',
    roster: 'Gestores cadastrados', empty: 'Nenhum gestor cadastrado.', active: 'Ativo', inactive: 'Desativado',
    noLinks: 'Sem empresas vinculadas.', link: 'Vincular empresa', unlink: 'Revogar vínculo',
    disable: 'Desativar gestor', enable: 'Reativar gestor',
    confirmDisable: 'Desativar este gestor e revogar todos os vínculos dele nesta instalação?',
    confirmUnlink: 'Revogar o acesso deste gestor à empresa?',
  },
  servers: {
    title: 'Cadastrar servidor', origin: 'Origem HTTPS do agente', pin: 'Impressão digital SHA-256 do certificado',
    originHint: 'Use a origem HTTPS autorizada na configuração da instalação.', add: 'Testar e cadastrar servidor',
    checks: 'Conectividade dos agentes', check: 'Testar conectividade', empty: 'Nenhum servidor cadastrado.',
    ready: 'Conexão validada. Escrita de e-mail habilitada no agente.',
    readOnly: 'Conexão validada. Agente em modo somente leitura.',
  },
  domains: {
    title: 'Descobrir domínios', server: 'Servidor', chooseServer: 'Selecione um servidor', discovery: 'Consultar agente',
    empty: 'O agente não encontrou domínios no escopo local.', noServers: 'Cadastre um servidor para descobrir domínios.',
    unlinked: 'Sem vínculo', current: 'Vínculos de domínio', none: 'Nenhum domínio vinculado.',
    link: 'Vincular domínio', transfer: 'Transferir vínculo', unlink: 'Revogar vínculo',
    confirmTransfer: 'Transferir o domínio e revogar o acesso da empresa atual?',
    confirmUnlink: 'Revogar o acesso ao domínio pelo painel?', noCompanies: 'Cadastre uma empresa para vincular domínios.',
  },
  activation: {
    title: 'Ativar acesso de gestor', description: 'Defina a senha da sua conta para aceitar o convite.',
    password: 'Senha', confirmation: 'Confirme a senha', passwordHint: 'Use de 14 a 128 caracteres.',
    mismatch: 'As senhas devem ser iguais.', submit: 'Ativar acesso', accepted: 'Acesso ativado. Entre no painel com seu e-mail e senha.',
    signIn: 'Ir para o login',
  },
}

// The admin API answers with the public apiError codes (snake_case). Map them to the
// admin messages so diagnostics such as an unreachable agent reach the operator.
const apiCodes: Record<string, keyof typeof adminMessages.errors> = {
  forbidden: 'denied', invalid_request: 'invalid', session_expired: 'unauthorized', scope_missing: 'missing',
  conflict: 'conflict', agent_unavailable: 'agentUnavailable', internal_error: 'failed', expired: 'expired',
}

export function adminErrorMessage(code: unknown) {
  const e = adminMessages.errors
  if (typeof code !== 'string') return e.failed
  if (Object.hasOwn(apiCodes, code)) return e[apiCodes[code]]
  return Object.hasOwn(e, code) ? e[code as keyof typeof e] : e.failed
}

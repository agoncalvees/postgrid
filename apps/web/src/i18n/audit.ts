const actions = {
  'admin.company.create': ['Empresa cadastrada', 'Cadastro de empresa', 'Empresa'],
  'admin.company.update': ['Empresa atualizada', 'Atualização de empresa', 'Empresa'],
  'admin.manager.create': ['Gestor cadastrado', 'Cadastro de gestor', 'Gestor'],
  'admin.manager.invite': ['Convite gerado', 'Geração de convite', 'Convite'],
  'admin.manager.invite.revoke': ['Convite revogado', 'Revogação de convite', 'Convite'],
  'admin.manager.invite.accept': ['Convite aceito', 'Aceite de convite', 'Convite'],
  'admin.manager.link': ['Gestor vinculado', 'Vínculo de gestor', 'Gestor e empresa'],
  'admin.manager.unlink': ['Vínculo de gestor removido', 'Remoção de vínculo de gestor', 'Gestor e empresa'],
  'admin.manager.disable': ['Gestor desativado', 'Desativação de gestor', 'Gestor'],
  'admin.manager.enable': ['Gestor reativado', 'Reativação de gestor', 'Gestor'],
  'admin.server.create': ['Servidor cadastrado', 'Cadastro de servidor', 'Servidor'],
  'admin.server.health': ['Conexão do agente verificada', 'Verificação de conexão do agente', 'Servidor'],
  'admin.server.discover': ['Domínios consultados no servidor', 'Consulta de domínios no servidor', 'Servidor'],
  'admin.domain.link': ['Domínio vinculado', 'Vínculo de domínio', 'Domínio'],
  'admin.domain.unlink': ['Vínculo de domínio removido', 'Remoção de vínculo de domínio', 'Domínio'],
  'mailboxes.read': ['Consulta de caixas postais', 'Consulta de caixas postais', 'Domínio'],
  'mailbox.create': ['Caixa postal criada', 'Criação de caixa postal', 'Caixa postal'],
  'mailbox.password': ['Senha da caixa postal alterada', 'Alteração de senha da caixa postal', 'Caixa postal'],
  'mailbox.suspend': ['Caixa postal suspensa', 'Suspensão de caixa postal', 'Caixa postal'],
  'mailbox.reactivate': ['Caixa postal reativada', 'Reativação de caixa postal', 'Caixa postal'],
  'alias.create': ['Alias criado', 'Criação de alias', 'Alias'],
  'alias.update': ['Alias atualizado', 'Atualização de alias', 'Alias'],
  'alias.remove': ['Alias removido', 'Remoção de alias', 'Alias'],
} as const satisfies Record<string, readonly [string, string, string]>

const outcomes = {
  success: { label: 'Concluída', color: 'success' },
  applied: { label: 'Aplicada', color: 'success' },
  denied: { label: 'Negada', color: 'error' },
  rejected: { label: 'Recusada', color: 'error' },
  failed: { label: 'Falhou', color: 'error' },
  unavailable: { label: 'Indisponível', color: 'error' },
  indeterminate: { label: 'Sem confirmação', color: 'warning' },
  started: { label: 'Iniciada', color: 'gray' },
} as const

function actionEntry(code: string) {
  return Object.hasOwn(actions, code) ? actions[code as keyof typeof actions] : undefined
}

export function auditActionLabel(code: string, result?: string) {
  const completed = result === undefined || result === 'success' || result.split(':', 1)[0] === 'applied'
  return actionEntry(code)?.[completed ? 0 : 1] ?? 'Evento sem descrição cadastrada'
}

export function auditResourceLabel(code: string) {
  return actionEntry(code)?.[2] ?? 'Recurso'
}

export function auditOutcome(result: string) {
  const [status] = result.split(':', 1)
  if (Object.hasOwn(outcomes, status)) return outcomes[status as keyof typeof outcomes]
  return { label: result ? 'Desconhecido' : 'Não registrado', color: 'gray' } as const
}

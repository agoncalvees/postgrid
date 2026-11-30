import { describe, expect, it } from 'vitest'
import { adminCommand, inviteActivation } from '../../apps/web/src/lib/admin-contract'
import { can, hasInstallationAccess } from '../../apps/web/src/server/permissions'

describe('administração', () => {
  it('reserva administração ao master', () => {
    expect(can('master', 'manage')).toBe(true)
    expect(can('operator', 'manage')).toBe(false)
    expect(can(null, 'manage')).toBe(false)
  })

  it('bloqueia gestor desativado mesmo com vínculo e preserva vínculos anteriores ao cadastro', () => {
    expect(hasInstallationAccess(null, false, ['company-id'])).toBe(false)
    expect(hasInstallationAccess(null, undefined, ['company-id'])).toBe(true)
    expect(hasInstallationAccess(null, undefined, [])).toBe(false)
  })

  it('limita vinculações de gestores a uma empresa sem aceitar papéis ou provedores do cliente', () => {
    const choice = { action: 'manager.link', userId: 'manager-id', companyId: 'company-id' }
    expect(adminCommand.safeParse(choice).success).toBe(true)
    expect(adminCommand.safeParse({ ...choice, role: 'master' }).success).toBe(false)
    expect(adminCommand.safeParse({ ...choice, providerId: 'other-provider' }).success).toBe(false)
  })

  it('valida o par legado positivo e nome de domínio ASCII em uma descoberta', () => {
    const choice = { action: 'domain.link', serverId: '2475c540-e47e-4487-9456-ad99e5228995', legacyId: 42,
      domainName: 'correio.test', companyId: 'company-id', previousCompanyId: null }
    expect(adminCommand.safeParse(choice).success).toBe(true)
    expect(adminCommand.safeParse({ ...choice, legacyId: 0 }).success).toBe(false)
    expect(adminCommand.safeParse({ ...choice, domainName: 'Correio.test' }).success).toBe(false)
  })

  it('não permite uma ativação sem um token individual bem formado', () => {
    expect(inviteActivation.safeParse({ token: 'unavailable', email: 'gestor@example.test' }).success).toBe(false)
  })
})

describe('mensagens de erro administrativas', () => {
  it('traduz os códigos públicos da API para o diagnóstico correto', async () => {
    const { adminErrorMessage, adminMessages } = await import('../../apps/web/src/i18n/admin-messages')
    expect(adminErrorMessage('agent_unavailable')).toBe(adminMessages.errors.agentUnavailable)
    expect(adminErrorMessage('forbidden')).toBe(adminMessages.errors.denied)
    expect(adminErrorMessage('scope_missing')).toBe(adminMessages.errors.missing)
    expect(adminErrorMessage('conflict')).toBe(adminMessages.errors.conflict)
    expect(adminErrorMessage('inexistente')).toBe(adminMessages.errors.failed)
    expect(adminErrorMessage(undefined)).toBe(adminMessages.errors.failed)
  })
})

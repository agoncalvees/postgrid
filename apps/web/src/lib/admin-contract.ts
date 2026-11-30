import { domainName, legacyDomainId } from '@postgrid/contracts'
import { z } from 'zod'

const identifier = z.string().min(1).max(128).regex(/^[a-zA-Z0-9_-]+$/)
const name = z.string().trim().min(1).max(120).refine(value => !/[\u0000-\u001f\u007f]/u.test(value))
const slug = z.string().trim().toLowerCase().min(1).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
const companyFields = { name, slug }
const managerFields = { name, email: z.string().trim().toLowerCase().pipe(z.email().max(254)), companyId: identifier.optional() }
const password = z.string().min(14).max(128).refine(value => !value.includes('\0'))
const managerLink = { userId: identifier, companyId: identifier }
const domainIdentity = { serverId: z.uuid(), legacyId: legacyDomainId }

export const adminCommand = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('company.create'), ...companyFields }),
  z.strictObject({ action: z.literal('company.update'), companyId: identifier, ...companyFields }),
  z.strictObject({ action: z.literal('manager.create'), ...managerFields, password }),
  z.strictObject({ action: z.literal('manager.invite'), ...managerFields }),
  z.strictObject({ action: z.literal('manager.invite.revoke'), inviteId: z.uuid() }),
  z.strictObject({ action: z.literal('manager.link'), ...managerLink }),
  z.strictObject({ action: z.literal('manager.unlink'), ...managerLink }),
  z.strictObject({ action: z.literal('manager.disable'), userId: identifier }),
  z.strictObject({ action: z.literal('manager.enable'), userId: identifier }),
  z.strictObject({ action: z.literal('server.create'), name, agentUrl: z.string().trim().min(1).max(300),
    certificatePin: z.string().trim().toLowerCase().regex(/^[a-f0-9]{64}$/) }),
  z.strictObject({ action: z.literal('server.health'), serverId: z.uuid() }),
  z.strictObject({ action: z.literal('server.discover'), serverId: z.uuid() }),
  z.strictObject({ action: z.literal('domain.link'), ...domainIdentity, domainName, companyId: identifier,
    previousCompanyId: identifier.nullable() }),
  z.strictObject({ action: z.literal('domain.unlink'), ...domainIdentity, companyId: identifier }),
])

export const inviteActivation = z.strictObject({ token: z.string().regex(/^[a-zA-Z0-9_-]{43}$/), password })
export const agentDomains = z.object({ items: z.array(z.object({ id: legacyDomainId, name: domainName })) })
export const agentHealth = z.object({ status: z.literal('ok'), writes: z.boolean() })

export type AdminCommand = z.output<typeof adminCommand>
export type InviteActivation = z.output<typeof inviteActivation>
export type AgentDomains = z.output<typeof agentDomains>['items']

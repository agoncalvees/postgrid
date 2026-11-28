import type { Role } from './permissions'
import type { z } from 'zod'
import type { overviewWriteState } from '@postgrid/contracts'

export function canWriteMail(role: Role, companies: string[] | null, enabled: boolean) {
  return enabled && (role === 'master' || role === null && Boolean(companies?.length))
}

export function writeAvailability(role: Role, companies: string[] | null, panelEnabled: boolean, agentReadOnly = false, agentUnavailable = false): z.output<typeof overviewWriteState> {
  if (!canWriteMail(role, companies, true)) return 'role_denied'
  if (!panelEnabled) return 'installation_disabled'
  if (agentUnavailable) return 'agent_unavailable'
  if (agentReadOnly) return 'agent_read_only'
  return 'enabled'
}

import type { Role } from './permissions'

export function canWriteMail(role: Role, companies: string[] | null, enabled: boolean) {
  return enabled && (role === 'master' || role === null && Boolean(companies?.length))
}

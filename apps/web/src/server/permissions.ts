export type Role = 'master' | 'operator' | null
export type Permission = 'inventory' | 'servers' | 'audit'

export function can(role: Role, permission: Permission) {
  if (permission === 'audit') return role === 'master'
  if (permission === 'servers') return role !== null
  return true
}

export function visibleOrganizations(role: Role, memberships: { organizationId: string; role: string }[]) {
  if (role) return null
  return memberships.filter(membership => membership.role === 'member').map(membership => membership.organizationId)
}

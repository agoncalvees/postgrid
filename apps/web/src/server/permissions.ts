export type Role = 'master' | 'operator' | null
export type Permission = 'inventory' | 'servers' | 'audit' | 'manage'

export function can(role: Role, permission: Permission) {
  if (permission === 'audit' || permission === 'manage') return role === 'master'
  if (permission === 'servers') return role !== null
  return true
}

export function visibleOrganizations(role: Role, memberships: readonly { organizationId: string; role: string }[]) {
  if (role) return null
  return memberships.filter(membership => membership.role === 'member').map(membership => membership.organizationId)
}

export function hasInstallationAccess(role: Role, managerActive: boolean | undefined, organizations: string[] | null) {
  return role !== null || (managerActive ?? Boolean(organizations?.length))
}

import { describe, expect, it } from 'vitest'
import { can, visibleOrganizations } from '../../apps/web/src/server/permissions'

describe('access policy', () => {
  it('restricts a manager to real organization memberships', () => {
    expect(visibleOrganizations(null, [
      { organizationId: 'own', role: 'member' },
      { organizationId: 'unexpected', role: 'owner' },
    ])).toEqual(['own'])
    expect(visibleOrganizations(null, [])).toEqual([])
  })

  it('grants operators inventory access with limited administrative privileges', () => {
    expect(visibleOrganizations('operator', [])).toBeNull()
    expect(can('operator', 'servers')).toBe(true)
    expect(can('operator', 'audit')).toBe(false)
    expect(can('master', 'audit')).toBe(true)
    expect(can(null, 'servers')).toBe(false)
  })
})

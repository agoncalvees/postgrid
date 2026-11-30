import { describe, expect, it } from 'vitest'
import { canWriteMail, writeAvailability } from '../../apps/web/src/server/mail-policy'
import { mailPassword, mailboxMutation } from '../../packages/contracts/src'

describe('mailbox writes', () => {
  it('requires the opt-in and the correct role', () => {
    expect(canWriteMail('master', null, false)).toBe(false)
    expect(canWriteMail('operator', null, true)).toBe(false)
    expect(canWriteMail(null, [], true)).toBe(false)
    expect(canWriteMail('master', null, true)).toBe(true)
    expect(canWriteMail(null, ['owned'], true)).toBe(true)
  })

  it('distinguishes installation, role and agent write availability', () => {
    expect(writeAvailability('master', null, false)).toBe('installation_disabled')
    expect(writeAvailability('operator', null, true)).toBe('role_denied')
    expect(writeAvailability('master', null, true, true)).toBe('agent_read_only')
    expect(writeAvailability('master', null, true, false, true)).toBe('agent_unavailable')
    expect(writeAvailability(null, ['owned-company'], true, true)).toBe('agent_read_only')
    expect(writeAvailability('master', null, true)).toBe('enabled')
  })

  it('validates UTF-8 bytes, NUL and malformed surrogate input', () => {
    expect(mailPassword.safeParse('é'.repeat(35) + 'x').success).toBe(true)
    expect(mailPassword.safeParse('é'.repeat(35) + '!?').success).toBe(true)
    expect(mailPassword.safeParse('é'.repeat(36) + 'x').success).toBe(false)
    expect(mailPassword.safeParse('a'.repeat(12) + '\0').success).toBe(false)
    expect(mailPassword.safeParse('a'.repeat(12) + '\ud800').success).toBe(false)
  })

  it('rejects foreign IDs and deletion verbs', () => {
    const scope = { server: '2454210a-930d-46ed-b99b-b3d1b6fff2d2', domain: 'example.test',
      operation: '617f4247-693e-4564-94dc-cc6096d37158' }
    expect(mailboxMutation.safeParse({ ...scope, action: 'mailbox.create', local: 'somebody', password: 'suitable-test-only' }).success).toBe(true)
    expect(mailboxMutation.safeParse({ ...scope, action: 'mailbox.suspend', mailboxId: '1', domainId: 2 }).success).toBe(false)
    expect(mailboxMutation.safeParse({ ...scope, action: 'mailbox.delete', mailboxId: '1' }).success).toBe(false)
  })
})

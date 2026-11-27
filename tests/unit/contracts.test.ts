import { expect, it } from 'vitest'
import { mailboxPage, mailboxQuery } from '../../packages/contracts/src'

it('rejects out-of-range requests and secret fields in agent responses', () => {
  expect(mailboxQuery.safeParse({ domainId: 1, domainName: 'example.test', limit: 101 }).success).toBe(false)
  expect(mailboxPage.safeParse({ items: [{ id: 1, email: 'a@example.test', active: true, password: 'sensitive' }], next: null }).success).toBe(false)
})

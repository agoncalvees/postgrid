import { expect, it } from 'vitest'
import { apiError, apiErrorStatus, mailboxPage, mailboxQuery, overviewSummary, panelOperationReceipt } from '../../packages/contracts/src'

it('rejects out-of-range requests and secret fields in agent responses', () => {
  expect(mailboxQuery.safeParse({ domainId: 1, domainName: 'example.test', limit: 101 }).success).toBe(false)
  expect(mailboxPage.safeParse({ items: [{ id: 1, email: 'a@example.test', active: true, password: 'sensitive' }], next: null }).success).toBe(false)
})

it('defines stable error envelopes and scoped operational summaries', () => {
  expect(apiError.parse({ code: 'writes_disabled', message: 'Somente leitura.' })).toEqual({ code: 'writes_disabled', message: 'Somente leitura.' })
  expect(apiError.safeParse({ code: 'agent_down', message: 'Indisponível.' }).success).toBe(false)
  expect(apiError.safeParse({ code: 'forbidden', message: 'Negado.', secret: 'not allowed' }).success).toBe(false)
  expect(apiErrorStatus).toMatchObject({ session_expired: 401, forbidden: 403, writes_disabled: 403, operation_used: 409, rate_limited: 429, agent_unavailable: 503 })
  expect(panelOperationReceipt.safeParse({ operation: '617f4247-693e-4564-94dc-cc6096d37158', status: 'indeterminate', code: 'agent_unavailable', resourceId: null }).success).toBe(true)
  expect(panelOperationReceipt.safeParse({ operation: '617f4247-693e-4564-94dc-cc6096d37158', status: 'rejected', code: 'writes_disabled', resourceId: null }).success).toBe(true)
  expect(overviewSummary.parse({ writes: 'agent_read_only', scope: { companies: 1 }, servers: [
    { id: '2454210a-930d-46ed-b99b-b3d1b6fff2d2', name: 'Correio', domains: 2, health: 'read_only', checkedAt: '2026-11-27T00:00:00.000Z' },
  ], domains: 2, lastAudit: { at: '2026-11-27T00:00:00.000Z', outcome: 'success' } }).domains).toBe(2)
  expect(overviewSummary.safeParse({ writes: 'enabled', scope: { companies: 'all' }, servers: [], domains: 0,
    lastAudit: null, agentUrl: 'https://private.invalid' }).success).toBe(false)
})

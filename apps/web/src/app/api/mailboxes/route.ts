import { browserScope, inventoryQuery, mailboxItem, mailboxMutation, resourceParam } from '@postgrid/contracts'
import { actor } from '@/server/access'
import { AgentHttpError, AgentUnavailableError, callAgent } from '@/server/agent'
import { allowedBrowserOrigin, apiFailure, boundedJSON, browserReadAllowed, privateJSON } from '@/server/http'
import { consumeInventoryQuota, findMailDomain, listMailboxes } from '@/server/inventory'
import { runMailOperation } from '@/server/mail-operations'

export const runtime = 'nodejs'
export async function GET(request: Request) {
  if (!browserReadAllowed(request)) return apiFailure('forbidden')
  try {
    const current = await actor()
    if (!current) return apiFailure('session_expired')
    if (!await consumeInventoryQuota(current)) return apiFailure('rate_limited')
    const params = new URL(request.url).searchParams
    const entries = [...params]
    if (new Set(params.keys()).size !== entries.length) return apiFailure('invalid_request')
    const input = Object.fromEntries(entries)
    if ('mailboxId' in input) {
      const detail = browserScope.extend({ mailboxId: resourceParam }).safeParse(input)
      if (!detail.success) return apiFailure('invalid_request')
      const endpoint = await findMailDomain(current, detail.data.server, detail.data.domain)
      if (!endpoint) return apiFailure('scope_missing')
      const item = await callAgent(endpoint, '/v1/mailbox', { query: {
        domainId: endpoint.id, domainName: endpoint.name, mailboxId: detail.data.mailboxId,
      } })
      return privateJSON(mailboxItem.parse(item))
    }
    const after = 'after' in input ? resourceParam.safeParse(input.after) : undefined
    if (after && !after.success) return apiFailure('invalid_request')
    const parsed = inventoryQuery.safeParse({ ...input, after: after?.data })
    if (!parsed.success) return apiFailure('invalid_request')
    const result = await listMailboxes(current, parsed.data)
    if (result.kind === 'missing') return apiFailure('scope_missing')
    if (result.kind === 'unavailable') return apiFailure('agent_unavailable')
    return privateJSON(result.data)
  } catch (cause) {
    if (cause instanceof AgentHttpError) return apiFailure(cause.status === 404 ? 'scope_missing' : 'agent_unavailable')
    if (cause instanceof AgentUnavailableError) return apiFailure('agent_unavailable')
    return apiFailure('inventory_unavailable')
  }
}

export async function POST(request: Request) {
  if (!allowedBrowserOrigin(request)) return apiFailure('forbidden')
  try {
    const current = await actor()
    if (!current) return apiFailure('session_expired')
    if (!await consumeInventoryQuota(current)) return apiFailure('rate_limited')
    const body = await boundedJSON(request).catch(() => null)
    const parsed = mailboxMutation.safeParse(body)
    if (!parsed.success) return apiFailure('invalid_request')
    const result = await runMailOperation(current, parsed.data)
    if (result.kind === 'disabled') return apiFailure('writes_disabled')
    if (result.kind === 'forbidden') return apiFailure('forbidden')
    if (result.kind === 'missing') return apiFailure('scope_missing')
    if (result.kind === 'used') return apiFailure('operation_used')
    return privateJSON(result.receipt, result.receipt.status === 'indeterminate' ? 202 : 200)
  } catch (cause) {
    return apiFailure(cause instanceof AgentHttpError ? 'agent_unavailable' : 'inventory_unavailable')
  }
}

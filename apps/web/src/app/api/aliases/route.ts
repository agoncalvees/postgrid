import { aliasMutation, aliasPage, inventoryQuery, resourceParam } from '@postgrid/contracts'
import { actor } from '@/server/access'
import { AgentHttpError, AgentUnavailableError, callAgent } from '@/server/agent'
import { allowedBrowserOrigin, apiFailure, boundedJSON, browserReadAllowed, privateJSON } from '@/server/http'
import { consumeInventoryQuota, findMailDomain } from '@/server/inventory'
import { runMailOperation } from '@/server/mail-operations'

export async function GET(request: Request) {
  if (!browserReadAllowed(request)) return apiFailure('forbidden')
  try {
    const current = await actor()
    if (!current) return apiFailure('session_expired')
    if (!await consumeInventoryQuota(current)) return apiFailure('rate_limited')
    const params = new URL(request.url).searchParams
    const entries = [...params]
    if (new Set(params.keys()).size !== entries.length || params.has('status')) return apiFailure('invalid_request')
    const after = params.has('after') ? resourceParam.safeParse(params.get('after')) : undefined
    if (after && !after.success) return apiFailure('invalid_request')
    const parsed = inventoryQuery.safeParse({ ...Object.fromEntries(entries), after: after?.data })
    if (!parsed.success) return apiFailure('invalid_request')
    const { server, domain, search } = parsed.data
    const endpoint = await findMailDomain(current, server, domain)
    if (!endpoint) return apiFailure('scope_missing')
    return privateJSON(aliasPage.parse(await callAgent(endpoint, '/v1/aliases', { query: {
      domainId: endpoint.id, domainName: endpoint.name, after: parsed.data.after, search, limit: 25,
    } })))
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
    const parsed = aliasMutation.safeParse(await boundedJSON(request).catch(() => null))
    if (!parsed.success) return apiFailure('invalid_request')
    const result = await runMailOperation(current, parsed.data)
    if (result.kind === 'disabled') return apiFailure('writes_disabled')
    if (result.kind === 'forbidden') return apiFailure('forbidden')
    if (result.kind === 'missing') return apiFailure('scope_missing')
    if (result.kind === 'used') return apiFailure('operation_used')
    return privateJSON(result.receipt, result.receipt.status === 'indeterminate' ? 202 : 200)
  } catch { return apiFailure('inventory_unavailable') }
}

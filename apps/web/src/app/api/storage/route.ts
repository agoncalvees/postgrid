import { browserScope } from '@postgrid/contracts'
import { z } from 'zod'
import { actor } from '@/server/access'
import { AgentHttpError, AgentUnavailableError, callAgent } from '@/server/agent'
import { apiFailure, browserReadAllowed, privateJSON } from '@/server/http'
import { consumeInventoryQuota, findMailDomain } from '@/server/inventory'

const snapshot = z.strictObject({
  sampledAt: z.iso.datetime(), complete: z.boolean(),
  items: z.array(z.strictObject({
    id: z.int().positive(), email: z.string().max(254), diskBytes: z.int().nonnegative(),
    logicalBytes: z.int().nonnegative(), available: z.boolean(),
  })).max(500),
})

export async function GET(request: Request) {
  if (!browserReadAllowed(request)) return apiFailure('forbidden')
  try {
    const current = await actor()
    if (!current) return apiFailure('session_expired')
    if (!await consumeInventoryQuota(current)) return apiFailure('rate_limited')
    const params = new URL(request.url).searchParams
    const scope = browserScope.safeParse(Object.fromEntries(params))
    if (params.size !== 2 || !scope.success) return apiFailure('invalid_request')
    const endpoint = await findMailDomain(current, scope.data.server, scope.data.domain)
    if (!endpoint) return apiFailure('scope_missing')
    return privateJSON(snapshot.parse(await callAgent(endpoint, '/v1/storage', {
      query: { domainId: endpoint.id, domainName: endpoint.name },
  })))
  } catch (cause) {
    if (cause instanceof AgentHttpError) return apiFailure(cause.status === 404 ? 'scope_missing' : 'agent_unavailable')
    if (cause instanceof AgentUnavailableError) return apiFailure('agent_unavailable')
    return apiFailure('inventory_unavailable')
  }
}

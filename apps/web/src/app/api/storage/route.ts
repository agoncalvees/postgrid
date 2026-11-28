import { browserScope } from '@postgrid/contracts'
import { actor } from '@/server/access'
import { AgentHttpError, AgentUnavailableError } from '@/server/agent'
import { apiFailure, browserReadAllowed, privateJSON } from '@/server/http'
import { consumeInventoryQuota, findMailDomain } from '@/server/inventory'
import { readStorageSnapshot } from '@/server/storage-snapshot'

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
    return privateJSON(await readStorageSnapshot(endpoint))
  } catch (cause) {
    if (cause instanceof AgentHttpError) return apiFailure(cause.status === 404 ? 'scope_missing' : 'agent_unavailable')
    if (cause instanceof AgentUnavailableError) return apiFailure('agent_unavailable')
    return apiFailure('inventory_unavailable')
  }
}

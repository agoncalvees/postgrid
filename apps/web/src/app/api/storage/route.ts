import { browserScope } from '@postgrid/contracts'
import { z } from 'zod'
import { actor } from '@/server/access'
import { callAgent } from '@/server/agent'
import { browserReadAllowed, privateJSON } from '@/server/http'
import { consumeInventoryQuota, findMailDomain } from '@/server/inventory'

const snapshot = z.strictObject({
  sampledAt: z.iso.datetime(), complete: z.boolean(),
  items: z.array(z.strictObject({
    id: z.int().positive(), email: z.string().max(254), diskBytes: z.int().nonnegative(),
    logicalBytes: z.int().nonnegative(), available: z.boolean(),
  })).max(500),
})

export async function GET(request: Request) {
  if (!browserReadAllowed(request)) return privateJSON(null, 403)
  try {
    const current = await actor()
    if (!current) return privateJSON(null, 401)
    if (!await consumeInventoryQuota(current)) return privateJSON(null, 429)
    const params = new URL(request.url).searchParams
    const scope = browserScope.safeParse(Object.fromEntries(params))
    if (params.size !== 2 || !scope.success) return privateJSON(null, 400)
    const endpoint = await findMailDomain(current, scope.data.server, scope.data.domain)
    if (!endpoint) return privateJSON(null, 404)
    return privateJSON(snapshot.parse(await callAgent(endpoint, '/v1/storage', {
      query: { domainId: endpoint.id, domainName: endpoint.name },
    })))
  } catch { return privateJSON(null, 503) }
}

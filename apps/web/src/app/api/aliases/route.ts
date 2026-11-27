import { aliasMutation, aliasPage, inventoryQuery, resourceParam } from '@postgrid/contracts'
import { actor } from '@/server/access'
import { AgentHttpError, callAgent } from '@/server/agent'
import { allowedBrowserOrigin, boundedJSON, browserReadAllowed, privateJSON } from '@/server/http'
import { consumeInventoryQuota, findMailDomain } from '@/server/inventory'
import { runMailOperation } from '@/server/mail-operations'

const error = (status: number) => privateJSON({ message: 'Não foi possível consultar ou alterar o alias.' }, status)

export async function GET(request: Request) {
  if (!browserReadAllowed(request)) return error(403)
  try {
    const current = await actor()
    if (!current) return error(401)
    if (!await consumeInventoryQuota(current)) return error(429)
    const params = new URL(request.url).searchParams
    const entries = [...params]
    if (new Set(params.keys()).size !== entries.length || params.has('status')) return error(400)
    const after = params.has('after') ? resourceParam.safeParse(params.get('after')) : undefined
    if (after && !after.success) return error(400)
    const parsed = inventoryQuery.safeParse({ ...Object.fromEntries(entries), after: after?.data })
    if (!parsed.success) return error(400)
    const { server, domain, search } = parsed.data
    const endpoint = await findMailDomain(current, server, domain)
    if (!endpoint) return error(404)
    return privateJSON(aliasPage.parse(await callAgent(endpoint, '/v1/aliases', { query: {
      domainId: endpoint.id, domainName: endpoint.name, after: parsed.data.after, search, limit: 25,
    } })))
  } catch (cause) { return error(cause instanceof AgentHttpError && cause.status === 404 ? 404 : 503) }
}

export async function POST(request: Request) {
  if (!allowedBrowserOrigin(request)) return error(403)
  try {
    const current = await actor()
    if (!current) return error(401)
    if (!await consumeInventoryQuota(current)) return error(429)
    const parsed = aliasMutation.safeParse(await boundedJSON(request).catch(() => null))
    if (!parsed.success) return error(400)
    const result = await runMailOperation(current, parsed.data)
    if (result.kind !== 'ok') return error({ forbidden: 403, missing: 404, used: 409 }[result.kind])
    return privateJSON(result.receipt, result.receipt.status === 'indeterminate' ? 202 : 200)
  } catch { return error(503) }
}

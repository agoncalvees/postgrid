import { inventoryQuery } from '@postgrid/contracts'
import { actor } from '@/server/access'
import { consumeInventoryQuota, listMailboxes } from '@/server/inventory'
import { messages } from '@/i18n/pt-BR'

export const runtime = 'nodejs'
const headers = { 'Cache-Control': 'private, no-store' }
const error = (status: number, message: string) => Response.json({ message }, { status, headers })

export async function GET(request: Request) {
  const site = request.headers.get('sec-fetch-site')
  if (site === 'cross-site' || site === 'same-site') return error(403, messages.api.invalid)
  try {
    const current = await actor()
    if (!current) return error(401, messages.api.session)
    if (!await consumeInventoryQuota(current)) return error(429, messages.api.rate)
    const params = new URL(request.url).searchParams
    const entries = [...params]
    if (new Set(params.keys()).size !== entries.length) return error(400, messages.api.invalid)
    const input = Object.fromEntries(entries)
    const after = params.get('after')
    if (after !== null && !/^[1-9]\d{0,9}$/.test(after)) return error(400, messages.api.invalid)
    const parsed = inventoryQuery.safeParse({ ...input, after: after === null ? undefined : Number(after) })
    if (!parsed.success) return error(400, messages.api.invalid)
    const result = await listMailboxes(current, parsed.data)
    if (result.kind === 'missing') return error(404, messages.api.missing)
    if (result.kind === 'unavailable') return error(503, messages.api.unavailable)
    return Response.json(result.data, { headers })
  } catch {
    return error(503, messages.api.unavailable)
  }
}

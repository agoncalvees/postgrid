import { browserScope, inventoryQuery, mailboxItem, mailboxMutation, resourceParam } from '@postgrid/contracts'
import { actor } from '@/server/access'
import { AgentHttpError, callAgent } from '@/server/agent'
import { allowedBrowserOrigin, boundedJSON, browserReadAllowed, privateJSON } from '@/server/http'
import { consumeInventoryQuota, findMailDomain, listMailboxes } from '@/server/inventory'
import { runMailOperation } from '@/server/mail-operations'
import { messages } from '@/i18n/pt-BR'

export const runtime = 'nodejs'
const error = (status: number, message: string) => privateJSON({ message }, status)

export async function GET(request: Request) {
  if (!browserReadAllowed(request)) return error(403, messages.api.invalid)
  try {
    const current = await actor()
    if (!current) return error(401, messages.api.session)
    if (!await consumeInventoryQuota(current)) return error(429, messages.api.rate)
    const params = new URL(request.url).searchParams
    const entries = [...params]
    if (new Set(params.keys()).size !== entries.length) return error(400, messages.api.invalid)
    const input = Object.fromEntries(entries)
    if ('mailboxId' in input) {
      const detail = browserScope.extend({ mailboxId: resourceParam }).safeParse(input)
      if (!detail.success) return error(400, messages.api.invalid)
      const endpoint = await findMailDomain(current, detail.data.server, detail.data.domain)
      if (!endpoint) return error(404, messages.api.missing)
      const item = await callAgent(endpoint, '/v1/mailbox', { query: {
        domainId: endpoint.id, domainName: endpoint.name, mailboxId: detail.data.mailboxId,
      } })
      return privateJSON(mailboxItem.parse(item))
    }
    const after = 'after' in input ? resourceParam.safeParse(input.after) : undefined
    if (after && !after.success) return error(400, messages.api.invalid)
    const parsed = inventoryQuery.safeParse({ ...input, after: after?.data })
    if (!parsed.success) return error(400, messages.api.invalid)
    const result = await listMailboxes(current, parsed.data)
    if (result.kind === 'missing') return error(404, messages.api.missing)
    if (result.kind === 'unavailable') return error(503, messages.api.unavailable)
    return privateJSON(result.data)
  } catch (cause) {
    if (cause instanceof AgentHttpError && cause.status === 404) return error(404, messages.api.missing)
    return error(503, messages.api.unavailable)
  }
}

export async function POST(request: Request) {
  if (!allowedBrowserOrigin(request)) return error(403, messages.api.invalid)
  try {
    const current = await actor()
    if (!current) return error(401, messages.api.session)
    if (!await consumeInventoryQuota(current)) return error(429, messages.api.rate)
    const body = await boundedJSON(request).catch(() => null)
    const parsed = mailboxMutation.safeParse(body)
    if (!parsed.success) return error(400, messages.api.invalid)
    const result = await runMailOperation(current, parsed.data)
    if (result.kind === 'forbidden') return error(403, 'Alterações indisponíveis para esta conta ou instalação.')
    if (result.kind === 'missing') return error(404, messages.api.missing)
    if (result.kind === 'used') return error(409, 'Operação já registrada. Consulte o resultado pelo identificador.')
    return privateJSON(result.receipt, result.receipt.status === 'indeterminate' ? 202 : 200)
  } catch {
    return error(503, messages.api.unavailable)
  }
}

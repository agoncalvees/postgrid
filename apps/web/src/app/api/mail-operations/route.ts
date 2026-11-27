import { operationId } from '@postgrid/contracts'
import { actor } from '@/server/access'
import { browserReadAllowed, privateJSON } from '@/server/http'
import { consumeInventoryQuota } from '@/server/inventory'
import { reconcileMailOperation } from '@/server/mail-operations'
import { messages } from '@/i18n/pt-BR'

export const runtime = 'nodejs'

export async function GET(request: Request) {
  if (!browserReadAllowed(request)) return privateJSON({ message: messages.api.invalid }, 403)
  try {
    const current = await actor()
    if (!current) return privateJSON({ message: messages.api.session }, 401)
    if (!await consumeInventoryQuota(current)) return privateJSON({ message: messages.api.rate }, 429)
    const params = new URL(request.url).searchParams
    const id = operationId.safeParse(params.get('operation'))
    if (params.size !== 1 || !id.success) return privateJSON({ message: messages.api.invalid }, 400)
    const receipt = await reconcileMailOperation(current, id.data)
    if (!receipt) return privateJSON({ message: 'Operação indisponível para esta conta.' }, 404)
    const settled = receipt.status === 'applied' || receipt.status === 'rejected'
    return privateJSON(receipt, settled ? 200 : 202)
  } catch {
    return privateJSON({ message: messages.api.unavailable }, 503)
  }
}

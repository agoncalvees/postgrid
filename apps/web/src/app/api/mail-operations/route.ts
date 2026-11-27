import { operationId } from '@postgrid/contracts'
import { actor } from '@/server/access'
import { apiFailure, browserReadAllowed, privateJSON } from '@/server/http'
import { consumeInventoryQuota } from '@/server/inventory'
import { reconcileMailOperation } from '@/server/mail-operations'

export const runtime = 'nodejs'

export async function GET(request: Request) {
  if (!browserReadAllowed(request)) return apiFailure('forbidden')
  try {
    const current = await actor()
    if (!current) return apiFailure('session_expired')
    if (!await consumeInventoryQuota(current)) return apiFailure('rate_limited')
    const params = new URL(request.url).searchParams
    const id = operationId.safeParse(params.get('operation'))
    if ([...params].length !== 1 || !id.success) return apiFailure('invalid_request')
    const receipt = await reconcileMailOperation(current, id.data)
    if (!receipt) return apiFailure('scope_missing')
    const settled = receipt.status === 'applied' || receipt.status === 'rejected'
    return privateJSON(receipt, settled ? 200 : 202)
  } catch {
    return apiFailure('inventory_unavailable')
  }
}

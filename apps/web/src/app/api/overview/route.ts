import { actor } from '@/server/access'
import { apiFailure, browserReadAllowed, privateJSON } from '@/server/http'
import { consumeInventoryQuota, operationalOverview } from '@/server/inventory'

export const runtime = 'nodejs'

export async function GET(request: Request) {
  if (!browserReadAllowed(request)) return apiFailure('forbidden')
  if (new URL(request.url).search !== '') return apiFailure('invalid_request')
  try {
    const current = await actor()
    if (!current) return apiFailure('session_expired')
    if (!await consumeInventoryQuota(current)) return apiFailure('rate_limited')
    return privateJSON(await operationalOverview(current))
  } catch {
    return apiFailure('inventory_unavailable')
  }
}

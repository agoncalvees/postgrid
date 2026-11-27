import 'server-only'
import { AdminError, adminErrorStatus } from './admin-store'
import { apiFailure } from './http'
import type { z } from 'zod'
import type { apiErrorCode } from '@postgrid/contracts'

const apiErrorForAdmin: Record<keyof typeof adminErrorStatus, z.output<typeof apiErrorCode>> = {
  denied: 'forbidden', invalid: 'invalid_request', missing: 'scope_missing', conflict: 'conflict',
  agentUnavailable: 'agent_unavailable', failed: 'internal_error', expired: 'expired',
}

export function adminResponse(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } })
}

export function adminFailure(error: unknown) {
  const code = error instanceof AdminError ? error.code : 'failed'
  const response = apiFailure(apiErrorForAdmin[code])
  return new Response(response.body, { status: adminErrorStatus[code], headers: response.headers })
}

export function trustedAdminOrigin(request: Request) {
  return request.headers.get('origin') === new URL(process.env.BETTER_AUTH_URL!).origin
}

export async function readAdminJson(request: Request) {
  const type = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()
  if (type !== 'application/json' || !request.body) throw new AdminError('invalid')
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let count = 0
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      count += value.byteLength
      if (count > 4096) {
        await reader.cancel()
        throw new AdminError('invalid')
      }
      chunks.push(value)
    }
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))) as unknown
  } catch {
    throw new AdminError('invalid')
  } finally {
    reader.releaseLock()
  }
}

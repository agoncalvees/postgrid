import 'server-only'
import { apiError, apiErrorStatus, type apiErrorCode } from '@postgrid/contracts'
import type { z } from 'zod'

export function allowedBrowserOrigin(request: Request) {
  const configured = process.env.BETTER_AUTH_URL
  if (!configured) return false
  return request.headers.get('origin') === new URL(configured).origin && browserReadAllowed(request)
}

export function browserReadAllowed(request: Request) {
  const site = request.headers.get('sec-fetch-site')
  return site !== 'cross-site' && site !== 'same-site'
}

export async function boundedJSON(request: Request, limit = 4096): Promise<unknown> {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') ?? '')) throw new Error('Invalid content type')
  const reader = request.body?.getReader()
  if (!reader) throw new Error('Missing body')
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let size = 0
  let json = ''
  try {
    for (;;) {
      const chunk = await reader.read()
      if (chunk.done) break
      size += chunk.value.byteLength
      if (size > limit) throw new Error('Too large')
      json += decoder.decode(chunk.value, { stream: true })
    }
    return JSON.parse(json + decoder.decode()) as unknown
  } catch (error) {
    await reader.cancel().catch(() => {})
    throw error
  } finally {
    reader.releaseLock()
  }
}

const noStore = { 'Cache-Control': 'private, no-store' }
export const privateJSON = (payload: unknown, status = 200) => Response.json(payload, { status, headers: noStore })

const apiMessage: Record<z.output<typeof apiErrorCode>, string> = {
  session_expired: 'Sua sessão expirou. Entre novamente.', forbidden: 'Esta ação não é permitida para sua conta.',
  writes_disabled: 'A escrita de e-mail está desabilitada neste servidor.', scope_missing: 'O recurso não está disponível no escopo autorizado.',
  operation_used: 'Este identificador de operação já foi usado. Consulte o recibo.', conflict: 'Esta alteração conflita com os dados atuais.',
  expired: 'Este convite expirou ou foi revogado.', rate_limited: 'Limite de consultas atingido. Tente novamente em instantes.',
  invalid_request: 'A solicitação está inválida.', agent_unavailable: 'O agente deste servidor está indisponível.',
  inventory_unavailable: 'O inventário está indisponível.', internal_error: 'Não foi possível concluir a solicitação.',
}

export function apiFailure(code: z.output<typeof apiErrorCode>) {
  return privateJSON(apiError.parse({ code, message: apiMessage[code] }), apiErrorStatus[code])
}

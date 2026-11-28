import { apiError, type apiErrorCode } from '@postgrid/contracts'
import type { z } from 'zod'
import { feedback } from '../i18n/feedback'

export type MailFailure = 'session' | 'denied' | 'disabled' | 'missing' | 'conflict' | 'rate' | 'invalid' | 'agent'

const writeFailuresByStatus: Record<number, MailFailure> = {
  400: 'invalid', 401: 'session', 403: 'denied', 404: 'missing', 409: 'conflict', 429: 'rate',
}
const writeFailuresByCode: Partial<Record<z.output<typeof apiErrorCode>, MailFailure>> = {
  session_expired: 'session', forbidden: 'denied', writes_disabled: 'disabled', scope_missing: 'missing',
  operation_used: 'conflict', rate_limited: 'rate', invalid_request: 'invalid', agent_unavailable: 'agent',
}

/** Classifica a resposta HTTP de uma alteração de e-mail. Outros códigos e falhas de rede ficam indeterminados. */
export function mailWriteFailure(status: number, body?: unknown): MailFailure | null {
  const parsed = apiError.safeParse(body)
  const codeFailure = parsed.success ? writeFailuresByCode[parsed.data.code] : undefined
  return codeFailure ?? writeFailuresByStatus[status] ?? null
}

/** Mensagem operacional para falhas de leitura de inventário pelo agente. */
export function readFailureMessage(status: number | null, body?: unknown) {
  const r = feedback.read
  if (status === null) return r.network
  const parsed = apiError.safeParse(body)
  if (parsed.success) {
    if (parsed.data.code === 'session_expired') return r.session
    if (parsed.data.code === 'forbidden' || parsed.data.code === 'writes_disabled') return r.denied
    if (parsed.data.code === 'scope_missing') return r.missing
    if (parsed.data.code === 'rate_limited') return r.rate
    if (parsed.data.code === 'invalid_request') return r.invalid
    if (parsed.data.code === 'agent_unavailable') return r.agent
    if (parsed.data.code === 'inventory_unavailable') return r.unavailable
  }
  if (status === 401) return r.session
  if (status === 403) return r.denied
  if (status === 404) return r.missing
  if (status === 429) return r.rate
  if (status === 400) return r.invalid
  if (status >= 502 && status <= 504) return r.agent
  return r.unavailable
}

/** Busca JSON de uma rota de leitura e lança erro com a mensagem operacional correspondente. */
export async function readJSON(url: string, signal?: AbortSignal): Promise<unknown> {
  let response: Response
  try {
    response = await fetch(url, { signal, cache: 'no-store' })
  } catch (cause) {
    if (signal?.aborted) throw cause
    throw new Error(readFailureMessage(null))
  }
  if (!response.ok) {
    const body = await response.clone().json().catch(() => null) as unknown
    throw new Error(readFailureMessage(response.status, body))
  }
  return response.json()
}

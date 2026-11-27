import { feedback } from '../i18n/feedback'

export type MailFailure = 'session' | 'denied' | 'missing' | 'conflict' | 'rate' | 'invalid'

const writeFailures: Record<number, MailFailure> = {
  400: 'invalid', 401: 'session', 403: 'denied', 404: 'missing', 409: 'conflict', 429: 'rate',
}

/** Classifica a resposta HTTP de uma alteração de e-mail. Outros códigos e falhas de rede ficam indeterminados. */
export function mailWriteFailure(status: number): MailFailure | null {
  return writeFailures[status] ?? null
}

/** Mensagem operacional para falhas de leitura de inventário pelo agente. */
export function readFailureMessage(status: number | null) {
  const r = feedback.read
  if (status === null) return r.network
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
  if (!response.ok) throw new Error(readFailureMessage(response.status))
  return response.json()
}

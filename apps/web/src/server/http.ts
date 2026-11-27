import 'server-only'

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

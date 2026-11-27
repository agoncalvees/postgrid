import { describe, expect, it, vi } from 'vitest'
vi.mock('server-only', () => ({}))
import { allowedBrowserOrigin, boundedJSON, browserReadAllowed } from '../../apps/web/src/server/http'

describe('fronteiras HTTP', () => {
  it('bloqueia leituras cross-site e mutações sem origem exata', () => {
    vi.stubEnv('BETTER_AUTH_URL', 'https://postgrid.example.test/base')
    expect(browserReadAllowed(new Request('https://postgrid.example.test/api', { headers: { 'sec-fetch-site': 'cross-site' } }))).toBe(false)
    expect(browserReadAllowed(new Request('https://postgrid.example.test/api', { headers: { 'sec-fetch-site': 'same-origin' } }))).toBe(true)
    expect(allowedBrowserOrigin(new Request('https://postgrid.example.test/api', { method: 'POST', headers: { origin: 'https://postgrid.example.test' } }))).toBe(true)
    expect(allowedBrowserOrigin(new Request('https://postgrid.example.test/api', { method: 'POST', headers: { origin: 'https://evil.example.test' } }))).toBe(false)
    vi.unstubAllEnvs()
  })

  it('aceita JSON limitado e recusa media type, corpo ausente, JSON inválido e payload excessivo', async () => {
    const request = (body: string, contentType = 'application/json') => new Request('https://postgrid.example.test/api', {
      method: 'POST', headers: { 'content-type': contentType }, body,
    })
    await expect(boundedJSON(request('{"ok":true}'))).resolves.toEqual({ ok: true })
    await expect(boundedJSON(request('{}', 'text/plain'))).rejects.toThrow()
    await expect(boundedJSON(request('{'))).rejects.toThrow()
    await expect(boundedJSON(request('{"payload":"123456789"}'), 8)).rejects.toThrow('Too large')
    await expect(boundedJSON(new Request('https://postgrid.example.test/api', {
      method: 'POST', headers: { 'content-type': 'application/json' },
    }))).rejects.toThrow('Missing body')
  })
})

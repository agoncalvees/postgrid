import { afterEach, describe, expect, it, vi } from 'vitest'
import { lookup } from 'node:dns/promises'
import { prepareAgentEndpoint } from '../../apps/web/src/server/agent-endpoint'

vi.mock('node:dns/promises', () => ({ lookup: vi.fn() }))

afterEach(() => {
  vi.unstubAllEnvs()
  vi.mocked(lookup).mockReset()
})

describe('destinos de agentes', () => {
  it('resolve apenas a origem completa autorizada e fixa o endereço validado', async () => {
    vi.stubEnv('POSTGRID_AGENT_ENDPOINTS', 'https://agent.test:8443=10.20.0.0/24')
    vi.mocked(lookup as (host: string, options: { all: true }) => Promise<{ address: string; family: number }[]>).mockResolvedValueOnce([{ address: '10.20.0.8', family: 4 }])
    const destination = await prepareAgentEndpoint('https://agent.test:8443')
    expect(destination.origin.origin).toBe('https://agent.test:8443')
    expect(destination).toMatchObject({ address: '10.20.0.8', family: 4 })
    await expect(prepareAgentEndpoint('https://agent.test:8444')).rejects.toThrow()
    expect(lookup).toHaveBeenCalledTimes(1)
  })

  it('nega a origem quando qualquer resposta DNS viola seu escopo', async () => {
    vi.stubEnv('POSTGRID_AGENT_ENDPOINTS', 'https://agent.test=10.20.0.0/24')
    vi.mocked(lookup as (host: string, options: { all: true }) => Promise<{ address: string; family: number }[]>).mockResolvedValueOnce([{ address: '10.20.0.8', family: 4 }, { address: '10.21.0.8', family: 4 }])
    await expect(prepareAgentEndpoint('https://agent.test')).rejects.toThrow()
  })

  it.each(['127.0.0.1', '169.254.169.254', '100.100.100.200', '[::1]', '[::ffff:10.20.0.8]', '[fd00:ec2::254]'])(
    'nega endereço especial %s mesmo se constar na allowlist', async host => {
      const origin = `https://${host}:8443`
      vi.stubEnv('POSTGRID_AGENT_ENDPOINTS', origin)
      await expect(prepareAgentEndpoint(origin)).rejects.toThrow()
    },
  )

  it.each(['https://agent.test/path', 'https://agent.test?', 'https://a@agent.test', 'https://agent.test#'])(
    'nega URL com componentes além da origem %s', async raw => {
      vi.stubEnv('POSTGRID_AGENT_ENDPOINTS', 'https://agent.test')
      await expect(prepareAgentEndpoint(raw)).rejects.toThrow()
      expect(lookup).not.toHaveBeenCalled()
    },
  )

  it('aceita loopback explicitamente só no laboratório HTTP local', async () => {
    vi.stubEnv('POSTGRID_LOCAL_LAB', '1')
    vi.stubEnv('BETTER_AUTH_URL', 'http://127.0.0.1:3000')
    vi.stubEnv('POSTGRID_AGENT_ENDPOINTS', 'https://127.0.0.1:8443,https://127.0.0.1:443')
    await expect(prepareAgentEndpoint('https://127.0.0.1:8443')).resolves.toMatchObject({ address: '127.0.0.1', family: 4 })
    await expect(prepareAgentEndpoint('https://127.0.0.1:443')).rejects.toThrow()
    vi.stubEnv('BETTER_AUTH_URL', 'https://postgrid.test')
    await expect(prepareAgentEndpoint('https://127.0.0.1:8443')).rejects.toThrow()
  })
})

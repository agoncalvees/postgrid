import { afterEach, describe, expect, it, vi } from 'vitest'
import { lookup } from 'node:dns/promises'
import { prepareAgentEndpoint } from '../../apps/web/src/server/agent-endpoint'

vi.mock('node:dns/promises', () => ({ lookup: vi.fn() }))

afterEach(() => {
  vi.unstubAllEnvs()
  vi.mocked(lookup).mockReset()
})

const logical = 'https://postgrid-agent.papa1.internal:8443'

describe('modo túnel SSH configurado pelo operador', () => {
  it('conecta à porta local do túnel sem DNS e mantém o nome lógico para SNI e SAN', async () => {
    vi.stubEnv('POSTGRID_AGENT_TUNNELS', `${logical}=127.0.0.1:18443`)
    const destination = await prepareAgentEndpoint(logical)
    expect(destination).toMatchObject({ address: '127.0.0.1', family: 4, port: 18443, servername: 'postgrid-agent.papa1.internal', tunnel: true })
    expect(destination.origin.origin).toBe(logical)
    expect(lookup).not.toHaveBeenCalled()
  })

  it('aceita ::1 como destino do túnel', async () => {
    vi.stubEnv('POSTGRID_AGENT_TUNNELS', `${logical}=[::1]:18443`)
    await expect(prepareAgentEndpoint(logical)).resolves.toMatchObject({ address: '::1', family: 6, port: 18443 })
  })

  it('exige a origem exata: outra porta, outro nome ou sufixo não usam o túnel', async () => {
    vi.stubEnv('POSTGRID_AGENT_TUNNELS', `${logical}=127.0.0.1:18443`)
    for (const raw of ['https://postgrid-agent.papa1.internal:8444', 'https://postgrid-agent.papa1.internal',
      'https://x.postgrid-agent.papa1.internal:8443', 'https://POSTGRID-AGENT.papa1.internal:8443/path']) {
      await expect(prepareAgentEndpoint(raw)).rejects.toThrow()
    }
  })

  it('não libera loopback genericamente', async () => {
    vi.stubEnv('POSTGRID_AGENT_TUNNELS', `${logical}=127.0.0.1:18443`)
    for (const raw of ['https://127.0.0.1:18443', 'https://localhost:18443', 'https://[::1]:18443', 'https://127.0.0.1:8443']) {
      vi.stubEnv('POSTGRID_AGENT_ENDPOINTS', raw)
      await expect(prepareAgentEndpoint(raw)).rejects.toThrow()
    }
    vi.stubEnv('POSTGRID_AGENT_ENDPOINTS', 'https://agent.test:8443')
    vi.mocked(lookup as (host: string, options: { all: true }) => Promise<{ address: string; family: number }[]>)
      .mockResolvedValueOnce([{ address: '127.0.0.1', family: 4 }])
    await expect(prepareAgentEndpoint('https://agent.test:8443')).rejects.toThrow()
  })

  it.each([
    ['nome IP', 'https://127.0.0.1:8443=127.0.0.1:18443'],
    ['nome localhost', 'https://localhost:8443=127.0.0.1:18443'],
    ['nome .localhost', 'https://agent.localhost:8443=127.0.0.1:18443'],
    ['nome sem domínio', 'https://agent:8443=127.0.0.1:18443'],
    ['destino de rede', `${logical}=10.0.0.5:18443`],
    ['destino 0.0.0.0', `${logical}=0.0.0.0:18443`],
    ['destino 127.0.0.2', `${logical}=127.0.0.2:18443`],
    ['destino nome', `${logical}=localhost:18443`],
    ['porta privilegiada', `${logical}=127.0.0.1:443`],
    ['porta inválida', `${logical}=127.0.0.1:70000`],
    ['origem com caminho', `${logical}/v1=127.0.0.1:18443`],
    ['origem http', 'http://postgrid-agent.papa1.internal:8443=127.0.0.1:18443'],
    ['separador extra', `${logical}=127.0.0.1:18443=x`],
    ['porta repetida', `${logical}=127.0.0.1:18443,https://b.papa1.internal:8443=127.0.0.1:18443`],
  ])('recusa configuração insegura: %s', async (_label, value) => {
    vi.stubEnv('POSTGRID_AGENT_TUNNELS', value)
    await expect(prepareAgentEndpoint(logical)).rejects.toThrow()
    expect(lookup).not.toHaveBeenCalled()
  })

  it('recusa a mesma origem como túnel e destino direto', async () => {
    vi.stubEnv('POSTGRID_AGENT_TUNNELS', `${logical}=127.0.0.1:18443`)
    vi.stubEnv('POSTGRID_AGENT_ENDPOINTS', `${logical}=10.0.0.5`)
    await expect(prepareAgentEndpoint(logical)).rejects.toThrow()
  })

  it('sem configuração de túnel, a origem lógica segue bloqueada', async () => {
    await expect(prepareAgentEndpoint(logical)).rejects.toThrow()
    expect(lookup).not.toHaveBeenCalled()
  })

  it('mantém o caminho direto com porta e nome do servidor', async () => {
    vi.stubEnv('POSTGRID_AGENT_ENDPOINTS', 'https://agent.test:8443=10.20.0.0/24')
    vi.mocked(lookup as (host: string, options: { all: true }) => Promise<{ address: string; family: number }[]>)
      .mockResolvedValueOnce([{ address: '10.20.0.8', family: 4 }])
    await expect(prepareAgentEndpoint('https://agent.test:8443')).resolves.toMatchObject({
      address: '10.20.0.8', port: 8443, servername: 'agent.test', tunnel: false,
    })
  })
})

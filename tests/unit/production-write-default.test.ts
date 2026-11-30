import { readFile } from 'node:fs/promises'
import { describe, expect, it } from 'vitest'

describe('overlay de produção mantém escrita desligada por padrão', () => {
  it('só habilita o painel com opt-in explícito e o agente por configuração explícita', async () => {
    const [compose, policy, runtime, agent, unit, example] = await Promise.all([
      readFile(new URL('../../compose.prod.yaml', import.meta.url), 'utf8'),
      readFile(new URL('../../apps/web/src/server/mail-policy.ts', import.meta.url), 'utf8'),
      readFile(new URL('../../apps/web/src/server/mail-operations.ts', import.meta.url), 'utf8'),
      readFile(new URL('../../agent/release.go', import.meta.url), 'utf8'),
      readFile(new URL('../../infrastructure/deploy/postgrid-agent.service', import.meta.url), 'utf8'),
      readFile(new URL('../../infrastructure/deploy/agent.env.example', import.meta.url), 'utf8'),
    ])

    expect(compose).toMatch(/POSTGRID_MAIL_WRITES:\s*\$\{POSTGRID_MAIL_WRITES:-0\}/)
    expect(runtime).toContain("process.env.POSTGRID_MAIL_WRITES === '1'")
    expect(policy).toContain('return enabled &&')
    expect(agent).toContain('writes: env("MAIL_WRITE_ENABLED") == "1"')
    expect(agent).toContain('if write := env("MAIL_WRITE_ENABLED"); write != "" && write != "0" {')
    expect(unit).not.toMatch(/^\s*Environment=MAIL_WRITE_ENABLED\s*=/m)
    expect(unit).toContain('EnvironmentFile=/etc/postgrid-agent/agent.env')
    expect(example).not.toMatch(/^\s*MAIL_WRITE_ENABLED\s*=/m)
  })
})

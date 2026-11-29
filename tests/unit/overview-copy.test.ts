import { describe, expect, it } from 'vitest'
import { overviewMessages } from '../../apps/web/src/i18n/overview'

describe('textos operacionais da visão geral', () => {
  it('delimita o que o estado dos agentes confirma', () => {
    expect(overviewMessages.health.ok).toContain('Agente')
    expect(overviewMessages.health.ok).not.toBe('Disponível')
    expect(overviewMessages.health.read_only).toContain('somente leitura')
    expect(overviewMessages.agentsTitle.toLocaleLowerCase('pt-BR')).toContain('agente')
    expect(overviewMessages.agentsDescription).toContain('não confirma a entrega de e-mail')
  })

  it('diz quem deve vincular domínios à conta do gestor', () => {
    expect(overviewMessages.noDomains).toContain('administrador da sua empresa')
    expect(overviewMessages.noDomains).toContain('vincular os domínios')
  })
})

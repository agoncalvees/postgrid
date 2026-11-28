import { describe, expect, it } from 'vitest'
import { apiError } from '../../packages/contracts/src'
import { feedback } from '../../apps/web/src/i18n/feedback'
import { mailWriteFailure, readFailureMessage } from '../../apps/web/src/lib/request-feedback'

describe('feedback das requisições de e-mail', () => {
  it.each([
    [401, 'session'],
    [403, 'denied'],
    [409, 'conflict'],
    [429, 'rate'],
  ] as const)('classifica HTTP %i para a mensagem %s', (status, reason) => {
    expect(mailWriteFailure(status)).toBe(reason)
  })

  it('usa o código tipado para separar permissão e escrita desabilitada no mesmo HTTP 403', () => {
    expect(mailWriteFailure(403, apiError.parse({ code: 'forbidden', message: 'Negado.' }))).toBe('denied')
    expect(mailWriteFailure(403, apiError.parse({ code: 'writes_disabled', message: 'Somente leitura.' }))).toBe('disabled')
    expect(readFailureMessage(503, { code: 'agent_unavailable', message: 'Indisponível.' })).toBe(feedback.read.agent)
  })

  it('mantém HTTP 503 como resultado indeterminado de escrita e informa falha do agente em leitura', () => {
    expect(mailWriteFailure(503)).toBeNull()
    expect(readFailureMessage(503)).toBe(feedback.read.agent)
  })

  it('explica escrita desabilitada na mensagem de recusa e no aviso somente leitura', () => {
    expect(feedback.write.disabled).toContain('escrita de e-mail está desabilitada')
    expect(feedback.write.denied).toContain('não tem permissão')
    expect(feedback.readOnly.title).toBe('Somente leitura')
    expect(feedback.readOnly.body).toContain('Consultas continuam disponíveis')
  })
})

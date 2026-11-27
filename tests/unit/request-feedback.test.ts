import { describe, expect, it } from 'vitest'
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

  it('mantém HTTP 503 como resultado indeterminado de escrita e informa falha do agente em leitura', () => {
    expect(mailWriteFailure(503)).toBeNull()
    expect(readFailureMessage(503)).toBe(feedback.read.agent)
  })

  it('explica escrita desabilitada na mensagem de recusa e no aviso somente leitura', () => {
    expect(feedback.write.denied).toContain('escrita de e-mail está desabilitada')
    expect(feedback.readOnly.title).toBe('Somente leitura')
    expect(feedback.readOnly.body).toContain('Consultas continuam disponíveis')
  })
})

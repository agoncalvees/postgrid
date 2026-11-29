import { describe, expect, it } from 'vitest'
import { formatLocalDateTime } from '../../apps/web/src/components/redesign/date-time'

describe('formatLocalDateTime', () => {
  it('usa o fuso horário selecionado em vez de manter UTC', () => {
    const result = formatLocalDateTime('2026-01-01T02:00:00.000Z', 'America/Fortaleza')
    expect(result).toContain('23:00')
    expect(result).toContain('31/12')
    expect(result).toMatch(/GMT-3|BRT/)
  })
})

import { describe, expect, it } from 'vitest'
import {
  agentOperationReceipt, aliasMutation, aliasPage, legacyDomainId, mailboxMutation, mailboxPage, mailboxQuery,
  resourceId, writeCode,
} from '../../packages/contracts/src'
import { adminCommand, agentDomains } from '../../apps/web/src/lib/admin-contract'

// Papa1 (MariaDB 11.8.6): virtual_domains.id INT UNSIGNED; virtual_users.id and
// virtual_aliases.id BIGINT UNSIGNED. Fictitious identifiers only.
const beyondSafe = '9007199254740993'
const maxRow = '18446744073709551615'
const operation = '617f4247-693e-4564-94dc-cc6096d37158'
const scope = { server: '2454210a-930d-46ed-b99b-b3d1b6fff2d2', domain: 'aroeira.test', operation }

describe('identificadores legados', () => {
  it('aceita todo o intervalo INT UNSIGNED para domínios', () => {
    expect(legacyDomainId.safeParse(4_294_967_295).success).toBe(true)
    expect(legacyDomainId.safeParse(2_147_483_648).success).toBe(true)
    for (const value of [0, -1, 4_294_967_296, 1.5, '1']) expect(legacyDomainId.safeParse(value).success).toBe(false)
    expect(mailboxQuery.safeParse({ domainId: 4_000_000_002, domainName: 'aroeira.test', limit: 25, after: beyondSafe }).success).toBe(true)
    expect(agentDomains.parse({ items: [{ id: 4_294_967_295, name: 'aroeira.test' }] }).items[0].id).toBe(4_294_967_295)
    expect(adminCommand.safeParse({ action: 'domain.unlink', serverId: scope.server, legacyId: 4_000_000_002, companyId: 'empresa' }).success).toBe(true)
    expect(adminCommand.safeParse({ action: 'domain.unlink', serverId: scope.server, legacyId: 4_294_967_296, companyId: 'empresa' }).success).toBe(false)
  })

  it('mantém caixas e aliases BIGINT UNSIGNED como texto decimal exato', () => {
    expect(Number(beyondSafe).toString()).not.toBe(beyondSafe)
    for (const value of ['1', beyondSafe, maxRow]) expect(resourceId.parse(value)).toBe(value)
    for (const value of ['0', '01', '-1', '18446744073709551616', '1e3', ' 1', 1, 9007199254740993n]) {
      expect(resourceId.safeParse(value).success).toBe(false)
    }
    const page = mailboxPage.parse({ items: [{ id: beyondSafe, email: 'contato@oficinas.aroeira.test', active: true }], next: maxRow })
    expect(page.items[0].id).toBe(beyondSafe)
    expect(page.next).toBe(maxRow)
    expect(mailboxPage.safeParse({ items: [{ id: 1, email: 'a@aroeira.test', active: true }], next: null }).success).toBe(false)
    expect(agentOperationReceipt.parse({ operation, status: 'applied', code: null, resourceId: maxRow }).resourceId).toBe(maxRow)
  })

  it('aceita destinos legados múltiplos e endereços até VARCHAR(320)', () => {
    const legacy = `${'a'.repeat(300)}@aroeira.test`
    const page = aliasPage.parse({ next: null, items: [
      { id: '18446744073709550003', source: 'equipe@aroeira.test', destination: 'contato@aroeira.test' },
      { id: '18446744073709550005', source: 'equipe@aroeira.test', destination: 'financeiro@aroeira.test' },
      { id: '3', source: legacy, destination: 'contato@aroeira.test' },
    ] })
    expect(page.items.map(item => item.source).filter(source => source === 'equipe@aroeira.test')).toHaveLength(2)
    expect(aliasPage.safeParse({ next: null, items: [{ id: '4', source: `${'a'.repeat(321)}`, destination: 'x@aroeira.test' }] }).success).toBe(false)
    expect(aliasMutation.safeParse({ ...scope, action: 'alias.remove', aliasId: maxRow,
      previousSource: legacy, previousDestination: 'contato@aroeira.test' }).success).toBe(true)
    expect(writeCode.safeParse('alias_multiple_destinations').success).toBe(true)
  })

  it('exige identificadores de caixa como texto nas mutações', () => {
    expect(mailboxMutation.safeParse({ ...scope, action: 'mailbox.suspend', mailboxId: beyondSafe }).success).toBe(true)
    expect(mailboxMutation.safeParse({ ...scope, action: 'mailbox.suspend', mailboxId: 9007199254740993 }).success).toBe(false)
  })
})

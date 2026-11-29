import { expect, it } from 'vitest'
import { domainOptions } from '../../apps/web/src/lib/domain-options'

it('retém chaves distintas e exibe contexto apenas para domínios homônimos', () => {
  const domains = [
    { serverId: '1', name: 'unico.test', server: 'Servidor A', company: 'Empresa A' },
    { serverId: '1', name: 'comum.test', server: 'Servidor A', company: 'Empresa A' },
    { serverId: '2', name: 'comum.test', server: 'Servidor B', company: 'Empresa A' },
  ]
  expect(domainOptions(domains, true).map(item => item.label)).toEqual([
    'unico.test', 'comum.test · Servidor A', 'comum.test · Servidor B',
  ])
  expect(domainOptions(domains, false)).toEqual([
    { key: '1/unico.test', label: 'unico.test' },
    { key: '1/comum.test', label: 'comum.test · Empresa A' },
    { key: '2/comum.test', label: 'comum.test · Empresa A (2)' },
  ])
})

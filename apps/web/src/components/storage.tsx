'use client'

import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Table, TableCell, TableHead } from './ui/table'

type Domain = { serverId: string; companyId: string; name: string; server: string; company: string }
type Reading = { id: number; email: string; diskBytes: number; logicalBytes: number; available: boolean }
type Snapshot = { sampledAt: string; complete: boolean; items: Reading[] }
const scopeKey = (domain: Domain) => domain.serverId + '/' + domain.name
const format = new Intl.NumberFormat('pt-BR', { style: 'unit', unit: 'byte', notation: 'compact' })
const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

export function Storage({ domains }: { domains: Domain[] }) {
  const [kind, setKind] = useState<'domain' | 'server' | 'company'>('domain')
  const [selection, setSelection] = useState('')
  const key = (domain: Domain) => kind === 'server' ? domain.serverId : kind === 'company' ? domain.companyId : scopeKey(domain)
  const options = new Map(domains.map(domain => [key(domain), kind === 'server' ? domain.server : kind === 'company' ? domain.company : domain.name + ' · ' + domain.server]))
  const current = options.has(selection) ? selection : options.keys().next().value
  const group = domains.filter(domain => key(domain) === current)
  const summary = useQuery({
    queryKey: ['storage', group.map(scopeKey)], enabled: group.length > 0,
    queryFn: async ({ signal }) => {
      const result: { domain: Domain; sample: Snapshot | null }[] = []
      for (let index = 0; index < Math.min(group.length, 40); index += 4) {
        const batch = await Promise.all(group.slice(index, index + 4).map(async domain => {
          const params = new URLSearchParams({ server: domain.serverId, domain: domain.name })
          const response = await fetch(`/api/storage?${params}`, { signal, cache: 'no-store' })
          return { domain, sample: response.ok ? await response.json() as Snapshot : null }
        }))
        result.push(...batch)
      }
      return result
    },
  })
  if (!domains.length) return <p>Nenhum domínio disponível para esta conta.</p>
  const records = summary.data ?? []
  const complete = records.length === group.length && records.every(record => record.sample?.complete)
  const readings = records.flatMap(record => record.sample?.items.map(item => ({ ...item, scope: record.domain })) ?? [])
  return <section className="surface">
    <div className="toolbar"><label>Agrupar por <select className="control input" value={kind} onChange={event => {
      setKind(event.target.value as typeof kind); setSelection('')
    }}><option value="domain">Domínio</option><option value="company">Empresa</option><option value="server">Servidor</option></select></label>
      <label>Escopo <select className="control input" value={current} onChange={event => setSelection(event.target.value)}>
        {[...options].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select></label>
    </div>
    {summary.isPending && <p className="notice" role="status">Consultando as últimas coletas…</p>}
    {summary.isError && <p className="notice" role="alert">Não foi possível obter o consumo.</p>}
    {summary.data && <><p className="notice">{complete ? 'Total do escopo' : 'Amostra parcial ou indisponível'}{' '}
      {readings.some(item => item.available) && <>
        Disco {format.format(readings.reduce((sum, item) => sum + item.diskBytes, 0))} ·
        Lógico {format.format(readings.reduce((sum, item) => sum + item.logicalBytes, 0))}
      </>}</p>
      <ul className="notice">{records.map(({ domain, sample }) => <li key={scopeKey(domain)}>
        {domain.name} · {domain.server} · {sample ? date.format(new Date(sample.sampledAt)) : 'Coleta indisponível'}
      </li>)}</ul>
      <Table aria-label="Consumo por caixa"><thead><tr><TableHead>Caixa postal</TableHead><TableHead>Servidor</TableHead>
        <TableHead>Disco</TableHead><TableHead>Lógico</TableHead></tr></thead>
        <tbody>{readings.map(item => <tr key={scopeKey(item.scope) + '/' + item.id}>
          <TableCell>{item.email}</TableCell><TableCell>{item.scope.server}</TableCell>
          <TableCell>{item.available ? format.format(item.diskBytes) : 'Indisponível'}</TableCell>
          <TableCell>{item.available ? format.format(item.logicalBytes) : 'Indisponível'}</TableCell>
        </tr>)}</tbody>
      </Table>
    </>}
  </section>
}

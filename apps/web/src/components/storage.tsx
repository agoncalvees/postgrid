'use client'

import { domainOptions } from '@/lib/domain-options'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Button } from './ui/button'
import { storageMessages as text } from '@/i18n/storage'
import { readFailureMessage } from '@/lib/request-feedback'
import { Empty, Failure, Loading } from './ui/state'
import { Table, TableCell, TableHead } from './ui/table'

type Domain = { serverId: string; companyId: string; name: string; server: string; company: string }
type Reading = { id: number; email: string; diskBytes: number; logicalBytes: number; available: boolean }
type Snapshot = { sampledAt: string; complete: boolean; items: Reading[] }
const scopeKey = (domain: Domain) => domain.serverId + '/' + domain.name
const format = new Intl.NumberFormat('pt-BR', { style: 'unit', unit: 'byte', notation: 'compact' })
const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

export function Storage({ domains, showServer }: { domains: Domain[]; showServer: boolean }) {
  const [kind, setKind] = useState<'domain' | 'server' | 'company'>('domain')
  const [selection, setSelection] = useState('')
  const key = (domain: Domain) => kind === 'server' ? domain.serverId : kind === 'company' ? domain.companyId : scopeKey(domain)
  const options = kind === 'domain'
    ? new Map(domainOptions(domains, showServer).map(item => [item.key, item.label]))
    : new Map(domains.map(domain => [key(domain), kind === 'server' ? domain.server : domain.company]))
  const current = options.has(selection) ? selection : options.keys().next().value
  const group = domains.filter(domain => key(domain) === current)
  const summary = useQuery({
    queryKey: ['storage', group.map(scopeKey)], enabled: group.length > 0,
    queryFn: async ({ signal }) => {
      const result: { domain: Domain; sample: Snapshot | null; failure?: string }[] = []
      for (let index = 0; index < Math.min(group.length, 40); index += 4) {
        const batch = await Promise.all(group.slice(index, index + 4).map(async domain => {
          const params = new URLSearchParams({ server: domain.serverId, domain: domain.name })
          try {
            const response = await fetch(`/api/storage?${params}`, { signal, cache: 'no-store' })
            const body = response.ok ? null : await response.clone().json().catch(() => null) as unknown
            return response.ok ? { domain, sample: await response.json() as Snapshot }
              : { domain, sample: null, failure: readFailureMessage(response.status, body) }
          } catch (cause) {
            if (signal.aborted) throw cause
            return { domain, sample: null, failure: readFailureMessage(null) }
          }
        }))
        result.push(...batch)
      }
      return result
    },
  })
  if (!domains.length) return <Empty>{text.noDomains}</Empty>
  const records = summary.data ?? []
  const complete = records.length === group.length && records.every(record => record.sample?.complete)
  const readings = records.flatMap(record => record.sample?.items.map(item => ({ ...item, scope: record.domain })) ?? [])
  const total = (field: 'diskBytes' | 'logicalBytes') => format.format(readings.reduce((sum, item) => sum + (item.available ? item[field] : 0), 0))
  const truncated = group.length > 40
  return <section className="surface" aria-label={text.title}>
    <div className="toolbar">
      <label className="select-label" htmlFor="storage-kind">{text.groupBy}</label>
      <select id="storage-kind" className="control input" value={kind} onChange={event => {
        setKind(event.target.value as typeof kind); setSelection('')
      }}><option value="domain">{text.kinds.domain}</option><option value="company">{text.kinds.company}</option>{showServer && <option value="server">{text.kinds.server}</option>}</select>
      <label className="select-label" htmlFor="storage-scope">{text.kinds[kind]}</label>
      <select id="storage-scope" className="control input" value={current} onChange={event => setSelection(event.target.value)}>
        {[...options].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>
      <Button variant="outline" disabled={summary.isFetching} onClick={() => void summary.refetch()}>{text.refresh}</Button>
    </div>
    {summary.isPending && <Loading>{text.loading}</Loading>}
    {summary.isError && <Failure message={text.failed} retry={() => void summary.refetch()} />}
    {summary.data && <>
      <div className="storage-summary" role="status">
        <div><span className="overview-label">{text.disk}</span><strong>{readings.some(item => item.available) ? total('diskBytes') : '—'}</strong></div>
        <div><span className="overview-label">{text.logical}</span><strong>{readings.some(item => item.available) ? total('logicalBytes') : '—'}</strong></div>
        <div><span className="overview-label">{text.coverage}</span><strong>{complete ? text.complete : text.partial}</strong></div>
      </div>
      {truncated && <p className="state state-warning">{text.truncated(group.length)}</p>}
      <ul className="sample-list" aria-label={text.samples}>{records.map(({ domain, sample, failure }) => <li key={scopeKey(domain)}>
        <strong>{domain.name}</strong>{showServer && <> · {domain.server}</>} · {sample
          ? <>{text.sampledAt(date.format(new Date(sample.sampledAt)))}{!sample.complete && <> · <em>{text.partialSample}</em></>}</>
          : <span className="sample-failure">{failure ?? text.unavailable}</span>}
      </li>)}</ul>
      <Table aria-label={text.table}><thead><tr><TableHead>{text.mailbox}</TableHead>{showServer && <TableHead>{text.server}</TableHead>}
        <TableHead>{text.disk}</TableHead><TableHead>{text.logical}</TableHead></tr></thead>
        <tbody>{readings.map(item => <tr key={scopeKey(item.scope) + '/' + item.id}>
          <TableCell>{item.email}</TableCell>{showServer && <TableCell>{item.scope.server}</TableCell>}
          <TableCell>{item.available ? format.format(item.diskBytes) : text.unavailableCell}</TableCell>
          <TableCell>{item.available ? format.format(item.logicalBytes) : text.unavailableCell}</TableCell>
        </tr>)}
        {!readings.length && <tr><TableCell colSpan={showServer ? 4 : 3}><Empty>{text.empty}</Empty></TableCell></tr>}</tbody>
      </Table>
    </>}
  </section>
}

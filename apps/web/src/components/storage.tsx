'use client'

import { useQuery } from '@tanstack/react-query'
import { RefreshCw01 } from '@untitledui/icons'
import { useState } from 'react'
import { Badge } from './base/badges/badges'
import { Button } from './base/buttons/button'
import { NativeSelect } from './base/select/select-native'
import { storageMessages as text } from '@/i18n/storage'
import { readFailureMessage } from '@/lib/request-feedback'
import { Empty, Failure, Loading } from './ui/state'
import { Table, TableCard } from './application/table/table'

type Domain = { serverId: string; companyId: string; name: string; server: string; company: string }
type Reading = { id: number; email: string; diskBytes: number; logicalBytes: number; available: boolean }
type Snapshot = { sampledAt: string; complete: boolean; items: Reading[] }
const scopeKey = (domain: Domain) => domain.serverId + '/' + domain.name
const byteUnits = ['B', 'kB', 'MB', 'GB', 'TB', 'PB']
const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })
function format(bytes: number) {
  const index = Math.min(Math.floor(Math.log(Math.max(bytes, 1)) / Math.log(1000)), byteUnits.length - 1)
  return `${number.format(bytes / 1000 ** index)} ${byteUnits[index]}`
}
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
  const total = (field: 'diskBytes' | 'logicalBytes') => format(readings.reduce((sum, item) => sum + (item.available ? item[field] : 0), 0))
  const hasReadings = readings.some(item => item.available)
  const truncated = group.length > 40
  return <section className="grid gap-5" aria-label={text.title}>
    <div className="flex flex-wrap items-end gap-3 rounded-xl border border-secondary bg-primary p-4 sm:p-5">
      <NativeSelect label={text.groupBy} size="sm" value={kind} className="min-w-0 sm:w-40"
        onChange={event => { setKind(event.target.value as typeof kind); setSelection('') }}
        options={Object.entries(text.kinds).map(([value, label]) => ({ value, label }))} />
      <NativeSelect label={text.scope} size="sm" value={current} className="min-w-0 sm:w-64"
        onChange={event => setSelection(event.target.value)}
        options={[...options].map(([value, label]) => ({ value, label }))} />
      <Button color="secondary" iconLeading={RefreshCw01} isDisabled={summary.isFetching} onPress={() => void summary.refetch()}>{text.refresh}</Button>
    </div>
    {summary.isPending && <Loading>{text.loading}</Loading>}
    {summary.isError && <Failure message={text.failed} retry={() => void summary.refetch()} />}
    {summary.data && <>
      <div role="status">
        <dl className="grid grid-cols-2 gap-3 md:grid-cols-3">
          <div className="min-w-0 rounded-xl border border-secondary bg-primary p-4 sm:p-5">
            <dt className="text-sm font-medium text-tertiary">{text.disk}</dt>
            <dd className="mt-1 text-display-xs font-semibold text-primary tabular-nums">{hasReadings ? total('diskBytes') : '—'}</dd>
          </div>
          <div className="min-w-0 rounded-xl border border-secondary bg-primary p-4 sm:p-5">
            <dt className="text-sm font-medium text-tertiary">{text.logical}</dt>
            <dd className="mt-1 text-display-xs font-semibold text-primary tabular-nums">{hasReadings ? total('logicalBytes') : '—'}</dd>
          </div>
          <div className="col-span-2 rounded-xl border border-secondary bg-primary p-4 sm:p-5 md:col-span-1">
            <dt className="text-sm font-medium text-tertiary">{text.coverage}</dt>
            <dd className="mt-2"><Badge type="pill-color" size="md" color={complete ? 'success' : 'warning'}>{complete ? text.complete : text.partial}</Badge></dd>
          </div>
        </dl>
      </div>
      {truncated && <p className="state state-warning rounded-lg" role="status">{text.truncated(group.length)}</p>}
      <TableCard.Root size="sm">
        <TableCard.Header title={text.table} />
        {readings.length ? <Table aria-label={text.table} className="min-w-[48rem] table-fixed">
          <Table.Header>
            <Table.Head isRowHeader>{text.mailbox}</Table.Head><Table.Head className="w-48">{text.server}</Table.Head>
            <Table.Head className="w-32">{text.disk}</Table.Head><Table.Head className="w-32">{text.logical}</Table.Head>
          </Table.Header>
          <Table.Body>{readings.map(item => <Table.Row key={scopeKey(item.scope) + '/' + item.id} id={scopeKey(item.scope) + '/' + item.id}>
            <Table.Cell className="font-medium break-all text-primary">{item.email}</Table.Cell>
            <Table.Cell className="break-words">{item.scope.server}</Table.Cell>
            <Table.Cell className="tabular-nums">{item.available ? format(item.diskBytes) : text.unavailableCell}</Table.Cell>
            <Table.Cell className="tabular-nums">{item.available ? format(item.logicalBytes) : text.unavailableCell}</Table.Cell>
          </Table.Row>)}</Table.Body>
        </Table> : <div className="p-4"><Empty>{text.empty}</Empty></div>}
      </TableCard.Root>
      <TableCard.Root size="sm">
        <TableCard.Header title={text.samples} />
        <ul className="divide-y divide-secondary text-sm text-tertiary">{records.map(({ domain, sample, failure }) => <li key={scopeKey(domain)}
          className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 break-words sm:px-5">
          <span className="min-w-0"><strong className="font-semibold text-primary">{domain.name}</strong> · {domain.server}</span>
          <span>{sample
            ? <>{text.sampledAt(date.format(new Date(sample.sampledAt)))}{!sample.complete && <> · <em>{text.partialSample}</em></>}</>
            : <span className="sample-failure">{failure ?? text.unavailable}</span>}</span>
        </li>)}</ul>
      </TableCard.Root>
    </>}
  </section>
}

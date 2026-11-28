'use client'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { mailboxPage, mailboxStatus, searchTerm } from '@postgrid/contracts'
import { ChevronLeft, ChevronRight, Plus, SearchLg } from '@untitledui/icons'
import Link from 'next/link'
import { useState, type FormEvent } from 'react'
import { messages } from '@/i18n/pt-BR'
import { mailManagement } from '@/i18n/mail-management'
import { feedback } from '@/i18n/feedback'
import { readJSON } from '@/lib/request-feedback'
import { MailboxActions, MailboxStatusBadge, OperationNotice, type OperationResult, type OperationSubject } from './mailbox-actions'
import { Empty, Failure, Loading, ReadOnlyNotice } from './ui/state'
import { Button } from './base/buttons/button'
import { Input } from './base/input/input'
import { NativeSelect } from './base/select/select-native'
import { Table, TableCard } from './application/table/table'

type Domain = { serverId: string; name: string; server: string; company?: string }
const { labels, pages, api } = messages
const count = new Intl.NumberFormat('pt-BR')

export function Mailboxes({ domains, initial, writable }: { domains: Domain[]; initial: string; writable: boolean }) {
  const queryClient = useQueryClient()
  const [creating, setCreating] = useState(false)
  const [operation, setOperation] = useState<{ result: OperationResult; subject?: OperationSubject }>()
  const [status, setStatus] = useState<'active' | 'suspended'>()
  const [scope, setScope] = useState(initial)
  const [draft, setDraft] = useState('')
  const [search, setSearch] = useState('')
  const [trail, setTrail] = useState<number[]>([])
  const [invalid, setInvalid] = useState(false)
  const [server, domain] = scope.split('/')
  const after = trail.at(-1)
  const listing = useQuery({
    queryKey: ['mailboxes', scope, search, after, status],
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ server, domain })
      if (after) params.set('after', String(after))
      if (search) params.set('search', search)
      if (status) params.set('status', status)
      return mailboxPage.parse(await readJSON(`/api/mailboxes?${params}`, signal))
    },
  })
  const data = listing.data

  function submit(event: FormEvent) {
    event.preventDefault()
    const result = searchTerm.safeParse(draft.trim())
    setInvalid(!result.success)
    if (result.success) { setTrail([]); setSearch(result.data) }
  }

  function update(receipt: OperationResult, subject = operation?.subject) {
    setOperation({ result: receipt, subject })
    setCreating(false)
    if (receipt.status === 'applied') {
      void queryClient.invalidateQueries({ queryKey: ['mailboxes'] })
      void queryClient.invalidateQueries({ queryKey: ['mailbox'] })
    }
  }

  const current = domains.find(item => `${item.serverId}/${item.name}` === scope)
  const filtered = Boolean(search || status)
  const scopeQuery = new URLSearchParams({ server, domain })
  return <>{!writable && <ReadOnlyNotice />}<section aria-label={pages.mailboxes.title}>
    <TableCard.Root size="sm">
      <div className="border-b border-secondary p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          {current && <p className="min-w-0 text-sm break-words text-tertiary">
            <strong className="block text-md font-semibold text-primary">{current.name}</strong>
            {current.server}{current.company && ` · ${current.company}`}
          </p>}
          {writable && <Button iconLeading={Plus} onPress={() => setCreating(true)}>{mailManagement.add}</Button>}
        </div>
        <form className="flex flex-wrap items-end gap-3" onSubmit={submit}>
          <NativeSelect label={labels.domain} size="sm" className="min-w-0 sm:w-56" value={scope} onChange={event => {
            const next = event.target.value
            const [server, domain] = next.split('/')
            window.history.replaceState(null, '', `?${new URLSearchParams({ server, domain })}`)
            setScope(next); setTrail([])
          }} options={domains.map(item => ({ value: `${item.serverId}/${item.name}`, label: `${item.name} · ${item.server}` }))} />
          <NativeSelect label={labels.status} size="sm" className="min-w-0 sm:w-44" value={status ?? ''} onChange={event => {
            const selection = mailboxStatus.safeParse(event.target.value)
            setStatus(selection.data); setTrail([])
          }} options={[
            { value: '', label: mailManagement.statusAll },
            { value: 'active', label: labels.active },
            { value: 'suspended', label: labels.suspended },
          ]} />
          <Input aria-label={labels.mailboxSearch} placeholder={labels.mailboxSearch} icon={SearchLg} size="sm" maxLength={80}
            className="w-full min-w-0 sm:w-56" value={draft} onChange={setDraft} />
          <Button type="submit" color="secondary">{labels.search}</Button>
          {filtered && <Button color="tertiary" onPress={() => { setDraft(''); setSearch(''); setStatus(undefined); setTrail([]); setInvalid(false) }}>{mailManagement.clearFilters}</Button>}
        </form>
      </div>
    {operation && <OperationNotice key={operation.result.operation} value={operation.result} subject={operation.subject} update={update} />}
    {creating && <MailboxActions mode={{ action: 'mailbox.create' }} scope={{ server, domain }} writable={writable} close={() => setCreating(false)} done={update} />}
    {invalid && <Failure message={api.invalid} />}
    {listing.isPending && <Loading>{labels.loading}</Loading>}
    {listing.isError && <Failure message={listing.error.message} retry={() => void listing.refetch()} />}
    {data && <>
      {data.items.length ? <Table aria-label={pages.mailboxes.title} className="table-fixed">
        <Table.Header><Table.Head isRowHeader>{labels.email}</Table.Head><Table.Head className="w-28 sm:w-40">{labels.status}</Table.Head></Table.Header>
        <Table.Body items={data.items}>{item => <Table.Row>
          <Table.Cell><Link href={`/caixas-postais/${item.id}?${scopeQuery}`} prefetch={false}
            className="rounded-sm font-semibold break-all text-brand-secondary hover:underline focus-visible:outline-2 focus-visible:outline-offset-4">{item.email}</Link></Table.Cell>
          <Table.Cell><MailboxStatusBadge active={item.active} /></Table.Cell>
        </Table.Row>}</Table.Body>
      </Table> : <div className="p-4"><Empty>{filtered ? feedback.emptyFilter : mailManagement.emptyDomain}</Empty></div>}
      <div className="table-footer border-t border-secondary text-sm text-tertiary"><span aria-live="polite">{mailManagement.pageRows(count.format(data.items.length), trail.length + 1)}</span><div className="pagination">
        <Button color="secondary" isDisabled={!trail.length} iconLeading={ChevronLeft} onPress={() => setTrail(previous => previous.slice(0, -1))}>{labels.previous}</Button>
        <Button color="secondary" isDisabled={data.next === null} iconTrailing={ChevronRight} onPress={() => {
          if (data.next !== null) setTrail([...trail, data.next])
        }}>{labels.next}</Button>
      </div></div>
    </>}
    </TableCard.Root>
  </section></>
}

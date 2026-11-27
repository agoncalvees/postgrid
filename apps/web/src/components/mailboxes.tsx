'use client'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { mailboxPage, mailboxStatus, searchTerm } from '@postgrid/contracts'
import { ChevronLeft, ChevronRight, Search } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { messages } from '@/i18n/pt-BR'
import { mailManagement } from '@/i18n/mail-management'
import { MailboxActions, OperationNotice, type MailboxDialog, type OperationResult } from './mailbox-actions'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Table, TableCell, TableHead } from './ui/table'

type Domain = { serverId: string; name: string; server: string }
const { labels, pages, api } = messages

export function Mailboxes({ domains, initial, writable }: { domains: Domain[]; initial: string; writable: boolean }) {
  const queryClient = useQueryClient()
  const [mode, setMode] = useState<MailboxDialog>()
  const [operation, setOperation] = useState<OperationResult>()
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
      const response = await fetch(`/api/mailboxes?${params}`, { signal, cache: 'no-store' })
      if (!response.ok) {
        const errors = new Map([[401, api.session], [404, api.missing], [429, api.rate]])
        throw new Error(errors.get(response.status) ?? api.unavailable)
      }
      return mailboxPage.parse(await response.json())
    },
  })
  const data = listing.data

  function submit(event: FormEvent) {
    event.preventDefault()
    const result = searchTerm.safeParse(draft.trim())
    setInvalid(!result.success)
    if (result.success) { setTrail([]); setSearch(result.data) }
  }

  function update(receipt: OperationResult) {
    setOperation(receipt)
    setMode(undefined)
    if (receipt.status === 'applied') {
      void queryClient.invalidateQueries({ queryKey: ['mailboxes'] })
      void queryClient.invalidateQueries({ queryKey: ['mailbox'] })
    }
  }

  return <section className="surface" aria-label={pages.mailboxes.title}>
    <form className="toolbar mailbox-toolbar" onSubmit={submit}>
      <label className="select-label" htmlFor="mailbox-domain">{labels.domain}</label>
      <select id="mailbox-domain" className="control input" value={scope} onChange={event => {
        setScope(event.target.value); setTrail([])
      }}>{domains.map(item => {
        const key = `${item.serverId}/${item.name}`
        return <option key={key} value={key}>{item.name} · {item.server}</option>
      })}</select>
      <select aria-label={labels.status} className="control input" value={status ?? ''} onChange={event => {
        const selection = mailboxStatus.safeParse(event.target.value)
        setStatus(selection.data); setTrail([])
      }}>
        <option value="">{mailManagement.statusAll}</option>
        <option value="active">{labels.active}</option><option value="suspended">{labels.suspended}</option>
      </select>
      <label className="search"><Search size={16} aria-hidden="true" />
        <Input aria-label={labels.mailboxSearch} placeholder={labels.mailboxSearch} maxLength={80}
          value={draft} onChange={event => setDraft(event.target.value)} />
      </label>
      <Button type="submit" variant="outline">{labels.search}</Button>
      {writable && <Button onClick={() => setMode({ action: 'mailbox.create' })}>{mailManagement.add}</Button>}
    </form>
    {operation && <OperationNotice key={operation.operation} value={operation} update={update} />}
    {mode && <MailboxActions mode={mode} scope={{ server, domain }} writable={writable} close={() => setMode(undefined)} done={update} />}
    {invalid && <p className="notice" role="alert">{api.invalid}</p>}
    {listing.isPending && <p className="notice" role="status">{labels.loading}</p>}
    {listing.isError && <div className="notice" role="alert">{listing.error.message}
      <Button variant="outline" onClick={() => void listing.refetch()}>{messages.failure.retry}</Button>
    </div>}
    {data && <>
      <Table aria-label={pages.mailboxes.title}>
        <thead><tr><TableHead>{labels.email}</TableHead><TableHead>{labels.status}</TableHead></tr></thead>
        <tbody>{data.items.map(item => <tr key={item.id}>
          <TableCell><button type="button" className="table-link mail-address" onClick={() => setMode({ action: 'detail', id: item.id })}>{item.email}</button></TableCell>
          <TableCell><span className="status" data-active={item.active}><span aria-hidden="true" />{item.active ? labels.active : labels.suspended}</span></TableCell>
        </tr>)}
          {!data.items.length && <tr><TableCell colSpan={2}>{labels.empty}</TableCell></tr>}
        </tbody>
      </Table>
      <div className="table-footer"><span>{labels.rows} · {data.items.length}</span><div className="pagination">
        <Button variant="outline" disabled={!trail.length} onClick={() => setTrail(previous => previous.slice(0, -1))}><ChevronLeft size={15} />{labels.previous}</Button>
        <Button variant="outline" disabled={data.next === null} onClick={() => {
          if (data.next !== null) setTrail([...trail, data.next])
        }}>{labels.next}<ChevronRight size={15} /></Button>
      </div></div>
    </>}
  </section>
}

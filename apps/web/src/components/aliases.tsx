'use client'

import { domainOptions } from '@/lib/domain-options'
import { useQuery } from '@tanstack/react-query'
import { aliasMutation, aliasPage, searchTerm, type aliasItem } from '@postgrid/contracts'
import { ChevronLeft, ChevronRight, Search } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import type { z } from 'zod'
import { aliasMessages as text } from '@/i18n/aliases'
import { feedback } from '@/i18n/feedback'
import { messages } from '@/i18n/pt-BR'
import { readJSON } from '@/lib/request-feedback'
import { OperationNotice, submitMailAction, type OperationResult, type OperationSubject } from './mailbox-actions'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Empty, Failure, Loading, ReadOnlyNotice } from './ui/state'
import { Table, TableCell, TableHead } from './ui/table'

type Choice = { serverId: string; name: string; server: string; company?: string }
type Item = z.output<typeof aliasItem>
type Editor = { action: 'alias.create' } | { action: 'alias.update' | 'alias.remove'; item: Item }
const key = (item: Choice) => `${item.serverId}/${item.name}`
const { labels } = messages
const count = new Intl.NumberFormat('pt-BR')

export function Aliases({ domains, writable, initial, showServer }: { domains: Choice[]; writable: boolean; initial?: string; showServer: boolean }) {
  const [scope, setScope] = useState(initial && domains.some(item => key(item) === initial) ? initial : domains[0] ? key(domains[0]) : '')
  const [trail, setTrail] = useState<string[]>([])
  const [draft, setDraft] = useState('')
  const [search, setSearch] = useState('')
  const [invalidSearch, setInvalidSearch] = useState(false)
  const [editor, setEditor] = useState<Editor>()
  const [receipt, setReceipt] = useState<{ result: OperationResult; subject?: OperationSubject }>()
  const [busy, setBusy] = useState(false)
  const [invalid, setInvalid] = useState(false)
  const running = useRef(false)
  const [server, domain] = scope.split('/')
  const after = trail.at(-1)
  const listing = useQuery({
    queryKey: ['aliases', scope, search, after], enabled: Boolean(scope),
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ server, domain })
      if (after) params.set('after', String(after))
      if (search) params.set('search', search)
      return aliasPage.parse(await readJSON(`/api/aliases?${params}`, signal))
    },
  })

  function update(result: OperationResult, subject = receipt?.subject) {
    setReceipt({ result, subject })
    if (result.status === 'applied') void listing.refetch()
  }

  function open(next: Editor) {
    setInvalid(false)
    setEditor(next)
  }

  function find(event: FormEvent) {
    event.preventDefault()
    const result = searchTerm.safeParse(draft.trim())
    setInvalidSearch(!result.success)
    if (result.success) { setTrail([]); setSearch(result.data) }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (running.current || !editor || !writable) return
    const form = new FormData(event.currentTarget)
    const baseline = 'item' in editor ? {
      aliasId: editor.item.id, previousSource: editor.item.source, previousDestination: editor.item.destination,
    } : {}
    const fields = editor.action !== 'alias.remove' ? { source: form.get('source'), destination: form.get('destination') } : {}
    const parsed = aliasMutation.safeParse({ action: editor.action, operation: crypto.randomUUID(), server, domain, ...baseline, ...fields })
    if (!parsed.success) { setInvalid(true); return }
    const target = 'item' in editor && editor.action === 'alias.remove' ? editor.item.source : `${String(form.get('source'))}@${domain}`
    running.current = true
    setBusy(true)
    try { update(await submitMailAction(parsed.data, '/api/aliases'), { action: editor.action, target }); setEditor(undefined) }
    finally { running.current = false; setBusy(false) }
  }

  if (!scope) return <Empty>{labels.noDomains}</Empty>
  const data = listing.data
  const columns = writable ? 3 : 2
  // A legacy source may map to several destinations (one row each). The agent
  // refuses to edit such rows; the panel shows them and offers removal only.
  const sources = new Map<string, number>()
  for (const item of data?.items ?? []) sources.set(item.source, (sources.get(item.source) ?? 0) + 1)
  const grouped = (item: Item) => (sources.get(item.source) ?? 0) > 1
  return <>{!writable && <ReadOnlyNotice />}<section className="surface" aria-label={text.title}>
    <form className="toolbar mailbox-toolbar" onSubmit={find}>
      <label className="select-label" htmlFor="alias-scope">{labels.domain}</label>
      <select id="alias-scope" className="control input" disabled={busy} value={scope} onChange={event => {
        setScope(event.target.value); setTrail([]); setEditor(undefined); setReceipt(undefined)
      }}>{domainOptions(domains, showServer).map(item => <option key={item.key} value={item.key}>{item.label}</option>)}</select>
      <label className="search"><Search size={16} aria-hidden="true" />
        <Input aria-label={text.search} placeholder={text.search} maxLength={80} value={draft} onChange={event => setDraft(event.target.value)} />
      </label>
      <Button type="submit" variant="outline">{labels.search}</Button>
      {search && <Button variant="ghost" onClick={() => { setDraft(''); setSearch(''); setTrail([]); setInvalidSearch(false) }}>{text.clear}</Button>}
      {writable && <Button disabled={busy} onClick={() => open({ action: 'alias.create' })}>{text.create}</Button>}
    </form>
    {receipt && <OperationNotice key={receipt.result.operation} value={receipt.result} subject={receipt.subject} update={update} />}
    {invalidSearch && <Failure message={messages.api.invalid} />}
    {editor && <form key={editor.action + ('item' in editor ? editor.item.id : '')} className="editor-panel field-stack"
      aria-labelledby="alias-editor-title" onSubmit={event => void submit(event)}>
      <h2 id="alias-editor-title">{editor.action === 'alias.remove' ? text.removeTitle(editor.item.source)
        : editor.action === 'alias.update' ? text.editTitle(editor.item.source) : text.createTitle(domain)}</h2>
      {editor.action === 'alias.remove' ? <p>{text.removeEffect(editor.item.destination)}</p> : <>
        <label>{text.source}<span className="address-field"><Input name="source" autoFocus required maxLength={64} autoComplete="off" spellCheck={false}
          defaultValue={'item' in editor ? editor.item.source.split('@')[0] : ''} /><span>@{domain}</span></span></label>
        <label>{text.destination}<span className="address-field"><Input name="destination" required maxLength={64} autoComplete="off" spellCheck={false}
          aria-describedby="alias-destination-hint"
          defaultValue={'item' in editor ? editor.item.destination.split('@')[0] : ''} /><span>@{domain}</span></span>
          <small id="alias-destination-hint">{text.destinationHint}</small></label>
      </>}
      {invalid && <p className="form-error" role="alert">{text.invalid}</p>}
      <div className="mail-actions"><Button type="submit" disabled={busy}>{busy ? text.sending : text.confirm[editor.action]}</Button>
        <Button variant="outline" disabled={busy} onClick={() => setEditor(undefined)}>{text.cancel}</Button></div>
    </form>}
    {listing.isPending && <Loading>{text.loading}</Loading>}
    {listing.isError && <Failure message={listing.error.message} retry={() => void listing.refetch()} />}
    {data && <>
      <Table aria-label={text.title}><thead><tr><TableHead>{text.source}</TableHead><TableHead>{text.destination}</TableHead>
        {writable && <TableHead>{text.actions}</TableHead>}</tr></thead>
        <tbody>{data.items.map(item => <tr key={item.id}><TableCell>{item.source}
          {grouped(item) && <small className="block" title={text.multipleDestinationsHint}>{text.multipleDestinations}</small>}</TableCell>
          <TableCell>{item.destination}</TableCell>
          {writable && <TableCell><div className="mail-actions">
            {!grouped(item) && <Button variant="ghost" disabled={busy} aria-label={text.editTitle(item.source)} onClick={() => open({ action: 'alias.update', item })}>{text.edit}</Button>}
            <Button variant="ghost" disabled={busy} aria-label={text.removeTitle(item.source)} onClick={() => open({ action: 'alias.remove', item })}>{text.remove}</Button>
          </div></TableCell>}</tr>)}
          {!data.items.length && <tr><TableCell colSpan={columns}><Empty>{search ? feedback.emptyFilter : text.empty}</Empty></TableCell></tr>}
        </tbody>
      </Table>
      <div className="table-footer"><span aria-live="polite">{text.pageRows(count.format(data.items.length), trail.length + 1)}</span>
        <div className="pagination">
          <Button variant="outline" disabled={!trail.length} onClick={() => setTrail(trail.slice(0, -1))}><ChevronLeft size={15} aria-hidden="true" />{labels.previous}</Button>
          <Button variant="outline" disabled={data.next === null} onClick={() => {
            if (data.next !== null) setTrail([...trail, data.next])
          }}>{labels.next}<ChevronRight size={15} aria-hidden="true" /></Button>
        </div></div>
    </>}
  </section></>
}

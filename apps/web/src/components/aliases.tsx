'use client'

import { useQuery } from '@tanstack/react-query'
import { aliasMutation, aliasPage, searchTerm, type aliasItem } from '@postgrid/contracts'
import { ChevronLeft, ChevronRight, Plus, SearchLg } from '@untitledui/icons'
import { useRef, useState, type FormEvent } from 'react'
import type { z } from 'zod'
import { aliasMessages as text } from '@/i18n/aliases'
import { feedback } from '@/i18n/feedback'
import { messages } from '@/i18n/pt-BR'
import { readJSON } from '@/lib/request-feedback'
import { OperationNotice, submitMailAction, type OperationResult, type OperationSubject } from './mailbox-actions'
import { Button } from './base/buttons/button'
import { Input } from './base/input/input'
import { NativeSelect } from './base/select/select-native'
import { Empty, Failure, Loading, ReadOnlyNotice } from './ui/state'
import { Table, TableCard } from './application/table/table'

type Choice = { serverId: string; name: string; server: string; company?: string }
type Item = z.output<typeof aliasItem>
type Editor = { action: 'alias.create' } | { action: 'alias.update' | 'alias.remove'; item: Item }
const key = (item: Choice) => `${item.serverId}/${item.name}`
const { labels } = messages
const count = new Intl.NumberFormat('pt-BR')

export function Aliases({ domains, writable, initial }: { domains: Choice[]; writable: boolean; initial?: string }) {
  const [scope, setScope] = useState(initial && domains.some(item => key(item) === initial) ? initial : domains[0] ? key(domains[0]) : '')
  const [trail, setTrail] = useState<number[]>([])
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
  const current = domains.find(item => key(item) === scope)
  const data = listing.data
  return <>{!writable && <ReadOnlyNotice />}<section aria-label={text.title}>
    <TableCard.Root size="sm">
      <div className="border-b border-secondary p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          {current && <p className="min-w-0 text-sm break-words text-tertiary">
            <strong className="block text-md font-semibold text-primary">{current.name}</strong>
            {current.server}{current.company && ` · ${current.company}`}
          </p>}
          {writable && <Button isDisabled={busy} iconLeading={Plus} onPress={() => open({ action: 'alias.create' })}>{text.create}</Button>}
        </div>
        <form className="flex flex-wrap items-end gap-3" onSubmit={find}>
          <NativeSelect label={labels.domain} size="sm" className="min-w-0 sm:w-56" disabled={busy} value={scope} onChange={event => {
            setScope(event.target.value); setTrail([]); setEditor(undefined); setReceipt(undefined)
          }} options={domains.map(item => ({ value: key(item), label: `${item.name} · ${item.server}` }))} />
          <Input aria-label={text.search} placeholder={text.search} icon={SearchLg} size="sm" maxLength={80}
            className="w-full min-w-0 sm:w-64" value={draft} onChange={setDraft} />
          <Button type="submit" color="secondary">{labels.search}</Button>
          {search && <Button color="tertiary" onPress={() => { setDraft(''); setSearch(''); setTrail([]); setInvalidSearch(false) }}>{text.clear}</Button>}
        </form>
      </div>
    {receipt && <OperationNotice key={receipt.result.operation} value={receipt.result} subject={receipt.subject} update={update} />}
    {invalidSearch && <Failure message={messages.api.invalid} />}
    {editor && <form key={editor.action + ('item' in editor ? editor.item.id : '')} className="grid gap-4 border-b border-secondary bg-secondary p-4 sm:p-5"
      aria-labelledby="alias-editor-title" onSubmit={event => void submit(event)}>
      <h2 id="alias-editor-title" className="font-semibold break-all text-primary">{editor.action === 'alias.remove' ? text.removeTitle(editor.item.source)
        : editor.action === 'alias.update' ? text.editTitle(editor.item.source) : text.createTitle(domain)}</h2>
      {editor.action === 'alias.remove' ? <p className="text-sm break-words text-tertiary">{text.removeEffect(editor.item.destination)}</p> : <>
        <Input label={text.source} name="source" autoFocus isRequired maxLength={64} autoComplete="off" spellCheck="false"
          className="max-w-sm" hint={`@${domain}`} defaultValue={'item' in editor ? editor.item.source.split('@')[0] : ''} />
        <Input label={text.destination} name="destination" isRequired maxLength={64} autoComplete="off" spellCheck="false"
          className="max-w-sm" hint={`@${domain} · ${text.destinationHint}`}
          defaultValue={'item' in editor ? editor.item.destination.split('@')[0] : ''} />
      </>}
      {invalid && <p className="form-error" role="alert">{text.invalid}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" color={editor.action === 'alias.remove' ? 'primary-destructive' : 'primary'} isDisabled={busy}>
          {busy ? text.sending : text.confirm[editor.action]}
        </Button>
        <Button color="secondary" isDisabled={busy} onPress={() => setEditor(undefined)}>{text.cancel}</Button>
      </div>
    </form>}
    {listing.isPending && <Loading>{text.loading}</Loading>}
    {listing.isError && <Failure message={listing.error.message} retry={() => void listing.refetch()} />}
    {data && <>
      {data.items.length ? <Table aria-label={text.title} className="table-fixed">
        <Table.Header>
          <Table.Head isRowHeader>{text.source}</Table.Head><Table.Head>{text.destination}</Table.Head>
          {writable && <Table.Head className="w-26 sm:w-44">{text.actions}</Table.Head>}
        </Table.Header>
        <Table.Body items={data.items}>{item => <Table.Row>
          <Table.Cell className="px-3 font-medium break-all text-primary sm:px-5">{item.source}</Table.Cell>
          <Table.Cell className="px-3 break-all sm:px-5">{item.destination}</Table.Cell>
          {writable && <Table.Cell className="px-2 sm:px-5"><div className="flex flex-wrap">
            <Button color="tertiary" isDisabled={busy} aria-label={text.editTitle(item.source)} onPress={() => open({ action: 'alias.update', item })}>{text.edit}</Button>
            <Button color="tertiary-destructive" isDisabled={busy} aria-label={text.removeTitle(item.source)} onPress={() => open({ action: 'alias.remove', item })}>{text.remove}</Button>
          </div></Table.Cell>}
        </Table.Row>}</Table.Body>
      </Table> : <div className="p-4"><Empty>{search ? feedback.emptyFilter : text.empty}</Empty></div>}
      <div className="table-footer border-t border-secondary text-sm text-tertiary"><span aria-live="polite">{text.pageRows(count.format(data.items.length), trail.length + 1)}</span>
        <div className="pagination">
          <Button color="secondary" isDisabled={!trail.length} iconLeading={ChevronLeft} onPress={() => setTrail(trail.slice(0, -1))}>{labels.previous}</Button>
          <Button color="secondary" isDisabled={data.next === null} iconTrailing={ChevronRight} onPress={() => {
            if (data.next !== null) setTrail([...trail, data.next])
          }}>{labels.next}</Button>
        </div></div>
    </>}
    </TableCard.Root>
  </section></>
}

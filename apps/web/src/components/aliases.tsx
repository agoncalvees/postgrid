'use client'

import { useQuery } from '@tanstack/react-query'
import { aliasMutation, aliasPage, type aliasItem } from '@postgrid/contracts'
import { useRef, useState, type FormEvent } from 'react'
import type { z } from 'zod'
import { messages } from '@/i18n/pt-BR'
import { OperationNotice, submitMailAction, type OperationResult } from './mailbox-actions'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Table, TableCell, TableHead } from './ui/table'

type Choice = { serverId: string; name: string; server: string }
type Item = z.output<typeof aliasItem>
type Editor = { action: 'alias.create' } | { action: 'alias.update' | 'alias.remove'; item: Item }
const key = (item: Choice) => `${item.serverId}/${item.name}`

export function Aliases({ domains, writable }: { domains: Choice[]; writable: boolean }) {
  const [scope, setScope] = useState(domains[0] ? key(domains[0]) : '')
  const [trail, setTrail] = useState<number[]>([])
  const [editor, setEditor] = useState<Editor>()
  const [receipt, setReceipt] = useState<OperationResult>()
  const [busy, setBusy] = useState(false)
  const [invalid, setInvalid] = useState(false)
  const running = useRef(false)
  const [server, domain] = scope.split('/')
  const after = trail.at(-1)
  const listing = useQuery({
    queryKey: ['aliases', scope, after], enabled: Boolean(scope),
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ server, domain })
      if (after) params.set('after', String(after))
      const response = await fetch(`/api/aliases?${params}`, { signal, cache: 'no-store' })
      if (!response.ok) throw new Error(messages.api.unavailable)
      return aliasPage.parse(await response.json())
    },
  })

  function update(result: OperationResult) {
    setReceipt(result)
    if (result.status === 'applied') void listing.refetch()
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
    running.current = true
    setBusy(true)
    try { update(await submitMailAction(parsed.data, '/api/aliases')); setEditor(undefined) }
    finally { running.current = false; setBusy(false) }
  }

  if (!scope) return <p>{messages.labels.noDomains}</p>
  return <section className="surface">
    <div className="toolbar">
      <label htmlFor="alias-scope">{messages.labels.domain}</label>
      <select id="alias-scope" className="control input" disabled={busy} value={scope} onChange={event => {
        setScope(event.target.value); setTrail([]); setEditor(undefined)
      }}>{domains.map(item => <option key={key(item)} value={key(item)}>{item.name} · {item.server}</option>)}</select>
      {writable && <Button onClick={() => { setEditor({ action: 'alias.create' }); setInvalid(false) }}>Criar alias</Button>}
    </div>
    {receipt && <OperationNotice key={receipt.operation} value={receipt} update={update} />}
    {editor && <form key={editor.action + ('item' in editor ? editor.item.id : '')} className="notice field-stack" onSubmit={event => void submit(event)}>
      <strong>{editor.action === 'alias.remove' ? `Remover ${editor.item.source}?` : `Endereços em @${domain}`}</strong>
      {editor.action !== 'alias.remove' && <>
        <label>Origem<Input name="source" required maxLength={64} defaultValue={'item' in editor ? editor.item.source.split('@')[0] : ''} /></label>
        <label>Destino<Input name="destination" required maxLength={64} defaultValue={'item' in editor ? editor.item.destination.split('@')[0] : ''} /></label>
      </>}
      {invalid && <p role="alert">Revise os endereços informados.</p>}
      <div className="mail-actions"><Button type="submit" disabled={busy}>Confirmar</Button>
        <Button variant="outline" disabled={busy} onClick={() => setEditor(undefined)}>Cancelar</Button></div>
    </form>}
    {listing.isPending && <p className="notice" role="status">Consultando aliases…</p>}
    {listing.isError && <p className="notice" role="alert">{messages.api.unavailable}</p>}
    {listing.data && <>
      <Table aria-label="Aliases"><thead><tr><TableHead>Origem</TableHead><TableHead>Destino</TableHead>{writable && <TableHead>Ações</TableHead>}</tr></thead>
        <tbody>{listing.data.items.map(item => <tr key={item.id}><TableCell>{item.source}</TableCell><TableCell>{item.destination}</TableCell>
          {writable && <TableCell><div className="mail-actions">
            <Button variant="ghost" disabled={busy} onClick={() => { setInvalid(false); setEditor({ action: 'alias.update', item }) }}>Editar</Button>
            <Button variant="ghost" disabled={busy} onClick={() => { setInvalid(false); setEditor({ action: 'alias.remove', item }) }}>Remover</Button>
          </div></TableCell>}</tr>)}
          {!listing.data.items.length && <tr><TableCell colSpan={writable ? 3 : 2}>{messages.labels.empty}</TableCell></tr>}
        </tbody>
      </Table>
      <div className="table-footer"><Button variant="outline" disabled={!trail.length} onClick={() => setTrail(trail.slice(0, -1))}>Anterior</Button>
        <Button variant="outline" disabled={listing.data.next === null} onClick={() => {
          const next = listing.data.next
          if (next !== null) setTrail([...trail, next])
        }}>Próxima</Button></div>
    </>}
  </section>
}

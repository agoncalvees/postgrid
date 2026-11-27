'use client'
import { useQuery } from '@tanstack/react-query'
import { localPart, mailboxItem, mailPassword, panelOperationReceipt, type mailboxMutation, type mailMutation } from '@postgrid/contracts'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { z } from 'zod'
import { mailManagement as text } from '@/i18n/mail-management'
import { messages } from '@/i18n/pt-BR'
import { Button } from './ui/button'
import { Input } from './ui/input'

type InputData = z.output<typeof mailboxMutation>
export type OperationResult = z.output<typeof panelOperationReceipt>
export type MailboxDialog = { action: 'mailbox.create' } | { action: 'detail'; id: number }

export async function submitMailAction(input: z.output<typeof mailMutation>, endpoint = '/api/mailboxes'): Promise<OperationResult> {
  try {
    const response = await fetch(endpoint, { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input), cache: 'no-store' })
    if ([400, 401, 403, 404, 429].includes(response.status)) {
      return { operation: input.operation, status: 'rejected', code: 'agent_rejected', resourceId: null }
    }
    if (response.ok) {
      const receipt = panelOperationReceipt.parse(await response.json())
      if (receipt.operation === input.operation) return receipt
    }
  } catch {
    // A lost response can follow a committed transaction.
  }
  return { operation: input.operation, status: 'indeterminate', code: null, resourceId: null }
}

export function generateMailboxPassword() {
  return Array.from(crypto.getRandomValues(new Uint8Array(24)), value => value.toString(16).padStart(2, '0')).join('')
}

export function OperationNotice({ value, update }: { value: OperationResult; update: (result: OperationResult) => void }) {
  const [busy, setBusy] = useState(false)
  const unresolved = value.status === 'pending' || value.status === 'indeterminate'
  async function check() {
    setBusy(true)
    try {
      const response = await fetch(`/api/mail-operations?${new URLSearchParams({ operation: value.operation })}`, { cache: 'no-store' })
      if (response.ok) update(panelOperationReceipt.parse(await response.json()))
    } catch {
      // Keep the original operation reference available.
    } finally { setBusy(false) }
  }

  return <div className="notice operation-notice" role="status">
    <span>{unresolved ? text.unknown : value.code ? text.rejected[value.code] : text.complete}</span>
    {unresolved && <p><code>{value.operation}</code> <Button variant="outline" disabled={busy} onClick={() => void check()}>{text.getReceipt}</Button></p>}
  </div>
}

export function MailboxActions({ mode, scope, writable, close, done }: {
  mode: MailboxDialog; scope: { server: string; domain: string }; writable: boolean
  close: () => void; done: (receipt: OperationResult) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const running = useRef(false)
  const [action, setAction] = useState<InputData['action'] | null>(mode.action === 'detail' ? null : mode.action)
  const [local, setLocal] = useState('')
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  const itemId = mode.action === 'detail' ? mode.id : undefined

  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])

  const details = useQuery({
    queryKey: ['mailbox', scope.server, scope.domain, itemId],
    enabled: itemId !== undefined,
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ ...scope, mailboxId: String(itemId) })
      const response = await fetch(`/api/mailboxes?${params}`, { signal, cache: 'no-store' })
      if (!response.ok) throw new Error(messages.api.unavailable)
      return mailboxItem.parse(await response.json())
    },
  })

  const passwordNeeded = action === 'mailbox.create' || action === 'mailbox.password'
  function pick(next: InputData['action']) {
    setPassword(''); setVisible(false); setError(false); setAction(next)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!writable || !action || running.current) return
    if (action === 'mailbox.create' && (!localPart.safeParse(local).success || `${local}@${scope.domain}`.length > 254) ||
        passwordNeeded && !mailPassword.safeParse(password).success) {
      setError(true)
      return
    }
    const base = { ...scope, operation: crypto.randomUUID() }
    const input: InputData | null = action === 'mailbox.create' ? { ...base, action, local, password }
      : !itemId ? null : action === 'mailbox.password' ? { ...base, action, mailboxId: itemId, password }
      : { ...base, action, mailboxId: itemId }
    if (!input) return
    running.current = true
    setBusy(true)
    setError(false)
    setPassword('')
    done(await submitMailAction(input))
  }

  const title = {
    'mailbox.create': text.add, 'mailbox.password': text.reset, 'mailbox.suspend': text.suspend,
    'mailbox.reactivate': text.reactivate,
  }
  return <dialog ref={dialog} className="mail-dialog" aria-labelledby="mail-action-title" onCancel={event => {
    event.preventDefault()
    if (!running.current) close()
  }}>
    <h2 id="mail-action-title">{action ? title[action] : text.details}</h2>
    {mode.action === 'detail' && (details.isPending ? <p role="status">{text.loading}</p>
      : details.isError ? <p role="alert">{messages.api.unavailable}</p>
      : <dl className="mail-detail">
        <div><dt>{messages.labels.email}</dt><dd>{details.data.email}</dd></div>
        <div><dt>{messages.labels.status}</dt><dd>{details.data.active ? messages.labels.active : messages.labels.suspended}</dd></div>
      </dl>)}
    {!action && details.data && writable && <div className="mail-actions">
      <Button variant="outline" onClick={() => pick('mailbox.password')}>{text.reset}</Button>
      <Button variant="outline" onClick={() => pick(details.data.active ? 'mailbox.suspend' : 'mailbox.reactivate')}>
        {details.data.active ? text.suspend : text.reactivate}
      </Button>
    </div>}
    {action && <form className="field-stack" onSubmit={event => void submit(event)}>
      {action === 'mailbox.create' && <label>{text.emailLocal}
        <Input autoComplete="off" autoCapitalize="none" required maxLength={64} value={local}
          onChange={event => setLocal(event.target.value)} />
        <small>@{scope.domain}</small>
      </label>}
      {passwordNeeded && <>
        <label>{text.newPassword}
          <Input type={visible ? 'text' : 'password'} autoComplete="new-password"
            aria-describedby="mail-password-hint" required maxLength={72}
            value={password} onChange={event => setPassword(event.target.value)} />
        </label>
        <p id="mail-password-hint">{text.passwordHint}</p>
        <div className="mail-actions">
          <Button variant="outline" onClick={() => { setPassword(generateMailboxPassword()); setVisible(true) }}>{text.generate}</Button>
          <Button variant="ghost" onClick={() => setVisible(previous => !previous)}>{visible ? text.hide : text.show}</Button>
        </div>
      </>}
      {action === 'mailbox.suspend' && <p>{text.suspension}</p>}
      {error && <p className="form-error" role="alert">{text.invalid}</p>}
      <Button type="submit" disabled={busy}>{text.confirm}</Button>
    </form>}
    <Button variant="ghost" disabled={busy} onClick={close}>{text.close}</Button>
  </dialog>
}

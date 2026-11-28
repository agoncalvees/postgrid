'use client'
import { useQuery } from '@tanstack/react-query'
import { localPart, mailboxItem, mailPassword, panelOperationReceipt, type mailboxMutation, type mailMutation } from '@postgrid/contracts'
import { AlertTriangle, CheckCircle2 } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { z } from 'zod'
import { mailManagement as text } from '@/i18n/mail-management'
import { Failure, Loading, ReadOnlyNotice } from './ui/state'
import { feedback } from '@/i18n/feedback'
import { messages } from '@/i18n/pt-BR'
import { mailWriteFailure, readJSON, type MailFailure } from '@/lib/request-feedback'
import { Button } from './ui/button'
import { Input } from './ui/input'

type InputData = z.output<typeof mailboxMutation>
type Receipt = z.output<typeof panelOperationReceipt>
type MailAction = z.output<typeof mailMutation>['action']
export type OperationResult = Receipt | { operation: string; status: 'failed'; code: null; reason: MailFailure; resourceId: null }
export type OperationSubject = { action: MailAction; target: string }
export type MailboxDialog = { action: 'mailbox.create' } | { action: 'detail'; id: number }

export async function submitMailAction(input: z.output<typeof mailMutation>, endpoint = '/api/mailboxes'): Promise<OperationResult> {
  try {
    const response = await fetch(endpoint, { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input), cache: 'no-store' })
    const body = await response.clone().json().catch(() => null) as unknown
    const reason = mailWriteFailure(response.status, body)
    if (reason) return { operation: input.operation, status: 'failed', code: null, reason, resourceId: null }
    if (response.ok) {
      const receipt = panelOperationReceipt.parse(body)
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

function noticeText(value: OperationResult, subject?: OperationSubject) {
  if (value.status === 'failed') return feedback.write[value.reason]
  if (value.status === 'rejected') return value.code ? text.rejected[value.code] : text.rejected.agent_rejected
  if (value.status === 'indeterminate' && value.code === 'agent_unavailable') return text.agentUnavailable
  if (value.status !== 'applied') return text.unknown
  return subject ? `${text.applied[subject.action]}: ${subject.target}.` : text.complete
}

export function OperationNotice({ value, subject, update }: {
  value: OperationResult; subject?: OperationSubject; update: (result: OperationResult) => void
}) {
  const [busy, setBusy] = useState(false)
  const [lookup, setLookup] = useState<string>()
  const checkable = value.status === 'pending' || value.status === 'indeterminate' || value.status === 'failed' && ['conflict', 'agent'].includes(value.reason)
  const tone = value.status === 'applied' ? 'success' : value.status === 'pending' || value.status === 'indeterminate' ? 'warning' : 'error'
  async function check() {
    setBusy(true)
    setLookup(undefined)
    try {
      const response = await fetch(`/api/mail-operations?${new URLSearchParams({ operation: value.operation })}`, { cache: 'no-store' })
      if (response.ok) update(panelOperationReceipt.parse(await response.json()))
      else setLookup(response.status === 404 ? text.receiptMissing : text.receiptUnavailable)
    } catch {
      setLookup(text.receiptUnavailable)
    } finally { setBusy(false) }
  }

  const Icon = tone === 'success' ? CheckCircle2 : AlertTriangle
  return <div className={`state state-${tone} operation-notice`} role={tone === 'error' ? 'alert' : 'status'}>
    <Icon size={16} aria-hidden="true" />
    <div className="operation-body">
      <span>{noticeText(value, subject)}</span>
      {checkable && <p><span className="operation-id">{text.operationId} <code>{value.operation}</code></span>
        <Button variant="outline" disabled={busy} onClick={() => void check()}>{busy ? text.checking : text.getReceipt}</Button></p>}
      {lookup && <p>{lookup}</p>}
    </div>
  </div>
}

export function MailboxActions({ mode, scope, writable, close, done }: {
  mode: MailboxDialog; scope: { server: string; domain: string }; writable: boolean
  close: () => void; done: (receipt: OperationResult, subject: OperationSubject) => void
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
    queryFn: async ({ signal }) => mailboxItem.parse(await readJSON(`/api/mailboxes?${new URLSearchParams({ ...scope, mailboxId: String(itemId) })}`, signal)),
  })

  const passwordNeeded = action === 'mailbox.create' || action === 'mailbox.password'
  function pick(next: InputData['action'] | null) {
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
    const target = action === 'mailbox.create' ? `${local}@${scope.domain}` : details.data?.email ?? `#${itemId}`
    running.current = true
    setBusy(true)
    setError(false)
    setPassword('')
    done(await submitMailAction(input), { action, target })
  }

  const title = {
    'mailbox.create': text.add, 'mailbox.password': text.reset, 'mailbox.suspend': text.suspend,
    'mailbox.reactivate': text.reactivate,
  }
  const explanation = { 'mailbox.suspend': text.suspension, 'mailbox.reactivate': text.reactivation, 'mailbox.password': text.passwordEffect }
  return <dialog ref={dialog} className="mail-dialog" aria-labelledby="mail-action-title" aria-describedby="mail-action-scope" onCancel={event => {
    event.preventDefault()
    if (!running.current) close()
  }}>
    <h2 id="mail-action-title">{action ? title[action] : text.details}</h2>
    <p id="mail-action-scope" className="dialog-scope">{details.data?.email ?? `@${scope.domain}`}</p>
    {mode.action === 'detail' && (details.isPending ? <Loading>{text.loading}</Loading>
      : details.isError ? <Failure message={details.error.message} retry={() => void details.refetch()} />
      : !action && <dl className="mail-detail">
        <div><dt>{messages.labels.email}</dt><dd>{details.data.email}</dd></div>
        <div><dt>{messages.labels.status}</dt><dd><span className="status" data-active={details.data.active}><span aria-hidden="true" />
          {details.data.active ? messages.labels.active : messages.labels.suspended}</span></dd></div>
      </dl>)}
    {!action && details.data && (writable ? <div className="mail-actions">
      <Button variant="outline" onClick={() => pick('mailbox.password')}>{text.reset}</Button>
      <Button variant="outline" onClick={() => pick(details.data.active ? 'mailbox.suspend' : 'mailbox.reactivate')}>
        {details.data.active ? text.suspend : text.reactivate}
      </Button>
    </div> : <ReadOnlyNotice />)}
    {action && <form className="field-stack" onSubmit={event => void submit(event)}>
      {action === 'mailbox.create' && <label>{text.emailLocal}
        <span className="address-field"><Input autoFocus autoComplete="off" autoCapitalize="none" spellCheck={false} required maxLength={64} value={local}
          aria-describedby="mail-local-hint" onChange={event => setLocal(event.target.value.toLowerCase())} /><span>@{scope.domain}</span></span>
        <small id="mail-local-hint">{text.localHint}</small>
      </label>}
      {passwordNeeded && <>
        <label>{text.newPassword}
          <Input type={visible ? 'text' : 'password'} autoComplete="new-password" autoFocus={action === 'mailbox.password'}
            aria-describedby="mail-password-hint" required maxLength={72}
            value={password} onChange={event => setPassword(event.target.value)} />
        </label>
        <p id="mail-password-hint">{text.passwordHint}</p>
        <div className="mail-actions">
          <Button variant="outline" onClick={() => { setPassword(generateMailboxPassword()); setVisible(true) }}>{text.generate}</Button>
          <Button variant="ghost" aria-pressed={visible} onClick={() => setVisible(previous => !previous)}>{visible ? text.hide : text.show}</Button>
        </div>
      </>}
      {action !== 'mailbox.create' && <p>{explanation[action]}</p>}
      {error && <p className="form-error" role="alert">{text.invalid}</p>}
      <div className="mail-actions">
        <Button type="submit" disabled={busy}>{busy ? text.sending : text.confirmAction[action]}</Button>
        {mode.action === 'detail' && <Button variant="outline" disabled={busy} onClick={() => pick(null)}>{text.back}</Button>}
      </div>
    </form>}
    <Button variant="ghost" disabled={busy} onClick={close}>{text.close}</Button>
  </dialog>
}

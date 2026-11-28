'use client'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { localPart, mailboxItem, mailPassword, panelOperationReceipt, type mailboxMutation, type mailMutation } from '@postgrid/contracts'
import { AlertTriangle, CheckCircle } from '@untitledui/icons'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { z } from 'zod'
import { mailManagement as text } from '@/i18n/mail-management'
import { Failure, Loading, ReadOnlyNotice } from './ui/state'
import { feedback } from '@/i18n/feedback'
import { messages } from '@/i18n/pt-BR'
import { mailWriteFailure, readJSON, type MailFailure } from '@/lib/request-feedback'
import { BadgeWithDot } from './base/badges/badges'
import { Button } from './base/buttons/button'
import { Input } from './base/input/input'

type InputData = z.output<typeof mailboxMutation>
type Receipt = z.output<typeof panelOperationReceipt>
type MailAction = z.output<typeof mailMutation>['action']
export type OperationResult = Receipt | { operation: string; status: 'failed'; code: null; reason: MailFailure; resourceId: null }
export type OperationSubject = { action: MailAction; target: string }
type Scope = { server: string; domain: string }
type MailboxOperation = { action: 'mailbox.create' } | {
  action: Exclude<InputData['action'], 'mailbox.create'>; id: number; email: string
}
type OperationFeedback = { result: OperationResult; subject: OperationSubject }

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

  const Icon = tone === 'success' ? CheckCircle : AlertTriangle
  return <div className={`state state-${tone} operation-notice`} role={tone === 'error' ? 'alert' : 'status'}>
    <Icon size={16} aria-hidden="true" />
    <div className="operation-body">
      <span>{noticeText(value, subject)}</span>
      {checkable && <p><span className="operation-id">{text.operationId} <code>{value.operation}</code></span>
        <Button color="secondary" isDisabled={busy} onPress={() => void check()}>{busy ? text.checking : text.getReceipt}</Button></p>}
      {lookup && <p>{lookup}</p>}
    </div>
  </div>
}

export function MailboxStatusBadge({ active }: { active: boolean }) {
  return <BadgeWithDot type="pill-color" size="sm" color={active ? 'success' : 'gray'}>
    {active ? messages.labels.active : messages.labels.suspended}
  </BadgeWithDot>
}

export function MailboxDetail({ scope, id, writable }: { scope: Scope; id: number; writable: boolean }) {
  const queryClient = useQueryClient()
  const [mode, setMode] = useState<MailboxOperation>()
  const [operation, setOperation] = useState<OperationFeedback>()
  const details = useQuery({
    queryKey: ['mailbox', scope.server, scope.domain, id],
    refetchOnMount: 'always',
    queryFn: async ({ signal }) => mailboxItem.parse(await readJSON(`/api/mailboxes?${new URLSearchParams({ ...scope, mailboxId: String(id) })}`, signal)),
  })

  function update(result: OperationResult, subject = operation?.subject) {
    if (!subject) return
    setOperation({ result, subject })
    setMode(undefined)
    if (result.status === 'applied') {
      void queryClient.invalidateQueries({ queryKey: ['mailboxes', `${scope.server}/${scope.domain}`] })
      void queryClient.invalidateQueries({ queryKey: ['mailbox', scope.server, scope.domain, id] })
    }
  }

  const item = details.isSuccess && details.isFetchedAfterMount ? details.data : undefined
  return <>
    {!writable && <ReadOnlyNotice />}
    <section className="overflow-hidden rounded-xl border border-secondary bg-primary" aria-label={text.details}>
      {operation && <OperationNotice key={operation.result.operation} value={operation.result} subject={operation.subject} update={update} />}
      {!item && !details.isError && <Loading>{text.loading}</Loading>}
      {details.isError && <Failure message={details.error.message} retry={() => void details.refetch()} />}
      {item && <>
        <div className="px-4 py-5 sm:px-6">
          <h2 className="text-lg font-semibold break-all text-primary">{item.email}</h2>
          <dl className="mt-3 text-sm">
            <div className="flex items-center gap-3"><dt className="text-tertiary">{messages.labels.status}</dt>
              <dd><MailboxStatusBadge active={item.active} /></dd></div>
          </dl>
        </div>
        {writable && <div className="flex flex-wrap gap-2 border-t border-secondary px-4 py-4 sm:px-6">
          <Button color="secondary" isDisabled={details.isFetching} onPress={() => setMode({ action: 'mailbox.password', id, email: item.email })}>{text.reset}</Button>
          <Button color={item.active ? 'secondary-destructive' : 'secondary'} isDisabled={details.isFetching}
            onPress={() => setMode({ action: item.active ? 'mailbox.suspend' : 'mailbox.reactivate', id, email: item.email })}>
            {item.active ? text.suspend : text.reactivate}
          </Button>
        </div>}
      </>}
    </section>
    {mode && <MailboxActions mode={mode} scope={scope} writable={writable} close={() => setMode(undefined)} done={update} />}
  </>
}

export function MailboxActions({ mode, scope, writable, close, done }: {
  mode: MailboxOperation; scope: Scope; writable: boolean
  close: () => void; done: (receipt: OperationResult, subject: OperationSubject) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const running = useRef(false)
  const { action } = mode
  const [local, setLocal] = useState('')
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])

  const passwordNeeded = action === 'mailbox.create' || action === 'mailbox.password'

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!writable || running.current) return
    if (action === 'mailbox.create' && (!localPart.safeParse(local).success || `${local}@${scope.domain}`.length > 254) ||
        passwordNeeded && !mailPassword.safeParse(password).success) {
      setError(true)
      return
    }
    const base = { ...scope, operation: crypto.randomUUID() }
    const input: InputData = action === 'mailbox.create' ? { ...base, action, local, password }
      : action === 'mailbox.password' ? { ...base, action, mailboxId: mode.id, password }
      : { ...base, action, mailboxId: mode.id }
    const target = action === 'mailbox.create' ? `${local}@${scope.domain}` : mode.email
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
  return <dialog ref={dialog} className="mail-dialog shadow-xl" aria-labelledby="mail-action-title" aria-describedby="mail-action-scope" onCancel={event => {
    event.preventDefault()
    if (!running.current) close()
  }}>
    <h2 id="mail-action-title" className="font-semibold">{title[action]}</h2>
    <p id="mail-action-scope" className="dialog-scope break-all">{action === 'mailbox.create' ? `@${scope.domain}` : mode.email}</p>
    <form className="field-stack" onSubmit={event => void submit(event)}>
      {action === 'mailbox.create' && <Input label={text.emailLocal} autoFocus autoComplete="off"
        isRequired maxLength={64} value={local} hint={text.localHint} onChange={value => setLocal(value.toLowerCase())} />}
      {passwordNeeded && <>
        <Input label={text.newPassword} type={visible ? 'text' : 'password'} autoComplete="new-password"
          autoFocus={action === 'mailbox.password'} hint={text.passwordHint} isRequired maxLength={72}
          value={password} onChange={setPassword} />
        <div className="mail-actions">
          <Button color="secondary" onPress={() => { setPassword(generateMailboxPassword()); setVisible(true) }}>{text.generate}</Button>
          <Button color="tertiary" aria-pressed={visible} onPress={() => setVisible(previous => !previous)}>{visible ? text.hide : text.show}</Button>
        </div>
      </>}
      {action !== 'mailbox.create' && <p>{explanation[action]}</p>}
      {error && <p className="form-error" role="alert">{text.invalid}</p>}
      <div className="mail-actions">
        <Button type="submit" color={action === 'mailbox.suspend' ? 'primary-destructive' : 'primary'} isDisabled={busy}>
          {busy ? text.sending : text.confirmAction[action]}
        </Button>
        <Button color="secondary" isDisabled={busy} onPress={close}>{text.close}</Button>
      </div>
    </form>
  </dialog>
}

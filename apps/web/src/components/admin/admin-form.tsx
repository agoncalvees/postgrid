'use client'

import { useRef, useState, type ComponentProps, type FormEvent, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/base/buttons/button'
import { InputBase } from '@/components/base/input/input'
import { NativeSelect } from '@/components/base/select/select-native'
import { adminErrorMessage, adminMessages as copy } from '@/i18n/admin-messages'
import type { AdminCommand, AgentDomains } from '@/lib/admin-contract'

type ResultData = { url?: string; writes?: boolean; items?: AgentDomains }
export type Choice = { id: string; name: string }

export function field(data: FormData, key: string) {
  return String(data.get(key) ?? '')
}

export function AdminForm({ build, label, children, confirm, onDone, refresh = true, outline = false, success, reset = false }: {
  build: (data: FormData) => AdminCommand
  label: string
  children?: ReactNode
  confirm?: string
  onDone?: (data: ResultData, command: AdminCommand) => void
  refresh?: boolean
  outline?: boolean
  success?: (data: ResultData) => string
  reset?: boolean
}) {
  const router = useRouter()
  const submitting = useRef(false)
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<{ text: string; error: boolean }>()

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current || (confirm && !window.confirm(confirm))) return
    const form = event.currentTarget
    const command = build(new FormData(form))
    submitting.current = true
    setBusy(true)
    setFeedback(undefined)
    try {
      const response = await fetch('/api/admin', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(command),
      })
      const result = await response.json() as { ok?: boolean; code?: string; data?: ResultData }
      if (!response.ok || !result.ok) {
        setFeedback({ text: adminErrorMessage(result.code), error: true })
        return
      }
      const data = result.data ?? {}
      if (reset) form.reset()
      setFeedback({ text: success?.(data) ?? copy.done, error: false })
      onDone?.(data, command)
      if (refresh) router.refresh()
    } catch {
      setFeedback({ text: copy.errors.failed, error: true })
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  return <form onSubmit={submit}>
    <fieldset className="flex flex-wrap items-end gap-3" disabled={busy}>
      {children}
      <Button type="submit" color={outline ? 'secondary' : 'primary'} isDisabled={busy}>{busy ? copy.busy : label}</Button>
    </fieldset>
    {feedback && <p className={feedback.error ? 'form-error mt-2' : 'mt-2 text-sm text-tertiary'} role={feedback.error ? 'alert' : 'status'}>{feedback.text}</p>}
  </form>
}

export function AdminSection({ title, children }: { title: string; children: ReactNode }) {
  return <section className="mt-5 space-y-4 rounded-xl border border-secondary bg-primary p-4 sm:p-5">
    <h2 className="text-lg font-semibold text-primary">{title}</h2>
    {children}
  </section>
}

export function AdminInput({ label, required, ...props }: ComponentProps<typeof InputBase> & { label: string }) {
  return <label className="grid min-w-0 gap-1.5 sm:min-w-40">
    <span className="text-sm font-semibold text-primary">{label}</span>
    <InputBase {...props} isRequired={required} />
  </label>
}

export function AdminSelect({ name, label, choices, placeholder, required = true }: {
  name: string; label: string; choices: Choice[]; placeholder: string; required?: boolean;
}) {
  return <NativeSelect name={name} label={label} required={required} defaultValue=""
    className="w-full min-w-0 sm:w-56" options={[
      { value: '', label: placeholder },
      ...choices.map(choice => ({ value: choice.id, label: choice.name })),
    ]} />
}

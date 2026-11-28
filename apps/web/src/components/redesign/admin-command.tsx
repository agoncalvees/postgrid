'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Button } from '@/components/base/buttons/button'
import { adminErrorMessage, adminMessages as copy } from '@/i18n/admin-messages'
import type { AdminCommand } from '@/lib/admin-contract'
import { cx } from '@/utils/cx'
import { redesignCopy } from './copy'

export type AdminResult = { url?: string; writes?: boolean }
type Outcome = { ok: true; data: AdminResult } | { ok: false; message: string }

/**
 * Mesmo contrato de `AdminForm`: um único envio por vez para `/api/admin`,
 * mensagens de erro do catálogo administrativo e `router.refresh()` após sucesso.
 * A autorização continua no servidor; este hook só transporta o comando.
 */
export function useAdminCommand() {
  const router = useRouter()
  const submitting = useRef(false)
  const [busy, setBusy] = useState(false)

  async function run(command: AdminCommand, refresh = true): Promise<Outcome | null> {
    if (submitting.current) return null
    submitting.current = true
    setBusy(true)
    try {
      const response = await fetch('/api/admin', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(command),
      })
      const result = await response.json() as { ok?: boolean; code?: string; data?: AdminResult }
      if (!response.ok || !result.ok) {
        const message = command.action === 'company.create' && result.code === 'conflict'
          ? 'Esse identificador já está em uso. Escolha outro para cadastrar a empresa.'
          : adminErrorMessage(result.code)
        return { ok: false, message }
      }
      if (refresh) router.refresh()
      return { ok: true, data: result.data ?? {} }
    } catch {
      return { ok: false, message: copy.errors.failed }
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  return { run, busy }
}

export function FormError({ children }: { children?: ReactNode }) {
  if (!children) return null
  return <p role="alert" className="rounded-lg bg-error-primary px-3 py-2 text-sm text-error-primary ring-1 ring-error_subtle ring-inset">{children}</p>
}

/** Formulário de modal: campos empilhados e rodapé com cancelar e confirmar. */
export function CommandForm({ build, children, submitLabel, onDone, onCancel, destructive = false, className }: {
  build: (data: FormData) => AdminCommand
  children?: ReactNode
  submitLabel: string
  onDone: (data: AdminResult, form: HTMLFormElement) => void
  onCancel?: () => void
  destructive?: boolean
  className?: string
}) {
  const { run, busy } = useAdminCommand()
  const [error, setError] = useState<string>()

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    setError(undefined)
    const outcome = await run(build(new FormData(form)))
    if (!outcome) return
    if (!outcome.ok) { setError(outcome.message); return }
    onDone(outcome.data, form)
  }

  return <form onSubmit={submit} className={cx('flex flex-col gap-5', className)}>
    <fieldset disabled={busy} className="flex min-w-0 flex-col gap-4">{children}</fieldset>
    <FormError>{error}</FormError>
    <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
      {onCancel && <Button color="secondary" size="md" onPress={onCancel} isDisabled={busy}>{redesignCopy.dialog.cancel}</Button>}
      <Button type="submit" color={destructive ? 'primary-destructive' : 'primary'} size="md" isLoading={busy} showTextWhileLoading>
        {busy ? copy.busy : submitLabel}
      </Button>
    </div>
  </form>
}

'use client'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowRight } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { messages } from '@/i18n/pt-BR'
import { authClient } from '@/lib/auth-client'
import { Button } from './ui/button'
import { Input } from './ui/input'

const t = messages.auth
const credentials = z.object({ email: z.email(t.invalidEmail), password: z.string().min(1, t.invalidPassword).max(128) })

export function Login() {
  const form = useForm<z.infer<typeof credentials>>({ resolver: zodResolver(credentials) })
  const [factor, setFactor] = useState<'totp' | 'backup' | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function signIn(values: z.infer<typeof credentials>) {
    setError('')
    try {
      const result = await authClient.signIn.email(values)
      if (result.error) { setError(t.error); return }
      if (result.data && 'twoFactorRedirect' in result.data && result.data.twoFactorRedirect) {
        form.reset()
        setFactor('totp')
      } else window.location.replace('/')
    } catch { setError(t.error) }
  }

  async function verify(event: React.FormEvent) {
    event.preventDefault()
    if (factor === 'totp' && !/^\d{6}$/.test(code)) { setError(t.invalidCode); return }
    setError('')
    setBusy(true)
    try {
      const result = factor === 'totp' ? await authClient.twoFactor.verifyTotp({ code })
        : await authClient.twoFactor.verifyBackupCode({ code })
      if (!result.error) { window.location.replace('/'); return }
    } catch { /* Show the same message for transport and authentication errors. */ }
    setError(t.error)
    setBusy(false)
  }

  function selectFactor(next: typeof factor) {
    setCode(''); setError(''); setFactor(next)
  }

  return <>
    <header className="page-heading"><h1>{factor ? t.codeTitle : t.title}</h1><p>{factor ? t.codeDescription : t.description}</p></header>
    {factor ? <form className="field-stack" onSubmit={verify}>
      <label>{factor === 'totp' ? t.code : t.backup}<Input key={factor} autoFocus value={code} onChange={event => setCode(event.target.value)}
        inputMode={factor === 'totp' ? 'numeric' : 'text'} autoComplete="one-time-code" required maxLength={factor === 'totp' ? 6 : 32} /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <Button type="submit" disabled={busy}>{t.verify}<ArrowRight size={16} /></Button>
      <Button variant="outline" disabled={busy} onClick={() => selectFactor(factor === 'totp' ? 'backup' : 'totp')}>
        {factor === 'totp' ? t.useBackup : t.useTotp}</Button>
      <Button variant="ghost" disabled={busy} onClick={() => selectFactor(null)}>{t.back}</Button>
    </form> : <form className="field-stack" noValidate onSubmit={form.handleSubmit(signIn)}>
      <label>{t.email}<Input type="email" autoComplete="username" maxLength={254} {...form.register('email')} /></label>
      {form.formState.errors.email && <p className="form-error" role="alert">{form.formState.errors.email.message}</p>}
      <label>{t.password}<Input type="password" autoComplete="current-password" maxLength={128} {...form.register('password')} /></label>
      {form.formState.errors.password && <p className="form-error" role="alert">{form.formState.errors.password.message}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <Button type="submit" disabled={form.formState.isSubmitting}>{t.signIn}<ArrowRight size={16} /></Button>
    </form>}
  </>
}

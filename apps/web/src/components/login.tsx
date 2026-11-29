'use client'
import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { messages } from '@/i18n/pt-BR'
import { authClient } from '@/lib/auth-client'
import { Button } from '@/components/base/buttons/button'
import { InputBase } from '@/components/base/input/input'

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
    <header className="page-heading"><h1>{factor ? t.codeTitle : t.title}</h1><p className="text-pretty">{factor ? t.codeDescription : t.description}</p></header>
    {factor ? <form className="field-stack" onSubmit={verify}>
      <div className="grid gap-1.5"><label htmlFor="login-factor" className="text-sm font-semibold">{factor === 'totp' ? t.code : t.backup}</label>
        <InputBase id="login-factor" key={factor} autoFocus value={code} onChange={event => setCode(event.target.value)}
          inputMode={factor === 'totp' ? 'numeric' : 'text'} autoComplete="one-time-code" required maxLength={factor === 'totp' ? 6 : 32} /></div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <Button type="submit" isDisabled={busy}>{t.verify}</Button>
      <Button color="secondary" isDisabled={busy} onPress={() => selectFactor(factor === 'totp' ? 'backup' : 'totp')}>
        {factor === 'totp' ? t.useBackup : t.useTotp}</Button>
      <Button color="tertiary" isDisabled={busy} onPress={() => selectFactor(null)}>{t.back}</Button>
    </form> : <form className="field-stack" noValidate onSubmit={form.handleSubmit(signIn)}>
      <div className="grid gap-1.5"><label htmlFor="login-email" className="text-sm font-semibold">{t.email}</label>
        <InputBase id="login-email" type="email" autoComplete="username" maxLength={254} isInvalid={Boolean(form.formState.errors.email)}
          aria-describedby={form.formState.errors.email ? 'login-email-error' : undefined} {...form.register('email')} />
        {form.formState.errors.email && <p id="login-email-error" className="form-error" role="alert">{form.formState.errors.email.message}</p>}</div>
      <div className="grid gap-1.5"><label htmlFor="login-password" className="text-sm font-semibold">{t.password}</label>
        <InputBase id="login-password" type="password" passwordVisibilityLabels={{ show: "Mostrar senha", hide: "Ocultar senha" }} autoComplete="current-password" maxLength={128} isInvalid={Boolean(form.formState.errors.password)}
          aria-describedby={form.formState.errors.password ? 'login-password-error' : undefined} {...form.register('password')} />
        {form.formState.errors.password && <p id="login-password-error" className="form-error" role="alert">{form.formState.errors.password.message}</p>}</div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <Button type="submit" isDisabled={form.formState.isSubmitting}>{t.signIn}</Button>
    </form>}
  </>
}

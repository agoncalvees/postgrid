'use client'

import Link from 'next/link'
import { useState, type FormEvent } from 'react'
import { Brand } from '@/components/brand'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { adminMessages } from '@/i18n/admin-messages'

const copy = adminMessages.activation

export default function ActivateManager() {
  const [result, setResult] = useState<'idle' | 'pending' | 'error' | 'expired' | 'mismatch' | 'done'>('idle')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (result === 'pending') return
    const form = event.currentTarget
    const data = new FormData(form)
    const token = location.hash.slice(1)
    const password = data.get('password')
    if (password !== data.get('confirmation')) { setResult('mismatch'); return }
    if (!/^[a-zA-Z0-9_-]{43}$/.test(token)) { setResult('expired'); return }
    setResult('pending')
    try {
      const response = await fetch('/api/admin/activation', {
        method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      })
      if (!response.ok) {
        const body = await response.json().catch(() => null) as { code?: string } | null
        setResult(body?.code === 'expired' || response.status === 404 || response.status === 410 ? 'expired' : 'error')
        return
      }
      form.reset()
      history.replaceState(null, '', location.pathname)
      setResult('done')
    } catch { setResult('error') }
  }

  const error = result === 'expired' ? adminMessages.errors.expired : result === 'mismatch' ? copy.mismatch
    : result === 'error' ? 'Não foi possível ativar a conta. Confira a senha ou solicite outro convite.' : ''
  return <main className="auth-page"><section className="auth-card" aria-labelledby="activation-title">
    <Brand />
    <header className="page-heading"><h1 id="activation-title">{copy.title}</h1><p className="text-pretty">{copy.description}</p></header>
    {result === 'done' ? <div className="field-stack" role="status"><p>{copy.accepted}</p>
      <Link className="control button button-primary" href="/entrar">{copy.signIn}</Link></div> :
      <form className="field-stack" onSubmit={event => void submit(event)}>
        <label>{copy.password}<Input className="min-h-11" type="password" name="password" autoComplete="new-password" required minLength={14} maxLength={128}
          aria-describedby="activation-hint" /></label>
        <small id="activation-hint">{copy.passwordHint}</small>
        <label>{copy.confirmation}<Input className="min-h-11" type="password" name="confirmation" autoComplete="new-password" required minLength={14} maxLength={128} /></label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <Button className="min-h-11" type="submit" disabled={result === 'pending'}>{result === 'pending' ? adminMessages.busy : copy.submit}</Button>
      </form>}
  </section></main>
}

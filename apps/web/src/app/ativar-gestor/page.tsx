'use client'

import Image from 'next/image'
import { useState, type FormEvent } from 'react'
import { Brand } from '@/components/brand'
import { Button } from '@/components/base/buttons/button'
import { InputBase } from '@/components/base/input/input'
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
  const visibility = { show: 'Mostrar senha', hide: 'Ocultar senha' }
  return <main className="pg-login">
    <div className="pg-login-area">
      <section className="pg-login-form" aria-labelledby="activation-title">
        <Brand />
        <header className="page-heading"><h1 id="activation-title">{copy.title}</h1><p>{copy.description}</p></header>
        {result === 'done' ? <div className="field-stack" role="status"><p>{copy.accepted}</p>
          <Button href="/entrar">{copy.signIn}</Button></div> :
          <form className="field-stack" onSubmit={event => void submit(event)}>
            <div className="grid gap-1.5">
              <label htmlFor="activation-password" className="text-sm font-semibold">{copy.password}</label>
              <InputBase id="activation-password" type="password" name="password" autoComplete="new-password"
                passwordVisibilityLabels={visibility} required minLength={14} maxLength={128} aria-describedby="activation-hint" />
              <small id="activation-hint">{copy.passwordHint}</small>
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="activation-confirmation" className="text-sm font-semibold">{copy.confirmation}</label>
              <InputBase id="activation-confirmation" type="password" name="confirmation" autoComplete="new-password"
                passwordVisibilityLabels={visibility} required minLength={14} maxLength={128} />
            </div>
            {error && <p className="form-error" role="alert">{error}</p>}
            <Button type="submit" isDisabled={result === 'pending'}>{result === 'pending' ? adminMessages.busy : copy.submit}</Button>
          </form>}
      </section>
    </div>
    <div className="pg-login-art" aria-hidden="true">
      <Image alt="" src="/images/postgrid/p0/boas-vindas-organizacao.webp" width={900} height={900}
        sizes="(min-width: 900px) min(51vw, 720px), 1px" />
    </div>
  </main>
}

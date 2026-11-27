'use client'

import Link from 'next/link'
import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

export default function ActivateManager() {
  const [result, setResult] = useState<'idle' | 'pending' | 'error' | 'done'>('idle')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (result === 'pending') return
    const form = event.currentTarget
    const token = location.hash.slice(1)
    const password = new FormData(form).get('password')
    setResult('pending')
    try {
      const response = await fetch('/api/admin/activation', {
        method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      })
      if (!response.ok) throw new Error()
      form.reset()
      history.replaceState(null, '', location.pathname)
      setResult('done')
    } catch { setResult('error') }
  }

  return <main className="auth-page"><section className="auth-card">
    <h1>Ativar conta de gestor</h1>
    {result === 'done' ? <p>Conta ativada. <Link className="table-link" href="/entrar">Entrar no painel</Link></p> :
      <form className="field-stack" onSubmit={event => void submit(event)}>
        <label>Senha<Input type="password" name="password" autoComplete="new-password" required minLength={14} maxLength={128} /></label>
        {result === 'error' && <p role="alert">Não foi possível ativar a conta. Confira a senha ou solicite outro convite.</p>}
        <Button type="submit" disabled={result === 'pending'}>Ativar conta</Button>
      </form>}
  </section></main>
}

'use client'
import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { messages } from '@/i18n/pt-BR'
import { authClient } from '@/lib/auth-client'
import { Button } from './ui/button'
import { Input } from './ui/input'

const t = messages.settings
type Enrollment = { secret: string; backupCodes: string[] }

export function TwoFactor({ enabled }: { enabled: boolean }) {
  const router = useRouter()
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [enrollment, setEnrollment] = useState<Enrollment>()
  const [verified, setVerified] = useState(false)
  const [status, setStatus] = useState<'idle' | 'busy' | 'error'>('idle')

  async function update(event: FormEvent) {
    event.preventDefault()
    setStatus('busy')
    try {
      if (enrollment) {
        const result = await authClient.twoFactor.verifyTotp({ code })
        if (result.error) throw new Error()
        setVerified(true)
        setCode('')
        router.refresh()
      } else if (enabled) {
        const result = await authClient.twoFactor.disable({ password })
        if (result.error) throw new Error()
        router.refresh()
      } else {
        const result = await authClient.twoFactor.enable({ password })
        if (result.error || result.data?.method !== 'totp') throw new Error()
        const secret = new URL(result.data.totpURI).searchParams.get('secret')
        if (!secret) throw new Error()
        setEnrollment({ secret, backupCodes: result.data.backupCodes })
      }
      setStatus('idle')
    } catch { setStatus('error') }
    finally { setPassword('') }
  }

  return <section className="surface settings-surface">
    <h2>{t.title}</h2><p>{enabled ? t.enabled : t.disabled}</p>
    {enrollment && verified ? <div className="field-stack">
      <h3>{t.backup}</h3><p>{t.recovery}</p>
      <ul className="recovery-codes">{enrollment.backupCodes.map(value => <li key={value}><code>{value}</code></li>)}</ul>
      <Button variant="outline" onClick={() => { setEnrollment(undefined); setVerified(false) }}>{t.finish}</Button>
    </div> : <form className="field-stack" onSubmit={update}>
      {enrollment ? <>
        <p>{t.instruction}</p>
        <label>{t.secret}<Input readOnly value={enrollment.secret} /></label>
        <label>{messages.auth.code}<Input required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6}
          value={code} onChange={event => setCode(event.target.value)} /></label>
      </> : <label>{messages.auth.password}<Input required type="password" maxLength={128}
        autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} /></label>}
      {status === 'error' && <p className="form-error" role="alert">{t.failed}</p>}
      <Button type="submit" disabled={status === 'busy'} variant={enabled ? 'outline' : 'default'}>
        {enrollment ? t.verify : enabled ? t.disable : t.enable}
      </Button>
    </form>}
  </section>
}

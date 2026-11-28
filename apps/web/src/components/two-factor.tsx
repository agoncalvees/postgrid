'use client'
import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { messages } from '@/i18n/pt-BR'
import { authClient } from '@/lib/auth-client'
import { Button } from '@/components/base/buttons/button'
import { InputBase } from '@/components/base/input/input'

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

  return <section aria-labelledby="account-factor" className="max-w-xl border-t border-secondary pt-5">
    <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
      <h2 id="account-factor" className="text-lg font-semibold text-primary">{t.title}</h2>
      <p className="text-sm text-tertiary">{enabled ? t.enabled : t.disabled}</p>
    </div>
    {enrollment && verified ? <div className="field-stack">
      <h3>{t.backup}</h3><p className="text-sm text-tertiary">{t.recovery}</p>
      <ul className="recovery-codes rounded-md bg-secondary_subtle p-3 text-sm">{enrollment.backupCodes.map(value => <li key={value}><code>{value}</code></li>)}</ul>
      <Button color="secondary" onPress={() => { setEnrollment(undefined); setVerified(false) }}>{t.finish}</Button>
    </div> : <form className="field-stack max-w-sm" onSubmit={update}>
      {enrollment ? <>
        <p className="text-sm text-tertiary">{t.instruction}</p>
        <div className="grid gap-1.5">
          <label htmlFor="factor-secret" className="text-sm font-semibold">{t.secret}</label>
          <InputBase id="factor-secret" readOnly value={enrollment.secret} />
        </div>
        <div className="grid gap-1.5">
          <label htmlFor="factor-code" className="text-sm font-semibold">{messages.auth.code}</label>
          <InputBase id="factor-code" required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6}
            value={code} onChange={event => setCode(event.target.value)} />
        </div>
      </> : <div className="grid gap-1.5">
        <label htmlFor="factor-password" className="text-sm font-semibold">{messages.auth.password}</label>
        <InputBase id="factor-password" required type="password" maxLength={128}
          passwordVisibilityLabels={{ show: 'Mostrar senha', hide: 'Ocultar senha' }}
          autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} />
      </div>}
      {status === 'error' && <p className="form-error" role="alert">{t.failed}</p>}
      <Button type="submit" isDisabled={status === 'busy'} color={enabled ? 'secondary' : 'primary'}>
        {enrollment ? t.verify : enabled ? t.disable : t.enable}
      </Button>
    </form>}
  </section>
}

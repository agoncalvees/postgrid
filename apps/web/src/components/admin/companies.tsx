'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { adminMessages as copy } from '@/i18n/admin-messages'
import { AdminForm, AdminInput, AdminSection, AdminSelect, field, type Choice } from './admin-form'

type Company = Choice & { slug: string }
type Manager = { userId: string; name: string; email: string; active: boolean; companies: Choice[] }
type Invite = { id: string; name: string; email: string; expiresAt: string }
const org = copy.companies
const mgr = copy.managers
const dateFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' })

function CompanyFields({ company }: { company?: Company }) {
  return <>
    <AdminInput label={copy.name} name="name" required maxLength={120} defaultValue={company?.name} />
    <AdminInput label={org.slug} name="slug" required maxLength={80} pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
      title={org.slugHint} defaultValue={company?.slug} />
  </>
}

function ManagerFields({ companies }: { companies: Choice[] }) {
  return <>
    <AdminInput label={copy.name} name="name" required maxLength={120} />
    <AdminInput label={copy.email} name="email" required type="email" maxLength={254} autoComplete="off" />
    <AdminSelect name="companyId" label={copy.company} choices={companies} placeholder={copy.noCompany} required={false} />
  </>
}

function newManager(data: FormData) {
  return { name: field(data, 'name'), email: field(data, 'email'), companyId: field(data, 'companyId') || undefined }
}

function ManagerRosterEntry({ manager, companies }: { manager: Manager; companies: Choice[] }) {
  const assigned = new Set(manager.companies.map(item => item.id))
  const available = companies.filter(item => !assigned.has(item.id))
  return <li className="space-y-3 border-t border-[var(--line)] py-3">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <h4 className="font-semibold break-words">{manager.name}</h4>
        <p className="break-words text-sm text-[var(--muted)]">{manager.email}</p>
      </div>
      <span className="status text-sm" data-active={manager.active}><span aria-hidden="true" />{manager.active ? mgr.active : mgr.inactive}</span>
    </div>
    {manager.active && <>
      {manager.companies.length === 0 && <p className="text-sm text-[var(--muted)]">{mgr.noLinks}</p>}
      <ul className="space-y-2">
        {manager.companies.map(item => <li key={item.id} className="flex flex-wrap items-start justify-between gap-2">
          <span className="pt-1 text-sm">{item.name}</span>
          <AdminForm label={mgr.unlink} outline confirm={mgr.confirmUnlink}
            build={() => ({ action: 'manager.unlink', userId: manager.userId, companyId: item.id })} />
        </li>)}
      </ul>
      {available.length > 0 && <AdminForm label={mgr.link} outline reset
        build={data => ({ action: 'manager.link', userId: manager.userId, companyId: field(data, 'companyId') })}>
        <AdminSelect name="companyId" label={copy.company} choices={available} placeholder={copy.chooseCompany} />
      </AdminForm>}
    </>}
    <AdminForm label={manager.active ? mgr.disable : mgr.enable} outline confirm={manager.active ? mgr.confirmDisable : undefined}
      build={() => ({ action: manager.active ? 'manager.disable' : 'manager.enable', userId: manager.userId })} />
  </li>
}

export function CompanyAdministration({ companies, managers, invites }: { companies: Company[]; managers: Manager[]; invites: Invite[] }) {
  const [link, setLink] = useState('')
  const [copyStatus, setCopyStatus] = useState('')

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(link)
      setCopyStatus(mgr.copied)
    } catch {
      setCopyStatus(mgr.copyFallback)
    }
  }

  return <>
    <AdminSection title={org.title}>
      <AdminForm label={org.add} reset build={data => ({ action: 'company.create', name: field(data, 'name'), slug: field(data, 'slug') })}>
        <CompanyFields />
      </AdminForm>
      {companies.length > 0 && <details className="border-t border-[var(--line)] pt-3">
        <summary className="cursor-pointer font-semibold">{org.edit}</summary>
        <ul className="mt-3 space-y-3">
          {companies.map(company => <li key={company.id}>
            <details className="rounded-md bg-slate-50 p-3">
              <summary className="cursor-pointer font-semibold">{copy.edit} {company.name}</summary>
              <div className="mt-3">
                <AdminForm key={`${company.name}/${company.slug}`} label={copy.save}
                  build={data => ({ action: 'company.update', companyId: company.id, name: field(data, 'name'), slug: field(data, 'slug') })}>
                  <CompanyFields company={company} />
                </AdminForm>
              </div>
            </details>
          </li>)}
        </ul>
      </details>}
    </AdminSection>
    <AdminSection title={mgr.title}>
      <details className="rounded-md bg-slate-50 p-3">
        <summary className="cursor-pointer font-semibold">{mgr.add}</summary>
        <div className="mt-3">
          <AdminForm label={mgr.add} reset build={data => ({ action: 'manager.create', ...newManager(data), password: field(data, 'password') })}>
            <ManagerFields companies={companies} />
            <AdminInput label={mgr.initialPassword} name="password" type="password" minLength={14} maxLength={128}
              required autoComplete="new-password" />
          </AdminForm>
        </div>
      </details>
      <details className="rounded-md bg-slate-50 p-3">
        <summary className="cursor-pointer font-semibold">{mgr.invite}</summary>
        <div className="mt-3 space-y-3">
          <p className="text-sm text-[var(--muted)]">{mgr.inviteHint}</p>
          <AdminForm label={mgr.invite} reset build={data => ({ action: 'manager.invite', ...newManager(data) })}
            onDone={data => { setLink(data.url ?? ''); setCopyStatus('') }}>
            <ManagerFields companies={companies} />
          </AdminForm>
          {link && <div className="grid gap-2">
            <AdminInput label={mgr.linkLabel} readOnly value={link} onFocus={event => event.currentTarget.select()} />
            <Button className="justify-self-start" variant="outline" onClick={copyInvite}>{mgr.copy}</Button>
            {copyStatus && <p role="status" className="text-sm text-[var(--muted)]">{copyStatus}</p>}
          </div>}
        </div>
      </details>
      <div>
        <h3 className="mb-2 text-lg">{mgr.pending}</h3>
        {invites.length === 0 ? <p className="text-sm text-[var(--muted)]">{mgr.noPending}</p> : <ul>
          {invites.map(invite => <li key={invite.id} className="flex flex-wrap items-start justify-between gap-3 border-t border-[var(--line)] py-3">
            <div className="min-w-0">
              <p className="break-words">{invite.name} · {invite.email}</p>
              <time className="text-sm text-[var(--muted)]" dateTime={invite.expiresAt}>{dateFormat.format(new Date(invite.expiresAt))}</time>
            </div>
            <AdminForm label={mgr.revoke} outline confirm={mgr.confirmRevoke}
              build={() => ({ action: 'manager.invite.revoke', inviteId: invite.id })} onDone={() => { setLink(''); setCopyStatus('') }} />
          </li>)}
        </ul>}
      </div>
      <div>
        <h3 className="mb-2 text-lg">{mgr.roster}</h3>
        {managers.length === 0 ? <p className="text-sm text-[var(--muted)]">{mgr.empty}</p> : <ul>
          {managers.map(manager => <ManagerRosterEntry key={manager.userId} manager={manager} companies={companies} />)}
        </ul>}
      </div>
    </AdminSection>
  </>
}

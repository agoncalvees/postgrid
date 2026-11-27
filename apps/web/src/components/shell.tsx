'use client'
import { Building2, Globe2, HardDrive, History, Link2, LayoutDashboard, Lock, LogOut, Mail, PenLine, Server, Settings2 } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState, type ReactNode } from 'react'
import { feedback } from '@/i18n/feedback'
import { messages } from '@/i18n/pt-BR'
import { authClient } from '@/lib/auth-client'
import { Brand } from './brand'

const pages = messages.pages
const links = {
  overview: { href: '/', label: pages.overview.title, icon: LayoutDashboard },
  companies: { href: '/empresas', label: pages.companies.title, icon: Building2 },
  domains: { href: '/dominios', label: pages.domains.title, icon: Globe2 },
  storage: { href: '/armazenamento', label: 'Armazenamento', icon: HardDrive },
  aliases: { href: '/aliases', label: 'Aliases', icon: Link2 },
  mailboxes: { href: '/caixas-postais', label: pages.mailboxes.title, icon: Mail },
  servers: { href: '/servidores', label: pages.servers.title, icon: Server },
  audit: { href: '/auditoria', label: pages.audit.title, icon: History },
  settings: { href: '/configuracoes', label: pages.settings.title, icon: Settings2 },
}
type NavItem = (typeof links)[keyof typeof links]

export function Shell({ identity, children }: {
  identity: { name: string; provider: string; role: 'master' | 'operator' | null; companies: number | null; writable: boolean }; children: ReactNode
}) {
  const pathname = usePathname()
  const [signingOut, setSigningOut] = useState(false)
  const [failed, setFailed] = useState(false)
  const { shell, brand } = messages
  const current = Object.values(links).find(item => item.href === pathname)
  const nav = (item: NavItem) => <Link key={item.href} href={item.href} aria-current={item.href === pathname ? 'page' : undefined}>
    <item.icon size={17} strokeWidth={1.8} aria-hidden="true" />{item.label}
  </Link>

  async function signOut() {
    setSigningOut(true)
    setFailed(false)
    try {
      const result = await authClient.signOut()
      if (!result.error) { window.location.replace('/entrar'); return }
    } catch {
      // The session remains active when sign-out fails.
    }
    setFailed(true)
    setSigningOut(false)
  }

  const WriteIcon = identity.writable ? PenLine : Lock
  return <div className="shell">
    <a className="skip-link" href="#conteudo">{feedback.skip}</a>
    <aside className="sidebar">
      <Link href="/" className="sidebar-brand"><Brand /></Link>
      <div className="installation"><span>{shell.installation}</span><strong>{identity.provider}</strong></div>
      <nav aria-label={shell.navigation}>
        {nav(links.overview)}
        <div className="nav-group"><p>{shell.inventory}</p>
          {nav(links.companies)}{nav(links.domains)}{nav(links.mailboxes)}{nav(links.aliases)}{nav(links.storage)}
          {identity.role && nav(links.servers)}
        </div>
        <div className="nav-group"><p>{shell.access}</p>
          {identity.role === 'master' && nav(links.audit)}{nav(links.settings)}
        </div>
      </nav>
      <div className="sidebar-account">
        <span className="avatar" aria-hidden="true">{Array.from(identity.name)[0]?.toUpperCase()}</span>
        <div><strong>{identity.name}</strong><small>{shell.roles[identity.role ?? 'manager']}</small></div>
        <button className="signout" type="button" disabled={signingOut} onClick={signOut} aria-label={shell.signOut} title={shell.signOut}>
          <LogOut size={17} aria-hidden="true" />
        </button>
      </div>
      {failed && <p className="sidebar-error" role="alert">{messages.api.unavailable}</p>}
    </aside>
    <div className="workspace">
      <div className="topbar"><span>{brand}</span><span aria-hidden="true">/</span><strong>{current?.label}</strong>
        <div className="topbar-context">
          <span className="chip" title={feedback.scope.label}><Building2 size={14} aria-hidden="true" />
            <span className="sr-only">{feedback.scope.label}: </span>
            {identity.companies === null ? feedback.scope.all : feedback.scope.some(identity.companies)}</span>
          <span className="chip" data-tone={identity.writable ? 'write' : 'read'}><WriteIcon size={14} aria-hidden="true" />
            {identity.writable ? feedback.writes.enabled : feedback.writes.disabled}</span>
        </div>
      </div>
      <main className="main" id="conteudo" tabIndex={-1}>{children}</main>
    </div>
  </div>
}

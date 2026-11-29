'use client'

import { Building07, ClockRewind, Globe02, HardDrive, HomeLine, LayoutAlt01, Link03, LogOut01, Mail01, Menu02, Server01, Settings01, XClose } from '@untitledui/icons'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useRef, useState, type FC, type HTMLAttributes, type ReactNode } from 'react'
import { NavItemBase } from '@/components/application/app-navigation/base-components/nav-item'
import { Avatar } from '@/components/base/avatar/avatar'
import { ButtonUtility } from '@/components/base/buttons/button-utility'
import { Tooltip } from '@/components/base/tooltip/tooltip'
import { AriaRouter } from '@/components/redesign/aria-router'
import { redesignCopy } from '@/components/redesign/copy'
import { feedback } from '@/i18n/feedback'
import { messages } from '@/i18n/pt-BR'
import { authClient } from '@/lib/auth-client'
import { Brand, BrandMark } from './brand'

type Identity = {
  name: string
  provider: string
  role: 'master' | 'operator' | null
  companies: string[] | null
}
type NavLink = { href: string; label: string; icon: FC<HTMLAttributes<HTMLOrSVGElement>> }

const { pages, shell } = messages
const links = {
  overview: { href: '/', label: pages.overview.title, icon: HomeLine },
  companies: { href: '/empresas', label: pages.companies.title, icon: Building07 },
  domains: { href: '/dominios', label: pages.domains.title, icon: Globe02 },
  mailboxes: { href: '/caixas-postais', label: pages.mailboxes.title, icon: Mail01 },
  aliases: { href: '/aliases', label: 'Aliases', icon: Link03 },
  storage: { href: '/armazenamento', label: 'Armazenamento', icon: HardDrive },
  servers: { href: '/servidores', label: pages.servers.title, icon: Server01 },
  audit: { href: '/auditoria', label: pages.audit.title, icon: ClockRewind },
  settings: { href: '/configuracoes', label: pages.settings.title, icon: Settings01 },
} satisfies Record<string, NavLink>

function navigation(role: Identity['role']) {
  const email = [links.mailboxes, links.aliases, links.storage]
  if (role) return [
    { label: 'Operação', items: [links.overview, ...email] },
    { label: 'Administração', items: [links.companies, links.domains, links.servers, ...(role === 'master' ? [links.audit] : [])] },
    { label: 'Conta', items: [links.settings] },
  ]
  return [
    { label: 'E-mail', items: [links.overview, ...email] },
    { label: 'Empresa', items: [links.domains, links.companies] },
    { label: 'Conta', items: [{ ...links.settings, label: 'Segurança da conta' }] },
  ]
}

function isCurrent(href: string, pathname: string) {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(href + '/')
}

function Context({ identity }: { identity: Identity }) {
  const scoped = identity.companies
  const heading = scoped === null ? shell.installation : scoped.length === 1 ? 'Empresa' : 'Empresas vinculadas'
  const context = scoped === null ? identity.provider : scoped.length === 1 ? scoped[0] : feedback.scope.some(scoped.length)
  const Icon = scoped === null ? Server01 : Building07

  return <div className="pg-index-context flex min-h-11 items-center gap-2 px-2.5 py-1.5" title={context}>
    <Icon aria-hidden="true" className="size-4 shrink-0 text-fg-tertiary" />
    <span className="pg-index-context-name min-w-0 flex-1 wrap-anywhere">
      <span className="block text-xs text-tertiary">{heading}</span>
      <strong className="text-sm font-semibold text-primary">{context}</strong>
    </span>
  </div>
}

function Profile({ identity }: { identity: Identity }) {
  const [signingOut, setSigningOut] = useState(false)
  const [failed, setFailed] = useState(false)

  async function signOut() {
    setSigningOut(true)
    setFailed(false)
    try {
      const result = await authClient.signOut()
      if (!result.error) { window.location.replace('/entrar'); return }
    } catch {
      // Mantém a sessão quando a saída falha.
    }
    setFailed(true)
    setSigningOut(false)
  }

  const words = identity.name.trim().split(/\s+/).filter(Boolean)
  const initials = [words[0], ...(words.length > 1 ? [words.at(-1)] : [])]
    .map(word => Array.from(word ?? '')[0] ?? '').join('').toUpperCase() || '?'
  return <section aria-label="Conta conectada" className="mt-auto border-t border-secondary pt-3">
    <div className="pg-index-profile flex items-center gap-2">
      <Avatar size="sm" initials={initials} alt="" className="pg-index-avatar" />
      <div className="pg-index-profile-name min-w-0 flex-1 wrap-anywhere">
        <p className="text-sm font-semibold text-primary">{identity.name}</p>
        <p className="text-xs text-tertiary">{shell.roles[identity.role ?? 'manager']}</p>
      </div>
      <ButtonUtility size="sm" color="tertiary" icon={LogOut01} tooltip={shell.signOut} isDisabled={signingOut} onPress={signOut} className="pg-index-sign-out" />
    </div>
    {failed && <p className="mt-2 wrap-anywhere text-sm text-error-primary" role="alert">{messages.api.unavailable}</p>}
  </section>
}

export function Shell({ identity, children }: { identity: Identity; children: ReactNode }) {
  const pathname = usePathname()
  const [collapsed, setCollapsed] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)
  const pilot = pathname === '/' || isCurrent(links.companies.href, pathname) || isCurrent(links.audit.href, pathname)

  function closeMenu() {
    setMenuOpen(false)
  }

  return <AriaRouter>
    <div className="pg-index" data-collapsed={collapsed} data-menu-open={menuOpen}>
      <a href="#conteudo" className="pg-index-skip-link fixed -top-16 left-3 z-50 rounded-md bg-brand-solid px-3 py-2 text-sm font-semibold text-white shadow-md focus-visible:top-3 focus-visible:outline-2 focus-visible:outline-offset-2">
        {feedback.skip}
      </a>
      <header className="pg-index-mobile border-b border-secondary bg-primary px-4 py-3 lg:hidden">
        <div className="mb-2 flex items-center justify-between">
          <Link href="/" aria-label={redesignCopy.shell.home} onClick={closeMenu} className="rounded outline-focus-ring focus-visible:outline-2"><Brand /></Link>
          <ButtonUtility ref={menuButton} icon={menuOpen ? XClose : Menu02} color="tertiary"
            aria-label={menuOpen ? redesignCopy.shell.closeMenu : redesignCopy.shell.openMenu} aria-expanded={menuOpen}
            aria-controls="pg-main-navigation" onPress={() => setMenuOpen(open => !open)} />
        </div>
        <Context identity={identity} />
      </header>
      <aside aria-label="Navegação do painel" className="pg-index-sidebar" onKeyDown={event => {
        if (event.key === 'Escape' && menuOpen) { closeMenu(); menuButton.current?.focus() }
      }}>
        <div className="pg-index-brand hidden gap-2 lg:flex">
          <Link href="/" aria-label={redesignCopy.shell.home} className="pg-index-brand-link rounded outline-focus-ring focus-visible:outline-2">
            <BrandMark className="pg-index-brand-mark" />
            <span className="pg-index-brand-name text-lg font-semibold tracking-tight text-primary">{messages.brand}</span>
          </Link>
          <ButtonUtility icon={LayoutAlt01} color="tertiary" aria-label={collapsed ? 'Expandir barra lateral' : 'Recolher barra lateral'}
            aria-expanded={!collapsed} aria-controls="pg-main-navigation" onPress={() => setCollapsed(value => !value)} className="pg-index-collapse" />
        </div>
        <div className="hidden lg:block"><Context identity={identity} /></div>
        <nav id="pg-main-navigation" aria-label={shell.navigation} className="flex flex-col gap-4">
          {navigation(identity.role).map(group => <div key={group.label}>
            <p className="pg-index-nav-group px-2 pb-1 text-xs font-semibold text-tertiary">{group.label}</p>
            <ul className="flex flex-col gap-0.5">
              {group.items.map(item => <li key={item.href}>
                <Tooltip title={item.label} placement="right" isDisabled={!collapsed}>
                  <NavItemBase type="link" href={item.href} icon={item.icon}
                    aria-label={item.label} current={isCurrent(item.href, pathname)} onClick={closeMenu} className="pg-nav-item">
                    {item.label}
                  </NavItemBase>
                </Tooltip>
              </li>)}
            </ul>
          </div>)}
        </nav>
        <Profile identity={identity} />
      </aside>
      <main id="conteudo" data-pg-pilot={pilot || undefined} tabIndex={-1} className="mx-auto w-full min-w-0 max-w-container px-4 py-7 outline-hidden sm:px-8 lg:px-10 lg:py-11">
        {children}
      </main>
    </div>
  </AriaRouter>
}

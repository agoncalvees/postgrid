'use client'

import { Building07, ChevronDown, ClockRewind, Globe02, HardDrive, HomeLine, LayoutAlt01, Link03, Lock01, LogOut01, Mail01, Menu02, Server01, Settings01, XClose } from '@untitledui/icons'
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
  companies: { id: string; name: string }[] | null
  writable: boolean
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
  const mail = [links.domains, links.mailboxes, links.aliases, links.storage]
  if (role) return [
    { label: 'Administração', items: [links.overview, links.companies, ...(role === 'master' ? [links.audit] : [])] },
    { label: 'Infraestrutura', items: [links.servers, ...mail] },
    { label: 'Conta', items: [links.settings] },
  ]
  return [
    { label: 'Empresa', items: [links.overview, links.companies, ...mail] },
    { label: 'Conta', items: [{ ...links.settings, label: 'Segurança da conta' }] },
  ]
}

function isCurrent(href: string, pathname: string) {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(href + '/')
}

function Context({ identity, onNavigate }: { identity: Identity; onNavigate?: () => void }) {
  const disclosure = useRef<HTMLDetailsElement>(null)
  const scoped = identity.companies
  const heading = scoped === null ? shell.installation : scoped.length === 1 ? 'Empresa' : 'Empresas vinculadas'
  const context = scoped === null ? identity.provider : scoped.length === 1 ? scoped[0].name : feedback.scope.some(scoped.length)
  const Icon = scoped === null ? Server01 : Building07

  function close() {
    if (disclosure.current) disclosure.current.open = false
    onNavigate?.()
  }

  return <details ref={disclosure} className="pg-index-context">
    <summary aria-label={heading + ': ' + context} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-secondary bg-primary px-2.5 py-1.5 text-sm outline-focus-ring hover:bg-primary_hover focus-visible:outline-2">
      <Icon aria-hidden="true" className="size-4 shrink-0 text-fg-tertiary" />
      <span className="pg-index-context-name min-w-0 flex-1 wrap-anywhere">
        <span className="block text-xs text-tertiary">{heading}</span>
        <strong className="font-semibold text-primary">{context}</strong>
      </span>
      <ChevronDown aria-hidden="true" className="pg-index-context-chevron size-4 shrink-0 text-fg-tertiary" />
    </summary>
    <div className="pg-index-context-links rounded-md border border-secondary bg-primary p-1">
      <Link href="/" onClick={close} className="block rounded px-2.5 py-2 text-sm text-primary outline-focus-ring hover:bg-primary_hover focus-visible:outline-2">
        {scoped === null ? 'Visão da instalação' : 'Visão da empresa'}
      </Link>
      <Link href={scoped?.length === 1 ? '/empresas/' + encodeURIComponent(scoped[0].id) : '/empresas'} onClick={close}
        className="block rounded px-2.5 py-2 text-sm text-primary outline-focus-ring hover:bg-primary_hover focus-visible:outline-2">
        {scoped?.length === 1 ? 'Detalhes da empresa' : 'Ver empresas'}
      </Link>
    </div>
  </details>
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
      <Avatar size="sm" initials={initials} alt="" />
      <div className="pg-index-profile-name min-w-0 flex-1 wrap-anywhere">
        <p className="text-sm font-semibold text-primary">{identity.name}</p>
        <p className="text-xs text-tertiary">{shell.roles[identity.role ?? 'manager']}</p>
      </div>
      <ButtonUtility size="sm" color="tertiary" icon={LogOut01} tooltip={shell.signOut} isDisabled={signingOut} onPress={signOut} />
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
  const restrictedWrite = !identity.writable && (isCurrent(links.mailboxes.href, pathname) || isCurrent(links.aliases.href, pathname))

  function closeMenu() {
    setMenuOpen(false)
  }

  return <AriaRouter>
    <div className="pg-index" data-collapsed={collapsed} data-menu-open={menuOpen}>
      <a href="#conteudo" className="sr-only z-50 rounded-md bg-brand-solid px-3 py-2 text-sm font-semibold text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        {feedback.skip}
      </a>
      <header className="pg-index-mobile border-b border-secondary bg-primary px-4 py-3 lg:hidden">
        <div className="mb-2 flex items-center justify-between">
          <Link href="/" aria-label={redesignCopy.shell.home} onClick={closeMenu} className="rounded outline-focus-ring focus-visible:outline-2"><Brand /></Link>
          <ButtonUtility ref={menuButton} icon={menuOpen ? XClose : Menu02} color="tertiary"
            aria-label={menuOpen ? redesignCopy.shell.closeMenu : redesignCopy.shell.openMenu} aria-expanded={menuOpen}
            aria-controls="pg-main-navigation" onPress={() => setMenuOpen(open => !open)} />
        </div>
        <Context identity={identity} onNavigate={closeMenu} />
      </header>
      <aside aria-label="Navegação do painel" className="pg-index-sidebar" onKeyDown={event => {
        if (event.key === 'Escape' && menuOpen) { closeMenu(); menuButton.current?.focus() }
      }}>
        <div className="pg-index-brand hidden gap-2 lg:flex">
          <Link href="/" aria-label={redesignCopy.shell.home} className="rounded outline-focus-ring focus-visible:outline-2">
            {collapsed ? <BrandMark /> : <Brand className="pg-index-wordmark" />}
          </Link>
          <ButtonUtility icon={LayoutAlt01} color="tertiary" aria-label={collapsed ? 'Expandir barra lateral' : 'Recolher barra lateral'}
            aria-expanded={!collapsed} aria-controls="pg-main-navigation" onPress={() => setCollapsed(value => !value)} />
        </div>
        <div className="hidden lg:block"><Context identity={identity} /></div>
        <nav id="pg-main-navigation" aria-label={shell.navigation} className="flex flex-col gap-4">
          {navigation(identity.role).map(group => <div key={group.label}>
            <p className="pg-index-nav-group px-2 pb-1 text-xs font-semibold text-tertiary">{group.label}</p>
            <ul className="flex flex-col gap-0.5">
              {group.items.map(item => <li key={item.href}>
                <Tooltip title={item.label} placement="right" isDisabled={!collapsed}>
                  <NavItemBase type="link" href={item.href} icon={item.icon}
                    current={isCurrent(item.href, pathname)} onClick={closeMenu} className="pg-nav-item">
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
        {restrictedWrite && <p className="mb-5 flex items-center gap-2 border-l-2 border-tertiary bg-secondary_subtle px-3 py-2 text-sm text-secondary">
          <Lock01 className="size-4 shrink-0" aria-hidden="true" />{feedback.writes.disabled}
        </p>}
        {children}
      </main>
    </div>
  </AriaRouter>
}

'use client'

import {
  Building07, ChevronRight, ClockRewind, Globe02, HardDrive, HomeLine, Link03, Lock01, LogOut01, Mail01, Menu02, Server01, Settings01, X as CloseIcon,
} from '@untitledui/icons'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState, type FC, type HTMLAttributes, type ReactNode } from 'react'
import { Button as AriaButton, Dialog as AriaDialog, DialogTrigger as AriaDialogTrigger, Modal as AriaModal, ModalOverlay as AriaModalOverlay } from 'react-aria-components'
import { NavItemBase } from '@/components/application/app-navigation/base-components/nav-item'
import { Avatar } from '@/components/base/avatar/avatar'
import { BadgeWithDot } from '@/components/base/badges/badges'
import { ButtonUtility } from '@/components/base/buttons/button-utility'
import { AriaRouter } from '@/components/redesign/aria-router'
import { redesignCopy } from '@/components/redesign/copy'
import { feedback } from '@/i18n/feedback'
import { messages } from '@/i18n/pt-BR'
import { authClient } from '@/lib/auth-client'
import { cx } from '@/utils/cx'
import { Brand } from './brand'

type Identity = { name: string; provider: string; role: 'master' | 'operator' | null; companies: number | null; writable: boolean }
type NavLink = { href: string; label: string; icon: FC<HTMLAttributes<HTMLOrSVGElement>> }
type NavGroup = { label?: string; items: NavLink[] }

const pages = messages.pages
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

/** Mantém a visibilidade por papel do painel: servidores para master/operador, auditoria só para master. */
function navigation(role: Identity['role']): NavGroup[] {
  return [
    { items: [links.overview] },
    { label: messages.shell.inventory, items: [links.companies, links.domains, links.mailboxes, links.aliases, links.storage, ...(role ? [links.servers] : [])] },
    { label: messages.shell.access, items: [...(role === 'master' ? [links.audit] : []), links.settings] },
  ]
}

function isCurrent(href: string, pathname: string) {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`)
}

function SidebarContent({ identity, pathname, onNavigate }: { identity: Identity; pathname: string; onNavigate?: () => void }) {
  const [signingOut, setSigningOut] = useState(false)
  const [failed, setFailed] = useState(false)
  const { shell } = messages

  async function signOut() {
    setSigningOut(true)
    setFailed(false)
    try {
      const result = await authClient.signOut()
      if (!result.error) { window.location.replace('/entrar'); return }
    } catch {
      // A sessão permanece ativa quando a saída falha.
    }
    setFailed(true)
    setSigningOut(false)
  }

  const initials = Array.from(identity.name.trim()).slice(0, 1).join('').toUpperCase() || '?'
  return <div className="flex h-full w-full flex-col overflow-y-auto bg-primary">
    <div className="px-4 pt-5 pb-1">
      <Link href="/" aria-label={redesignCopy.shell.home} onClick={onNavigate}
        className="inline-flex rounded-md outline-focus-ring focus-visible:outline-2 focus-visible:outline-offset-2"><Brand /></Link>
    </div>

    <nav aria-label={shell.navigation} className="mt-5 flex flex-col gap-5 px-3">
      {navigation(identity.role).map((group, index) => <div key={group.label ?? index}>
        {group.label && <p className="px-2 pb-1.5 text-xs font-semibold text-quaternary">{group.label}</p>}
        <ul className="flex flex-col gap-0.5">
          {group.items.map(item => <li key={item.href}>
            <NavItemBase type="link" href={item.href} icon={item.icon} current={isCurrent(item.href, pathname)} onClick={onNavigate}>
              {item.label}
            </NavItemBase>
          </li>)}
        </ul>
      </div>)}
    </nav>

    <div className="mt-auto flex flex-col gap-3 px-3 pt-6 pb-4">
      <section aria-label={shell.installation} className="rounded-lg bg-secondary px-3 py-2.5">
        <p className="text-xs font-medium text-tertiary">{shell.installation}</p>
        <p className="truncate text-sm font-semibold text-primary" title={identity.provider}>{identity.provider}</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <BadgeWithDot type="modern" color="gray" size="sm">
            <span className="sr-only">{feedback.scope.label}: </span>
            {identity.companies === null ? feedback.scope.all : feedback.scope.some(identity.companies)}
          </BadgeWithDot>
          <BadgeWithDot type="modern" color={identity.writable ? 'success' : 'gray'} size="sm">
            {identity.writable ? feedback.writes.enabled : feedback.writes.disabled}
          </BadgeWithDot>
        </div>
      </section>

      <div className="flex items-center gap-3 border-t border-secondary px-1 pt-4">
        <Avatar size="sm" initials={initials} alt="" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-primary" title={identity.name}>{identity.name}</p>
          <p className="truncate text-xs text-tertiary">{shell.roles[identity.role ?? 'manager']}</p>
        </div>
        <ButtonUtility size="sm" color="tertiary" icon={LogOut01} tooltip={shell.signOut} isDisabled={signingOut} onPress={signOut} />
      </div>
      {failed && <p className="px-1 text-sm text-error-primary" role="alert">{messages.api.unavailable}</p>}
    </div>
  </div>
}

function MobileNavigation({ identity, pathname }: { identity: Identity; pathname: string }) {
  const { shell } = redesignCopy
  return <AriaDialogTrigger>
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-secondary bg-primary px-4 lg:hidden">
      <Link href="/" aria-label={shell.home} className="rounded-md outline-focus-ring focus-visible:outline-2 focus-visible:outline-offset-2"><Brand /></Link>
      <AriaButton aria-label={shell.openMenu}
        className="flex items-center justify-center rounded-lg p-2 text-fg-secondary outline-focus-ring hover:bg-primary_hover hover:text-fg-secondary_hover focus-visible:outline-2 focus-visible:outline-offset-2">
        <Menu02 className="size-6" aria-hidden="true" />
      </AriaButton>
    </header>
    <AriaModalOverlay isDismissable className={({ isEntering, isExiting }) => cx(
      'fixed inset-0 z-50 bg-overlay/70 pr-16 lg:hidden',
      isEntering && 'duration-200 ease-out animate-in fade-in',
      isExiting && 'duration-150 ease-in animate-out fade-out',
    )}>
      {({ state }) => <>
        <AriaButton aria-label={shell.closeMenu} onPress={() => state.close()}
          className="fixed top-3 right-3 flex items-center justify-center rounded-lg p-2 text-fg-white/80 outline-focus-ring hover:bg-white/10 hover:text-fg-white focus-visible:outline-2 focus-visible:outline-offset-2">
          <CloseIcon className="size-6" aria-hidden="true" />
        </AriaButton>
        <AriaModal className={({ isEntering, isExiting }) => cx(
          'h-dvh w-full max-w-72 shadow-xl',
          isEntering && 'duration-200 ease-out animate-in slide-in-from-left',
          isExiting && 'duration-150 ease-in animate-out slide-out-to-left',
        )}>
          <AriaDialog aria-label={messages.shell.navigation} className="h-full outline-hidden">
            <SidebarContent identity={identity} pathname={pathname} onNavigate={() => state.close()} />
          </AriaDialog>
        </AriaModal>
      </>}
    </AriaModalOverlay>
  </AriaDialogTrigger>
}

export function Shell({ identity, children }: { identity: Identity; children: ReactNode }) {
  const pathname = usePathname()
  const currentPage = Object.values(links).find(link => isCurrent(link.href, pathname))
  return <AriaRouter>
    <div className="min-h-dvh bg-primary">
      <a href="#conteudo"
        className="sr-only z-50 rounded-lg bg-brand-solid px-3 py-2 text-sm font-semibold text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        {feedback.skip}
      </a>
      <MobileNavigation identity={identity} pathname={pathname} />
      <aside className="hidden border-r border-secondary lg:fixed lg:inset-y-0 lg:left-0 lg:z-20 lg:flex lg:w-64">
        <SidebarContent identity={identity} pathname={pathname} />
      </aside>
      <div className="min-w-0 lg:pl-64">
        {!identity.writable && <p className="flex items-center gap-2 border-b border-secondary bg-secondary_subtle px-4 py-2 text-sm text-tertiary lg:hidden">
          <Lock01 className="size-4 shrink-0 text-fg-quaternary" aria-hidden="true" />{feedback.writes.disabled}
        </p>}
        <main id="conteudo" tabIndex={-1} className="mx-auto w-full max-w-container px-4 pt-6 pb-16 outline-hidden md:px-8 md:pt-8">
          {currentPage && <nav aria-label="Localização no painel" className="mb-4">
            <ol className="flex items-center gap-2 text-sm text-tertiary">
              <li><Link href="/" className="rounded-md outline-focus-ring hover:text-primary focus-visible:outline-2" aria-label={pages.overview.title}>
                <HomeLine className="size-4" aria-hidden="true" />
              </Link></li>
              <li aria-hidden="true"><ChevronRight className="size-3.5 text-fg-quaternary" /></li>
              <li aria-current="page" className="font-medium text-secondary">{currentPage.label}</li>
            </ol>
          </nav>}
          {children}
        </main>
      </div>
    </div>
  </AriaRouter>
}

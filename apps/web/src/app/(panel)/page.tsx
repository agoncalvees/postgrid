import { ArrowUpRight, Building07, Globe02, Server01 } from '@untitledui/icons'
import Link from 'next/link'
import { Suspense, type ComponentType } from 'react'
import { PageHeading } from '@/components/page-heading'
import { Button } from '@/components/base/buttons/button'
import { redesignCopy } from '@/components/redesign/copy'
import { OverviewUsage, OverviewUsageSkeleton } from '@/components/redesign/overview-usage'
import {
  AgentsPanel, CompaniesPanel, DomainsByServer, ManagerDomains, ManagerTasksPanel,
  Onboarding, RecentActivity, WriteState,
  type ActivityRow, type AgentRow, type CompanyRow, type GlobalDomainRow,
  type ManagerDomainRow, type OnboardingStep, type StepState, type TaskItem,
} from '@/components/redesign/overview-panels'
import { auditActionLabel, auditOutcome, auditResourceLabel } from '@/i18n/audit'
import { overviewMessages as text } from '@/i18n/overview'
import { locale, messages } from '@/i18n/pt-BR'
import { requireActor } from '@/server/access'
import { auditPresentation } from '@/server/audit-presentation'
import { listCompanies, listDomains, operationalOverview } from '@/server/inventory'
import { can } from '@/server/permissions'

export const metadata = { title: messages.pages.overview.title }

/** Linhas exibidas na visão geral; o inventário completo fica nas páginas dedicadas. */
const COMPANY_ROWS = 6
const DOMAIN_ROWS = 8
const ACTIVITY_ROWS = 6

const onboardingArt = {
  firstServer: { src: '/images/postgrid/p0/primeiro-servidor.webp', alt: text.onboarding.art.firstServer },
  connected: { src: '/images/postgrid/p0/infraestrutura-conectada.webp', alt: text.onboarding.art.connected },
  organization: { src: '/images/postgrid/p0/boas-vindas-organizacao.webp', alt: text.onboarding.art.organization },
} as const

function companyInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  const first = (word?: string) => (word ? Array.from(word)[0] : '') ?? ''
  return (parts.length > 1 ? first(parts[0]) + first(parts[parts.length - 1]) : first(parts[0])).toUpperCase() || '?'
}

function Metric({ label, value, hint, href, icon: Icon, tone = 'default' }: {
  label: string; value: string; hint: string; href?: string; icon: ComponentType<{ className?: string }>
  tone?: 'default' | 'warning' | 'error'
}) {
  const valueTone = tone === 'error'
    ? 'text-error-primary'
    : tone === 'warning'
      ? 'text-warning-primary'
      : 'text-brand-secondary'
  const counter = <span className={`text-display-xs font-semibold tracking-tight tabular-nums sm:text-display-sm ${valueTone}`}>{value}</span>
  return <div className="flex min-w-0 flex-col gap-1 sm:px-6 sm:first:pl-0 sm:last:pr-0">
    <dt className="flex items-center gap-1.5 text-xs font-medium text-tertiary sm:text-sm">
      <Icon className="size-4 shrink-0 text-fg-brand-primary" aria-hidden="true" />{label}
    </dt>
    <dd className="flex flex-col gap-0.5">
      {href ? <Link href={href} aria-label={`${label}, ${value}. Ver lista`}
        className="flex items-center gap-1.5 self-start rounded-xs outline-focus-ring hover:underline focus-visible:outline-2 focus-visible:outline-offset-2">
        {counter}<ArrowUpRight className="size-4 shrink-0 text-brand-secondary" aria-hidden="true" />
      </Link> : counter}
      <span className="text-xs text-tertiary sm:text-sm">{hint}</span>
    </dd>
  </div>
}

export default async function Dashboard() {
  const actor = await requireActor()
  const serverVisible = can(actor.role, 'servers')
  const auditVisible = can(actor.role, 'audit')

  // Não busca atividade de auditoria nem detalhes de servidores quando o papel não é autorizado.
  const [companies, domains, overview, audit] = await Promise.all([
    listCompanies(actor),
    listDomains(actor),
    operationalOverview(actor),
    auditVisible ? auditPresentation(actor) : Promise.resolve(null),
  ])

  const format = new Intl.NumberFormat(locale)
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short', timeZone: 'UTC' })
  const writable = overview.writes === 'enabled'
  const writeHint = {
    enabled: text.writesOnHint,
    installation_disabled: text.writesInstallationDisabled,
    role_denied: text.writesRoleDenied,
    agent_read_only: text.writesAgentReadOnly,
    agent_unavailable: text.writesAgentUnavailable,
  }[overview.writes]

  const agents: AgentRow[] = serverVisible
    ? overview.servers.map(server => ({
      id: server.id,
      name: server.name,
      domains: text.agentDomains(server.domains),
      health: { tone: server.health, label: text.health[server.health] },
      checkedAt: server.checkedAt ? text.checkedAt(`${date.format(new Date(server.checkedAt))} UTC`) : text.notChecked,
    })).sort((left, right) => Number(right.health.tone === 'unavailable') - Number(left.health.tone === 'unavailable'))
    : []

  const agentsPanel = serverVisible ? <AgentsPanel title={text.agentsTitle} description={text.agentsDescription} rows={agents}
    empty={text.agentsEmpty} allLabel={text.agentsAll} /> : null

  const writeState = <WriteState title={text.writes} state={writable ? text.writesOn : text.writesOff} writable={writable} hint={writeHint} />

  // Estados iniciais / primeiro vínculo: usa exclusivamente ilustrações P0 aprovadas em Corte modular.
  if (overview.domains === 0) {
    if (!serverVisible) {
      const onboarding = text.onboarding.manager
      const companyHref = companies.length === 1 ? `/empresas/${companies[0].id}` : companies.length > 1 ? '/empresas' : undefined
      const companyLabel = companies.length === 1 ? onboarding.companyAction : onboarding.companiesAction
      const managerDescription = companies.length === 1
        ? text.managerDescriptionSingle(companies[0].name)
        : companies.length > 1
          ? text.managerDescriptionMulti(companies.length)
          : text.managerDescriptionEmpty
      return <>
        <PageHeading title={messages.pages.overview.title} description={managerDescription} />
        <div className="flex flex-col gap-6">
          <Onboarding title={onboarding.title} description={onboarding.description}
            artSrc={onboardingArt.organization.src} artAlt={onboardingArt.organization.alt}
            stepsLabel={text.onboarding.steps} steps={[]}
            action={companyHref ? { label: companyLabel, href: companyHref, color: 'primary' } : { label: onboarding.securityAction, href: '/configuracoes', color: 'secondary' }}
            secondaryAction={companyHref ? { label: onboarding.securityAction, href: '/configuracoes' } : undefined} />
          {writeState}
        </div>
      </>
    }

    const onboarding = text.onboarding
    const hasServers = overview.servers.length > 0
    const hasRespondingAgent = overview.servers.some(server => server.health === 'ok' || server.health === 'read_only')
    // infraestrutura-conectada somente quando há ao menos um agente que respondeu e zero domínios.
    const art = hasRespondingAgent ? onboardingArt.connected : onboardingArt.firstServer
    let steps: OnboardingStep[] = []
    if (actor.role === 'master') {
      const done = { server: hasServers, company: companies.length > 0, domain: false }
      const order = ['server', 'company', 'domain'] as const
      const next = order.find(key => !done[key])
      steps = order.map(key => {
        const state: StepState = done[key] ? 'done' : key === next ? 'current' : 'todo'
        const copy = onboarding[key]
        return {
          id: key, title: copy.title, hint: copy.hint, state, stateLabel: onboarding.state[state],
          action: { label: copy.action, href: copy.href },
        }
      })
    }
    const copy = actor.role === 'master'
      ? (hasRespondingAgent ? onboarding.master : hasServers ? onboarding.agentPending : onboarding.firstServer)
      : (hasRespondingAgent ? onboarding.operator : onboarding.operatorNoServers)
    return <>
      <PageHeading title={messages.pages.overview.title} description={text.globalDescription} />
      <div className="flex flex-col gap-6">
        <Onboarding title={copy.title} description={copy.description}
          artSrc={art.src} artAlt={art.alt}
          stepsLabel={onboarding.steps} steps={steps}
          action={actor.role === 'operator' ? { label: onboarding.operator.action, href: '/servidores', color: 'secondary' } : undefined} />
        {hasServers && agentsPanel}
        {writeState}
      </div>
    </>
  }

  // Visão do gestor de empresa: sem nomes, contagens ou IDs de servidor e sem consulta de auditoria.
  if (!serverVisible) {
    const managerDescription = companies.length === 1
      ? text.managerDescriptionSingle(companies[0].name)
      : companies.length > 1
        ? text.managerDescriptionMulti(companies.length)
        : text.managerDescriptionEmpty
    const domainRows: ManagerDomainRow[] = domains.slice(0, DOMAIN_ROWS).map((item, index) => ({
      id: `${item.companyId}/${item.name}/${index}`,
      domain: item.name,
      company: item.company,
    }))
    const companyHref = companies.length === 1 ? `/empresas/${companies[0].id}` : '/empresas'
    const tasks: TaskItem[] = [
      {
        id: 'aliases',
        title: text.tasks.aliases.title,
        description: writable ? text.tasks.aliases.writable : text.tasks.aliases.readOnly,
        href: '/aliases',
        icon: 'aliases',
      },
      {
        id: 'storage',
        title: text.tasks.storage.title,
        description: text.tasks.storage.description,
        href: '/armazenamento',
        icon: 'storage',
      },
      {
        id: 'domains',
        title: text.tasks.domains.title,
        description: text.tasks.domains.description,
        href: '/dominios',
        icon: 'domains',
      },
      {
        id: 'company',
        title: companies.length === 1 ? text.tasks.company.singleTitle : text.tasks.company.multiTitle,
        description: text.tasks.company.description,
        href: companyHref,
        icon: 'company',
      },
      {
        id: 'security',
        title: text.tasks.security.title,
        description: actor.twoFactorEnabled ? text.tasks.security.active : text.tasks.security.pending,
        href: '/configuracoes',
        icon: 'security',
        badge: actor.twoFactorEnabled ? messages.settings.enabled : messages.settings.disabled,
      },
    ]

    return <>
      <PageHeading title={messages.pages.overview.title} description={managerDescription}
        actions={<Button size="sm" color="secondary" href="/caixas-postais">{text.viewMailboxes}</Button>} />

      {writeState}

      <section aria-labelledby="overview-status" className="mb-8 border-y border-secondary py-4 md:py-5">
        <h2 id="overview-status" className="sr-only">{text.status}</h2>
        <dl className="grid grid-cols-2 gap-3 divide-x divide-secondary sm:gap-0">
          <Metric label={messages.pages.domains.title} value={format.format(domains.length)} href="/dominios" icon={Globe02}
            hint={text.managerDomainsHint(companies.length)} />
          <Metric label={companies.length === 1 ? text.companySingleLabel : text.companyMultiLabel}
            value={format.format(companies.length)} href={companyHref} icon={Building07}
            hint={companies.length === 1 ? companies[0].name : text.companiesLinkHint} />
        </dl>
      </section>

      <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_320px] xl:gap-10 2xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-8">
          <Suspense fallback={<OverviewUsageSkeleton />}>
            <OverviewUsage actor={actor} domains={domains} />
          </Suspense>
          <ManagerDomains title={text.managerDomainsTitle} rows={domainRows} total={domains.length}
            allLabel={text.managerDomainsAll}
            description={text.managerDomainsDescription(domainRows.length, domains.length)}
            labels={{
              domain: messages.labels.domain, company: messages.labels.company, shortcuts: text.shortcuts,
              mailboxes: messages.pages.mailboxes.title, aliases: text.aliases, empty: text.noDomains,
            }} />
        </div>
        <div>
          <ManagerTasksPanel title={text.managerTasksTitle} description={text.managerTasksDescription(writable)} tasks={tasks} />
        </div>
      </div>
    </>
  }

  // Visão global (master / operador): empresas com links /empresas/{id}, agentes, amostra e auditoria quando autorizada.
  const perServer = new Map<string, { name: string; domains: typeof domains }>()
  for (const item of domains) {
    const entry = perServer.get(item.serverId) ?? { name: item.server, domains: [] }
    entry.domains.push(item)
    perServer.set(item.serverId, entry)
  }
  const allDomainRows = [...perServer].flatMap(([id, entry]): GlobalDomainRow[] => entry.domains.map((item, index) => ({
    id: `${id}/${item.name}`,
    server: entry.name,
    serverFirst: index === 0,
    domain: item.name,
    company: item.company,
    scope: new URLSearchParams({ server: item.serverId, domain: item.name }).toString(),
  })))
  const domainRows = allDomainRows.slice(0, DOMAIN_ROWS)

  const domainsPerCompany = new Map<string, string[]>()
  for (const item of domains) {
    const list = domainsPerCompany.get(item.companyId) ?? []
    list.push(item.name)
    domainsPerCompany.set(item.companyId, list)
  }
  const companyRows: CompanyRow[] = companies.slice(0, COMPANY_ROWS).map(item => {
    const linked = domainsPerCompany.get(item.id) ?? []
    return {
      id: item.id,
      initials: companyInitials(item.name),
      name: item.name,
      subtitle: linked[0] ?? item.slug,
      domainsLabel: text.companyDomains(linked.length),
      href: `/empresas/${item.id}`,
    }
  })

  const totalServers = overview.servers.length
  const responded = overview.servers.filter(server => server.health === 'ok' || server.health === 'read_only').length
  const agentsTone: 'default' | 'warning' | 'error' = totalServers === 0
    ? 'default'
    : responded === 0
      ? 'error'
      : responded < totalServers
        ? 'warning'
        : 'default'
  const agentsMetricValue = totalServers === 0
    ? format.format(0)
    : responded === 0
      ? text.agentsUnavailableValue
      : `${format.format(responded)} de ${format.format(totalServers)}`
  const agentsMetricHint = totalServers === 0
    ? text.agentsEmpty
    : responded === 0
      ? text.agentsUnavailableHint(totalServers)
      : responded < totalServers
        ? text.agentsPartial(responded, totalServers)
        : text.agentsResponded(responded, totalServers)

  // Somente negadas, recusadas, falhas e sem confirmação contam como pendência; iniciadas ou sem descrição, não.
  const failures = audit?.filter(event => ['error', 'warning'].includes(auditOutcome(event.result).color)) ?? []
  const activity: ActivityRow[] = (audit ?? []).slice(0, ACTIVITY_ROWS).map(event => ({
    id: String(event.id),
    action: auditActionLabel(event.action, event.result),
    detail: text.activityBy(event.resourceName ?? auditResourceLabel(event.action), event.actorName),
    date: `${date.format(event.time)} UTC`,
    dateTime: event.time.toISOString(),
    outcome: auditOutcome(event.result),
  }))

  return <>
    <PageHeading title={messages.pages.overview.title} description={text.globalDescription} />

    {writeState}

    <section aria-labelledby="overview-status" className="mb-8 border-y border-secondary py-4 md:py-5">
      <h2 id="overview-status" className="sr-only">{text.status}</h2>
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-0 sm:divide-x sm:divide-secondary">
        <Metric label={messages.pages.companies.title} value={format.format(companies.length)} icon={Building07}
          hint={overview.scope.companies === 'all' ? text.scopeAll : text.scopeSome(overview.scope.companies)} />
        <Metric label={messages.pages.domains.title} value={format.format(overview.domains)} href="/dominios" icon={Globe02}
          hint={redesignCopy.overview.domainsHint(perServer.size)} />
        <Metric label={text.agentsRespondedLabel} value={agentsMetricValue} href="/servidores" icon={Server01}
          tone={agentsTone} hint={agentsMetricHint} />
      </dl>
    </section>

    <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_320px] xl:gap-10 2xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="flex flex-col gap-8 xl:col-start-2 xl:row-start-1">
        {agentsPanel}
        {audit && <RecentActivity title={text.activityTitle} allLabel={text.auditAll} rows={activity} empty={text.activityEmpty}
          targetLabel={text.activityTarget}
          summary={audit.length === 0 ? text.activityDescription : failures.length === 0 ? text.auditClean(audit.length) : text.auditIssues(failures.length, audit.length)} />}
      </div>
      <div className="flex min-w-0 flex-col gap-8 xl:col-start-1 xl:row-start-1">
        <CompaniesPanel title={text.companiesTitle}
          description={text.companiesDescription(companyRows.length, companies.length)}
          rows={companyRows} total={companies.length} allLabel={text.companiesAll} empty={text.companiesEmpty} />
        <Suspense fallback={<OverviewUsageSkeleton />}>
          <OverviewUsage actor={actor} domains={domains} />
        </Suspense>
        <DomainsByServer title={text.domainsTitle} rows={domainRows} total={allDomainRows.length} allLabel={text.domainsAll}
          description={text.domainsDescription(domainRows.length, allDomainRows.length)}
          labels={{
            server: messages.labels.server, domain: messages.labels.domain, company: messages.labels.company, shortcuts: text.shortcuts,
            mailboxes: messages.pages.mailboxes.title, aliases: text.aliases, empty: text.noDomains,
          }} />
      </div>
    </div>
  </>
}

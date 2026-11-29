import { Building07, Globe02 } from '@untitledui/icons'
import Link from 'next/link'
import type { ComponentType } from 'react'
import { PageHeading } from '@/components/page-heading'
import { Button } from '@/components/base/buttons/button'
import {
  AgentsPanel, Onboarding, RecentActivity, WriteState,
  type ActivityRow, type AgentRow, type OnboardingStep, type StepState,
} from '@/components/redesign/overview-panels'
import { auditActionLabel, auditOutcome, auditResourceLabel } from '@/i18n/audit'
import { overviewMessages as text } from '@/i18n/overview'
import { locale, messages } from '@/i18n/pt-BR'
import { requireActor } from '@/server/access'
import { auditPresentation } from '@/server/audit-presentation'
import { listCompanies, operationalOverview } from '@/server/inventory'
import { can } from '@/server/permissions'

export const metadata = { title: messages.pages.overview.title }

const format = new Intl.NumberFormat(locale)

const onboardingArt = {
  firstServer: { src: '/images/postgrid/p0/primeiro-servidor.webp', alt: text.onboarding.art.firstServer },
  connected: { src: '/images/postgrid/p0/infraestrutura-conectada.webp', alt: text.onboarding.art.connected },
} as const

function Metric({ label, value, href, icon: Icon }: {
  label: string; value: number; href: string; icon: ComponentType<{ className?: string }>
}) {
  return <div className="flex min-w-0 flex-col gap-1 sm:px-6 sm:first:pl-0 sm:last:pr-0">
    <dt className="flex items-center gap-1.5 text-sm font-medium text-tertiary">
      <Icon className="size-4 shrink-0 text-fg-brand-primary" aria-hidden="true" />{label}
    </dt>
    <dd>
      <Link href={href} aria-label={`${label}, ${format.format(value)}`}
        className="rounded-xs text-display-xs font-semibold text-brand-secondary tabular-nums outline-focus-ring hover:underline focus-visible:outline-2 focus-visible:outline-offset-2">
        {format.format(value)}
      </Link>
    </dd>
  </div>
}

export default async function Dashboard() {
  const actor = await requireActor()
  const serverVisible = can(actor.role, 'servers')
  const [companies, overview] = await Promise.all([serverVisible ? listCompanies(actor) : [], operationalOverview(actor)])
  const writable = overview.writes === 'enabled'
  const writeHint = {
    enabled: undefined,
    installation_disabled: text.writesInstallationDisabled,
    role_denied: text.writesRoleDenied,
    agent_read_only: text.writesAgentReadOnly,
    agent_unavailable: text.writesAgentUnavailable,
  }[overview.writes]
  const writeState = !writable && <WriteState hint={writeHint} />
  const title = messages.pages.overview.title

  if (!serverVisible) {
    return <>
      <PageHeading title={title} />
      {writeState}
      <section aria-labelledby="overview-manager-domains" className="mb-6 flex flex-wrap items-center justify-between gap-4 border-y border-secondary py-4">
        <div className="min-w-0">
          <h2 id="overview-manager-domains" className="text-lg font-semibold tracking-tight text-primary">{text.managerDomainsTitle}</h2>
          <p className="mt-0.5 text-sm text-tertiary">{text.managerDomains(overview.domains)}</p>
        </div>
        {overview.domains > 0 && <Button size="sm" color="secondary" href="/dominios">{text.viewDomains}</Button>}
      </section>
      {overview.domains === 0
        ? <p className="max-w-prose text-sm text-pretty text-tertiary">{text.noDomains}</p>
        : <section aria-labelledby="overview-mail" className="border-y border-secondary py-5">
          <h2 id="overview-mail" className="mb-3 text-lg font-semibold text-primary">E-mail</h2>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" color="primary" href="/caixas-postais">{messages.pages.mailboxes.title}</Button>
            <Button size="sm" color="secondary" href="/aliases">Aliases</Button>
            <Button size="sm" color="secondary" href="/armazenamento">Armazenamento</Button>
          </div>
        </section>}
    </>
  }

  const agents: AgentRow[] = overview.servers.map(server => ({
    id: server.id,
    name: server.name,
    health: { tone: server.health, label: text.health[server.health] },
    checkedAt: server.checkedAt,
  })).sort((left, right) => Number(right.health.tone === 'unavailable') - Number(left.health.tone === 'unavailable'))

  const agentsPanel = <AgentsPanel title={text.agentsTitle} description={text.agentsDescription} rows={agents} empty={text.agentsEmpty}
    allLabel={text.agentsAll} notChecked={text.notChecked} moreLabel={text.agentsMore(agents.length)} />

  if (overview.domains === 0) {
    const onboarding = text.onboarding
    const hasServers = overview.servers.length > 0
    const hasRespondingAgent = overview.servers.some(server => server.health === 'ok' || server.health === 'read_only')
    const art = hasRespondingAgent ? onboardingArt.connected : onboardingArt.firstServer
    let steps: OnboardingStep[] = []
    if (actor.role === 'master') {
      const done = { server: hasServers, company: companies.length > 0, domain: false }
      const order = ['server', 'company', 'domain'] as const
      const next = order.find(key => !done[key])
      steps = order.map(key => {
        const state: StepState = done[key] ? 'done' : key === next ? 'current' : 'todo'
        const copy = onboarding[key]
        return { id: key, title: copy.title, hint: copy.hint, state, stateLabel: onboarding.state[state], action: { label: copy.action, href: copy.href } }
      })
    }
    const copy = actor.role === 'master'
      ? (hasRespondingAgent ? onboarding.master : hasServers ? onboarding.agentPending : onboarding.firstServer)
      : (hasRespondingAgent ? onboarding.operator : onboarding.operatorNoServers)
    return <>
      <PageHeading title={title} />
      <div className="flex flex-col gap-6">
        <Onboarding title={copy.title} description={copy.description} artSrc={art.src} artAlt={art.alt}
          stepsLabel={onboarding.steps} steps={steps}
          action={actor.role === 'operator' ? { label: onboarding.operator.action, href: '/servidores', color: 'secondary' } : undefined} />
        {hasServers && agentsPanel}
        {writeState}
      </div>
    </>
  }

  const audit = can(actor.role, 'audit') ? await auditPresentation(actor) : null
  const failures = audit?.filter(event => ['error', 'warning'].includes(auditOutcome(event.result).color)) ?? []
  const activity: ActivityRow[] = failures.slice(0, 4).map(event => ({
    id: String(event.id),
    action: auditActionLabel(event.action, event.result),
    detail: text.activityBy(event.resourceName ?? auditResourceLabel(event.action), event.actorName),
    dateTime: event.time.toISOString(),
    outcome: auditOutcome(event.result),
  }))

  return <>
    <PageHeading title={title}
      actions={<Button size="sm" color="primary" href="/caixas-postais">{messages.pages.mailboxes.title}</Button>} />
    {writeState}
    <section aria-label={text.status} className="mb-8 border-y border-secondary py-4 md:py-5">
      <dl className="grid grid-cols-2 gap-3 divide-x divide-secondary sm:gap-0">
        <Metric label={messages.pages.companies.title} value={companies.length} href="/empresas" icon={Building07} />
        <Metric label={messages.pages.domains.title} value={overview.domains} href="/dominios" icon={Globe02} />
      </dl>
    </section>
    <div className="grid items-start gap-8 lg:grid-cols-2">
      {agentsPanel}
      {audit && <RecentActivity title={text.activityTitle} allLabel={text.auditAll} rows={activity}
        empty={audit.length ? text.auditClean(audit.length) : text.activityEmpty} targetLabel={text.activityTarget}
        summary={failures.length > activity.length ? text.auditIssues(failures.length, audit.length, activity.length) : undefined} />}
    </div>
  </>
}

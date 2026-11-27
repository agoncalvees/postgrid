import Link from 'next/link'
import type { ReactNode } from 'react'
import { PageHeading } from '@/components/page-heading'
import { redesignCopy } from '@/components/redesign/copy'
import { DomainsByServer, RecentAudit, type DomainRow } from '@/components/redesign/overview-panels'
import { overviewMessages as text } from '@/i18n/overview'
import { locale, messages } from '@/i18n/pt-BR'
import { requireActor } from '@/server/access'
import { listAudit, listCompanies, listDomains, operationalOverview } from '@/server/inventory'

export const metadata = { title: messages.pages.overview.title }

function Metric({ label, value, hint, href, tone }: { label: string; value: ReactNode; hint: ReactNode; href?: string; tone?: 'write' | 'read' }) {
  return <div className="flex min-w-0 flex-col gap-2 bg-primary px-4 py-4 md:px-5 md:py-5">
    <dt className="text-sm font-medium text-tertiary">{label}</dt>
    <dd className="flex flex-col gap-2">
      <span className={tone === 'write' ? 'text-lg font-semibold text-success-primary md:text-display-xs' : tone === 'read' ? 'text-lg font-semibold text-primary md:text-display-xs' : 'text-display-xs font-semibold text-primary tabular-nums md:text-display-sm'}>{value}</span>
      <span className="text-sm text-tertiary">{hint}</span>
      {href && <Link href={href} aria-label={`${redesignCopy.overview.open} ${label}`}
        className="self-start rounded-xs text-sm font-semibold text-brand-secondary outline-focus-ring hover:text-brand-secondary_hover hover:underline focus-visible:outline-2 focus-visible:outline-offset-2">
        {redesignCopy.overview.open}
      </Link>}
    </dd>
  </div>
}

export default async function Dashboard() {
  const actor = await requireActor()
  const [companies, domains, overview, audit] = await Promise.all([
    listCompanies(actor), listDomains(actor), operationalOverview(actor), listAudit(actor),
  ])
  const format = new Intl.NumberFormat(locale)
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short', timeZone: 'UTC' })
  const serverVisible = actor.role !== null
  const writable = overview.writes === 'enabled'
  const writeHint = {
    enabled: text.writesOnHint,
    installation_disabled: text.writesInstallationDisabled,
    role_denied: text.writesRoleDenied,
    agent_read_only: text.writesAgentReadOnly,
    agent_unavailable: text.writesAgentUnavailable,
  }[overview.writes]

  type Entry = { name: string; domains: typeof domains; health?: DomainRow['health'] }
  const perServer = new Map<string, Entry>()
  for (const server of overview.servers) perServer.set(server.id, {
    name: server.name, domains: [],
    health: { tone: server.health, label: text.health[server.health], checkedAt: server.checkedAt ? text.checkedAt(date.format(new Date(server.checkedAt))) : undefined },
  })
  for (const item of domains) {
    const entry = perServer.get(item.serverId) ?? { name: item.server, domains: [] }
    entry.domains.push(item)
    perServer.set(item.serverId, entry)
  }
  const rows = [...perServer].flatMap(([id, entry]): DomainRow[] => entry.domains.length === 0
    ? [{ id, server: entry.name, serverFirst: true, health: serverVisible ? entry.health : undefined }]
    : entry.domains.map((item, index) => ({
      id: `${id}/${item.name}`, server: entry.name, serverFirst: index === 0, health: serverVisible ? entry.health : undefined,
      domain: item.name, company: item.company, scope: new URLSearchParams({ server: item.serverId, domain: item.name }).toString(),
    })))

  const healthy = overview.servers.filter(server => server.health === 'ok').length
  const failures = audit?.filter(event => event.result !== 'success') ?? []
  const auditResult = (result: string) => result === 'denied' ? messages.labels.denied : result === 'unavailable' ? messages.labels.unavailable : result

  return <>
    <PageHeading {...messages.pages.overview} />

    <section aria-labelledby="overview-status" className="mb-6 overflow-hidden rounded-xl bg-primary shadow-xs ring-1 ring-secondary ring-inset">
      <h2 id="overview-status" className="sr-only">{text.status}</h2>
      <dl className="grid grid-cols-2 gap-px bg-border-secondary xl:grid-cols-4">
        <Metric label={messages.pages.companies.title} value={format.format(companies.length)} href="/empresas"
          hint={overview.scope.companies === 'all' ? text.scopeAll : text.scopeSome(overview.scope.companies)} />
        <Metric label={messages.pages.domains.title} value={format.format(overview.domains)} href="/dominios"
          hint={redesignCopy.overview.domainsHint(perServer.size)} />
        <Metric label={text.agents} value={format.format(serverVisible ? overview.servers.length : perServer.size)}
          href={serverVisible ? '/servidores' : undefined}
          hint={serverVisible ? redesignCopy.overview.serversHealthy(healthy, overview.servers.length) : text.agentsManager} />
        <Metric label={text.writes} value={writable ? text.writesOn : text.writesOff} tone={writable ? 'write' : 'read'} hint={writeHint} />
      </dl>
    </section>

    <div className="flex flex-col gap-6">
      <DomainsByServer title={text.byServer} rows={rows}
        description={`${messages.shell.roles[actor.role ?? 'manager']} · ${actor.provider.name}`}
        labels={{
          server: messages.labels.server, domain: messages.labels.domain, company: messages.labels.company, shortcuts: text.shortcuts,
          mailboxes: messages.pages.mailboxes.title, aliases: text.aliases, storage: text.storage, empty: text.noDomains, serverEmpty: text.serverEmpty,
        }} />

      {audit && <RecentAudit title={text.audit} allLabel={text.auditAll}
        summary={failures.length === 0 ? text.auditClean(audit.length) : text.auditIssues(failures.length, audit.length)}
        labels={{ date: `${messages.labels.date} (UTC)`, action: messages.labels.action, target: messages.labels.target, result: messages.labels.result }}
        rows={failures.slice(0, 5).map(event => ({
          id: String(event.id), date: date.format(event.time), target: event.target, result: auditResult(event.result),
          action: event.action === 'mailboxes.read' ? messages.labels.read : event.action,
        }))} />}
    </div>
  </>
}

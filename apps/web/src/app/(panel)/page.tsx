import Link from 'next/link'
import { ArrowUpRight, Building2, Globe2, Lock, PenLine, Server } from 'lucide-react'
import { PageHeading } from '@/components/page-heading'
import { Table, TableCell, TableHead } from '@/components/ui/table'
import { overviewMessages as text } from '@/i18n/overview'
import { locale, messages } from '@/i18n/pt-BR'
import { requireActor } from '@/server/access'
import { listAudit, listCompanies, listDomains, listServers } from '@/server/inventory'
import { mailWritesEnabled } from '@/server/mail-operations'

export const metadata = { title: messages.pages.overview.title }

export default async function Dashboard() {
  const actor = await requireActor()
  const [companies, domains, servers, audit] = await Promise.all([
    listCompanies(actor), listDomains(actor), listServers(actor), listAudit(actor),
  ])
  const format = new Intl.NumberFormat(locale)
  const writable = mailWritesEnabled(actor)
  const perServer = new Map<string, { name: string; domains: typeof domains }>()
  for (const server of servers ?? []) perServer.set(server.id, { name: server.name, domains: [] })
  for (const item of domains) {
    const entry = perServer.get(item.serverId) ?? { name: item.server, domains: [] }
    entry.domains.push(item)
    perServer.set(item.serverId, entry)
  }
  const failures = audit?.filter(event => event.result !== 'success') ?? []
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short', timeZone: 'UTC' })
  const metrics = [
    { href: '/empresas', label: messages.pages.companies.title, icon: Building2, value: companies.length },
    { href: '/dominios', label: messages.pages.domains.title, icon: Globe2, value: domains.length },
    ...servers ? [{ href: '/servidores', label: messages.pages.servers.title, icon: Server, value: servers.length }] : [],
  ]
  const WriteIcon = writable ? PenLine : Lock

  return <>
    <PageHeading {...messages.pages.overview} />
    <section className="overview-status surface" aria-labelledby="overview-status">
      <h2 id="overview-status" className="sr-only">{text.status}</h2>
      <div><span className="overview-label">{text.writes}</span>
        <strong className="overview-value" data-tone={writable ? 'write' : 'read'}><WriteIcon size={17} aria-hidden="true" />
          {writable ? text.writesOn : text.writesOff}</strong>
        <p>{writable ? text.writesOnHint : text.writesOffHint}</p></div>
      <div><span className="overview-label">{text.scope}</span>
        <strong className="overview-value">{actor.companies === null ? text.scopeAll : text.scopeSome(actor.companies.length)}</strong>
        <p>{messages.shell.roles[actor.role ?? 'manager']} · {actor.provider.name}</p></div>
      <div><span className="overview-label">{text.agents}</span>
        <strong className="overview-value">{servers ? format.format(servers.length) : format.format(perServer.size)}</strong>
        <p>{servers ? <Link className="table-link" href="/servidores">{text.agentsCheck}</Link> : text.agentsManager}</p></div>
    </section>

    <div className="metric-row">
      {metrics.map(({ href, label, icon: Icon, value }) => <Link href={href} key={href} className="metric">
        <span className="dashboard-icon"><Icon size={19} aria-hidden="true" /></span>
        <span>{label}</span><strong>{format.format(value)}</strong>
        <ArrowUpRight size={16} aria-hidden="true" />
      </Link>)}
    </div>

    <section className="surface overview-section" aria-labelledby="overview-domains">
      <h2 id="overview-domains">{text.byServer}</h2>
      {perServer.size === 0 ? <p className="state">{text.noDomains}</p> : <Table aria-label={text.byServer}>
        <thead><tr><TableHead>{messages.labels.server}</TableHead><TableHead>{messages.labels.domain}</TableHead>
          <TableHead>{messages.labels.company}</TableHead><TableHead>{text.shortcuts}</TableHead></tr></thead>
        <tbody>{[...perServer].flatMap(([id, entry]) => entry.domains.length === 0
          ? [<tr key={id}><TableCell>{entry.name}</TableCell><TableCell colSpan={3}>{text.serverEmpty}</TableCell></tr>]
          : entry.domains.map((item, index) => {
            const scope = new URLSearchParams({ server: item.serverId, domain: item.name })
            return <tr key={`${id}/${item.name}`}>
              <TableCell>{index === 0 ? entry.name : <span className="sr-only">{entry.name}</span>}</TableCell>
              <TableCell>{item.name}</TableCell><TableCell>{item.company}</TableCell>
              <TableCell><span className="mail-actions">
                <Link className="table-link" href={`/caixas-postais?${scope}`}>{messages.pages.mailboxes.title}</Link>
                <Link className="table-link" href={`/aliases?${scope}`}>{text.aliases}</Link>
                <Link className="table-link" href="/armazenamento">{text.storage}</Link>
              </span></TableCell>
            </tr>
          }))}</tbody>
      </Table>}
    </section>

    {audit && <section className="surface overview-section" aria-labelledby="overview-audit">
      <h2 id="overview-audit">{text.audit}</h2>
      <p className="state">{failures.length === 0 ? text.auditClean(audit.length) : text.auditIssues(failures.length, audit.length)}</p>
      {failures.length > 0 && <Table aria-label={text.audit}>
        <thead><tr><TableHead>{messages.labels.date} (UTC)</TableHead><TableHead>{messages.labels.action}</TableHead>
          <TableHead>{messages.labels.target}</TableHead><TableHead>{messages.labels.result}</TableHead></tr></thead>
        <tbody>{failures.slice(0, 5).map(event => <tr key={event.id}><TableCell>{date.format(event.time)}</TableCell>
          <TableCell>{event.action === 'mailboxes.read' ? messages.labels.read : event.action}</TableCell><TableCell>{event.target}</TableCell>
          <TableCell>{event.result === 'denied' ? messages.labels.denied : event.result === 'unavailable' ? messages.labels.unavailable : event.result}</TableCell></tr>)}</tbody>
      </Table>}
      <div className="table-footer"><Link className="table-link" href="/auditoria">{text.auditAll}</Link></div>
    </section>}
  </>
}

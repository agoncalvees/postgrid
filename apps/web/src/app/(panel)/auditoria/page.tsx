import { notFound } from 'next/navigation'
import { Catalog } from '@/components/catalog'
import { PageHeading } from '@/components/page-heading'
import { locale, messages } from '@/i18n/pt-BR'
import { requireActor } from '@/server/access'
import { listAudit } from '@/server/inventory'

const page = messages.pages.audit
const labels = messages.labels
const outcomes: Record<string, string> = { success: labels.success, denied: labels.denied, unavailable: labels.unavailable }
export const metadata = { title: page.title }

export default async function Audit() {
  const events = await listAudit(await requireActor())
  if (!events) notFound()
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'medium', timeZone: 'UTC' })
  return <><PageHeading {...page} /><Catalog title={page.title}
    headings={[`${labels.date} (UTC)`, labels.actor, labels.action, labels.target, labels.result]}
    rows={events.map(event => ({ id: event.id, cells: [date.format(event.time), event.actor,
      event.action === 'mailboxes.read' ? labels.read : event.action, event.target, outcomes[event.result] ?? event.result] }))} /></>
}

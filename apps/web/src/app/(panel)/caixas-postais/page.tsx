import { Mailboxes } from '@/components/mailboxes'
import { PageHeading } from '@/components/page-heading'
import { messages } from '@/i18n/pt-BR'
import { requireActor } from '@/server/access'
import { mailWritesEnabled } from '@/server/mail-operations'
import { listDomains } from '@/server/inventory'

const page = messages.pages.mailboxes
export const metadata = { title: page.title }

export default async function MailboxPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [actor, params] = await Promise.all([requireActor(), searchParams])
  const domains = await listDomains(actor)
  const requested = typeof params.server === 'string' && typeof params.domain === 'string'
    ? `${params.server}/${params.domain}` : ''
  const first = domains[0]
  const selected = domains.some(item => `${item.serverId}/${item.name}` === requested)
    ? requested : first && `${first.serverId}/${first.name}`
  return <><PageHeading title={page.title} />{selected
    ? <Mailboxes key={selected} domains={domains} initial={selected} writable={mailWritesEnabled(actor)} showServer={actor.role !== null} />
    : <p className="empty">{messages.labels.noDomains}</p>}</>
}

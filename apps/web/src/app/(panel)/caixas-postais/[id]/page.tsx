import { browserScope, resourceParam } from '@postgrid/contracts'
import Link from 'next/link'
import { MailboxDetail } from '@/components/mailbox-actions'
import { PageHeading } from '@/components/page-heading'
import { Failure } from '@/components/ui/state'
import { feedback } from '@/i18n/feedback'
import { mailManagement } from '@/i18n/mail-management'
import { messages } from '@/i18n/pt-BR'
import { requireActor } from '@/server/access'
import { listDomains } from '@/server/inventory'
import { mailWritesEnabled } from '@/server/mail-operations'

export const metadata = { title: mailManagement.details }

export default async function MailboxDetailPage({ params, searchParams }: {
  params: Promise<{ id: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const [actor, { id }, query] = await Promise.all([requireActor(), params, searchParams])
  const scope = browserScope.safeParse({ server: query.server, domain: query.domain })
  const mailbox = resourceParam.safeParse(id)
  const invalid = !scope.success || !mailbox.success
  const domain = scope.success && mailbox.success
    ? (await listDomains(actor)).find(item => item.serverId === scope.data.server && item.name === scope.data.domain)
    : undefined
  const back = domain ? `/caixas-postais?${new URLSearchParams({ server: domain.serverId, domain: domain.name })}` : '/caixas-postais'

  return <>
    <Link href={back} className="mb-4 inline-block rounded-sm text-sm font-semibold text-brand-secondary hover:underline focus-visible:outline-2 focus-visible:outline-offset-4">
      ← {messages.pages.mailboxes.title}
    </Link>
    <PageHeading title={mailManagement.details} description={domain ? `${domain.name} · ${domain.server} · ${domain.company}` : ''} />
    {domain && mailbox.success
      ? <MailboxDetail key={`${domain.serverId}/${domain.name}/${mailbox.data}`}
          scope={{ server: domain.serverId, domain: domain.name }} id={mailbox.data} writable={mailWritesEnabled(actor)} />
      : <Failure message={invalid ? feedback.read.invalid : feedback.read.missing} />}
  </>
}

import { Aliases } from '@/components/aliases'
import { PageHeading } from '@/components/page-heading'
import { aliasMessages } from '@/i18n/aliases'
import { requireActor } from '@/server/access'
import { listDomains } from '@/server/inventory'
import { mailWritesEnabled } from '@/server/mail-operations'

export const metadata = { title: aliasMessages.title }

export default async function AliasPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [actor, params] = await Promise.all([requireActor(), searchParams])
  const initial = typeof params.server === 'string' && typeof params.domain === 'string' ? `${params.server}/${params.domain}` : undefined
  return <>
    <PageHeading title={aliasMessages.title} description={aliasMessages.description} />
    <Aliases domains={await listDomains(actor)} writable={mailWritesEnabled(actor)} initial={initial} />
  </>
}

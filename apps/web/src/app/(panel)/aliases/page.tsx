import { Aliases } from '@/components/aliases'
import { PageHeading } from '@/components/page-heading'
import { aliasMessages } from '@/i18n/aliases'
import { requireActor } from '@/server/access'
import { listDomains } from '@/server/inventory'
import { mailWritesEnabled } from '@/server/mail-operations'

export const metadata = { title: aliasMessages.title }

export default async function AliasPage() {
  const actor = await requireActor()
  return <>
    <PageHeading title={aliasMessages.title} description={aliasMessages.description} />
    <Aliases domains={await listDomains(actor)} writable={mailWritesEnabled(actor)} />
  </>
}

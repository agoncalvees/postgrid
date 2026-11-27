import { Aliases } from '@/components/aliases'
import { PageHeading } from '@/components/page-heading'
import { requireActor } from '@/server/access'
import { listDomains } from '@/server/inventory'
import { mailWritesEnabled } from '@/server/mail-operations'

export const metadata = { title: 'Aliases' }

export default async function AliasPage() {
  const actor = await requireActor()
  return <>
    <PageHeading title="Aliases" description="Gerencie encaminhamentos entre endereços do mesmo domínio." />
    <Aliases domains={await listDomains(actor)} writable={mailWritesEnabled(actor)} />
  </>
}

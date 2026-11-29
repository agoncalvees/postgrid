import { PageHeading } from '@/components/page-heading'
import { requireActor } from '@/server/access'
import { listDomains } from '@/server/inventory'
import { Storage } from '@/components/storage'
import { storageMessages } from '@/i18n/storage'

export const metadata = { title: storageMessages.title }

export default async function StoragePage() {
  const actor = await requireActor()
  const domains = await listDomains(actor)
  return <><PageHeading title={storageMessages.title} description={storageMessages.description} />
    <Storage domains={domains} showServer={actor.role !== null} /></>
}

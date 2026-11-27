import { PageHeading } from '@/components/page-heading'
import { requireActor } from '@/server/access'
import { listDomains } from '@/server/inventory'
import { Storage } from '@/components/storage'

export const metadata = { title: 'Armazenamento' }

export default async function StoragePage() {
  const domains = await listDomains(await requireActor())
  return <><PageHeading title="Armazenamento" description="Consumo de disco e tamanho lógico das mensagens conforme a última coleta do agente." />
    <Storage domains={domains} /></>
}

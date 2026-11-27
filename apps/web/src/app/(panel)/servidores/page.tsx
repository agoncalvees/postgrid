import { ServerAdministration } from '@/components/admin/servers'
import { notFound } from 'next/navigation'
import { Catalog } from '@/components/catalog'
import { PageHeading } from '@/components/page-heading'
import { messages } from '@/i18n/pt-BR'
import { requireActor } from '@/server/access'
import { listServers } from '@/server/inventory'

const page = messages.pages.servers
export const metadata = { title: page.title }

export default async function Servers() {
  const actor = await requireActor()
  const servers = await listServers(actor)
  if (!servers) notFound()
  return <><PageHeading {...page} /><Catalog title={page.title} headings={[messages.labels.name]}
    rows={servers.map(server => ({ id: server.id, cells: [server.name] }))} />{actor.role === 'master' && <ServerAdministration servers={servers} />}</>
}

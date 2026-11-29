import { ServerAdministration } from '@/components/admin/servers'
import { notFound } from 'next/navigation'
import { Catalog } from '@/components/catalog'
import { PageHeading } from '@/components/page-heading'
import { locale, messages } from '@/i18n/pt-BR'
import { requireActor } from '@/server/access'
import { listDomains, listServers } from '@/server/inventory'

const page = messages.pages.servers
export const metadata = { title: page.title }

export default async function Servers() {
  const actor = await requireActor()
  const [servers, domains] = await Promise.all([listServers(actor), listDomains(actor)])
  if (!servers) notFound()
  const count = new Intl.NumberFormat(locale)
  return <><PageHeading title={page.title} /><Catalog title={page.title} headings={[messages.labels.name, messages.pages.domains.title]}
    rows={servers.map(server => ({ id: server.id, cells: [server.name,
      count.format(domains.filter(item => item.serverId === server.id).length)] }))} />{actor.role === 'master' && <ServerAdministration servers={servers} />}</>
}

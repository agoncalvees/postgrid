import { Catalog } from '@/components/catalog'
import { PageHeading } from '@/components/page-heading'
import { messages } from '@/i18n/pt-BR'
import { requireActor } from '@/server/access'
import { listDomains } from '@/server/inventory'

const page = messages.pages.domains
const { domain, company, server } = messages.labels
export const metadata = { title: page.title }

export default async function Domains() {
  const domains = await listDomains(await requireActor())
  return <><PageHeading {...page} /><Catalog title={page.title} headings={[domain, company, server]}
    rows={domains.map(item => ({
      id: `${item.serverId}/${item.name}`,
      cells: [{ label: item.name, href: `/caixas-postais?${new URLSearchParams({ server: item.serverId, domain: item.name })}` }, item.company, item.server],
    }))} /></>
}

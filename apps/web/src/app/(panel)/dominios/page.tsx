import { DomainAdministration } from '@/components/admin/domains'
import { listAdminDomains } from '@/server/admin-store'
import { listCompanies, listServers } from '@/server/inventory'
import { Catalog } from '@/components/catalog'
import { PageHeading } from '@/components/page-heading'
import { messages } from '@/i18n/pt-BR'
import { requireActor } from '@/server/access'
import { listDomains } from '@/server/inventory'

const page = messages.pages.domains
const { domain, company, server } = messages.labels
export const metadata = { title: page.title }

export default async function Domains() {
  const actor = await requireActor()
  const domains = await listDomains(actor)
  const admin = actor.role === 'master' ? await Promise.all([listServers(actor), listCompanies(actor), listAdminDomains(actor)]) : null
  const showServer = actor.role !== null
  return <><PageHeading title={page.title} /><Catalog title={page.title} headings={[domain, company, ...(showServer ? [server] : [])]}
    rows={domains.map(item => ({
      id: `${item.serverId}/${item.name}`,
      cells: [{ label: item.name, href: `/caixas-postais?${new URLSearchParams({ server: item.serverId, domain: item.name })}` }, item.company, ...(showServer ? [item.server] : [])],
    }))} />{admin && <DomainAdministration servers={admin[0] ?? []} companies={admin[1]} bindings={admin[2]} />}</>
}

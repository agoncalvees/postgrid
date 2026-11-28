import Image from 'next/image'
import { DomainAdministration } from '@/components/admin/domains'
import { Button } from '@/components/base/buttons/button'
import { Catalog } from '@/components/catalog'
import { PageHeading } from '@/components/page-heading'
import { adminMessages } from '@/i18n/admin-messages'
import { messages } from '@/i18n/pt-BR'
import { requireActor } from '@/server/access'
import { listAdminDomains } from '@/server/admin-store'
import { listCompanies, listDomains, listServers } from '@/server/inventory'
import { can } from '@/server/permissions'

const page = messages.pages.domains
const { domain, company, server } = messages.labels
export const metadata = { title: page.title }

export default async function Domains() {
  const actor = await requireActor()
  const showServers = can(actor.role, 'servers')
  const [domains, admin] = await Promise.all([
    listDomains(actor),
    can(actor.role, 'manage') ? Promise.all([listServers(actor), listCompanies(actor), listAdminDomains(actor)]) : null,
  ])
  return <>
    <PageHeading title={page.title} description={showServers ? page.description : 'Domínios vinculados às suas empresas.'}
      actions={admin && <Button href="#descoberta" size="sm" color="primary">{adminMessages.domains.title}</Button>} />
    {domains.length ? (
      <div className="[&_.data-table_td]:wrap-anywhere [&_.data-table_td]:whitespace-normal">
        <Catalog title={page.title} headings={[domain, company, ...(showServers ? [server] : []), 'Detalhes']}
          rows={domains.map(item => ({
            id: `${item.serverId}/${item.name}`,
            cells: [
              { label: item.name, href: `/caixas-postais?${new URLSearchParams({ server: item.serverId, domain: item.name })}` },
              item.company,
              ...(showServers ? [item.server] : []),
              { label: `Detalhes de ${item.name}`, href: `/dominios/${item.serverId}/${encodeURIComponent(item.name)}` },
            ],
          }))} />
      </div>
    ) : (
      <div className="mx-auto flex w-full max-w-lg flex-col items-center justify-center rounded-xl border border-secondary bg-primary px-4 py-10 text-center">
        <Image src="/images/postgrid/p1/rede-dominios.webp" alt="" width={160} height={160} />
        <h2 className="mt-4 text-md font-semibold text-primary">Nenhum domínio vinculado</h2>
        <p className="mt-1 max-w-80 text-sm text-tertiary">
          {admin ? 'Consulte um servidor cadastrado para vincular um domínio a uma empresa.' : 'Os domínios disponíveis para sua conta aparecerão aqui.'}
        </p>
      </div>
    )}
    {admin && <DomainAdministration servers={admin[0] ?? []} companies={admin[1]} bindings={admin[2]} />}
  </>
}

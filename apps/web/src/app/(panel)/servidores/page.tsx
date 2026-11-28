import Image from 'next/image'
import { notFound } from 'next/navigation'
import { ServerRegistration } from '@/components/admin/servers'
import { Button } from '@/components/base/buttons/button'
import { Catalog } from '@/components/catalog'
import { PageHeading } from '@/components/page-heading'
import { adminMessages } from '@/i18n/admin-messages'
import { locale, messages } from '@/i18n/pt-BR'
import { requireActor } from '@/server/access'
import { listDomains, listServers } from '@/server/inventory'
import { can } from '@/server/permissions'

const page = messages.pages.servers
export const metadata = { title: page.title }

export default async function Servers() {
  const actor = await requireActor()
  if (!can(actor.role, 'servers')) notFound()
  const [servers, domains] = await Promise.all([listServers(actor), listDomains(actor)])
  if (!servers) notFound()
  const isMaster = can(actor.role, 'manage')
  const count = new Intl.NumberFormat(locale)
  const linked = new Map<string, number>()
  for (const domain of domains) linked.set(domain.serverId, (linked.get(domain.serverId) ?? 0) + 1)
  return <>
    <PageHeading {...page} actions={isMaster && <Button href="#cadastro" size="sm" color="primary">{adminMessages.servers.title}</Button>} />
    {servers.length ? (
      <div className="[&_.data-table_td]:wrap-anywhere [&_.data-table_td]:whitespace-normal">
        <Catalog title={page.title} headings={[messages.labels.name, 'Domínios vinculados']}
          rows={servers.map(server => ({ id: server.id, cells: [
            { label: server.name, href: `/servidores/${server.id}` }, count.format(linked.get(server.id) ?? 0),
          ] }))} />
      </div>
    ) : (
      <div className="mx-auto flex w-full max-w-lg flex-col items-center justify-center rounded-xl border border-secondary bg-primary px-4 py-10 text-center">
        <Image src="/images/postgrid/p0/primeiro-servidor.webp" alt="" width={160} height={160} />
        <h2 className="mt-4 text-md font-semibold text-primary">Nenhum servidor cadastrado</h2>
        <p className="mt-1 max-w-80 text-sm text-tertiary">
          {isMaster ? 'Cadastre um servidor para descobrir e vincular seus domínios.' : 'Os servidores cadastrados na instalação aparecerão aqui.'}
        </p>
      </div>
    )}
    {isMaster && <ServerRegistration />}
  </>
}

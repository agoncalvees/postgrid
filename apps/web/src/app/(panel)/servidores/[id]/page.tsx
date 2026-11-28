import { ArrowLeft } from '@untitledui/icons'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ServerConnectivity } from '@/components/admin/servers'
import { Catalog } from '@/components/catalog'
import { PageHeading } from '@/components/page-heading'
import { messages } from '@/i18n/pt-BR'
import { requireActor } from '@/server/access'
import { listDomains, listServers } from '@/server/inventory'
import { can } from '@/server/permissions'

export const metadata = { title: 'Detalhe do servidor' }

export default async function ServerDetail({ params }: { params: Promise<{ id: string }> }) {
  const [actor, { id }] = await Promise.all([requireActor(), params])
  if (!can(actor.role, 'servers')) notFound()
  const server = (await listServers(actor))?.find(item => item.id === id)
  if (!server) notFound()

  const domains = (await listDomains(actor)).filter(item => item.serverId === server.id)
  return <>
    <nav aria-label="Voltar à lista de servidores" className="mb-4 md:mb-6">
      <Link href="/servidores" className="inline-flex items-center gap-1.5 text-sm font-medium text-tertiary hover:text-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary">
        <ArrowLeft className="size-4" aria-hidden="true" />
        Servidores
      </Link>
    </nav>
    <div className="wrap-anywhere">
      <PageHeading title={server.name} description="Servidor de e-mail cadastrado nesta instalação." />
    </div>
    <section aria-labelledby="server-domains">
      <h2 id="server-domains" className="mb-3 text-lg font-semibold text-primary">Domínios vinculados</h2>
      {domains.length ? (
        <div className="[&_.data-table_td]:wrap-anywhere [&_.data-table_td]:whitespace-normal">
          <Catalog title="Domínios vinculados" headings={[messages.labels.domain, messages.labels.company]}
            rows={domains.map(domain => ({ id: domain.name, cells: [
              { label: domain.name, href: `/dominios/${server.id}/${encodeURIComponent(domain.name)}` },
              domain.company,
            ] }))} />
        </div>
      ) : (
        <p className="rounded-xl border border-secondary bg-primary p-4 text-sm text-tertiary">
          Nenhum domínio vinculado a este servidor.
        </p>
      )}
    </section>
    {can(actor.role, 'manage') && <ServerConnectivity serverId={server.id} />}
  </>
}

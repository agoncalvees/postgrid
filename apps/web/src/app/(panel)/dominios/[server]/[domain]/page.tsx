import { ArrowLeft } from '@untitledui/icons'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Button } from '@/components/base/buttons/button'
import { PageHeading } from '@/components/page-heading'
import { requireActor } from '@/server/access'
import { listDomains } from '@/server/inventory'
import { can } from '@/server/permissions'

export const metadata = { title: 'Detalhe do domínio' }

export default async function DomainDetail({ params }: { params: Promise<{ server: string; domain: string }> }) {
  const [actor, { server, domain }] = await Promise.all([requireActor(), params])
  const item = (await listDomains(actor)).find(item => item.serverId === server && item.name === domain)
  if (!item) notFound()

  const scope = new URLSearchParams({ server: item.serverId, domain: item.name })
  return <>
    <nav aria-label="Voltar à lista de domínios" className="mb-4 md:mb-6">
      <Link href="/dominios" className="inline-flex items-center gap-1.5 text-sm font-medium text-tertiary hover:text-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary">
        <ArrowLeft className="size-4" aria-hidden="true" />
        Domínios
      </Link>
    </nav>
    <div className="wrap-anywhere">
      <PageHeading title={item.name} description="Acesse as caixas postais e os aliases deste domínio."
        actions={<>
          <Button href={`/caixas-postais?${scope}`} color="primary" size="sm">Caixas postais</Button>
          <Button href={`/aliases?${scope}`} color="secondary" size="sm">Aliases</Button>
        </>} />
    </div>
    <section aria-labelledby="domain-binding" className="rounded-xl border border-secondary bg-primary p-4 sm:p-5">
      <h2 id="domain-binding" className="mb-3 text-lg font-semibold text-primary">Vínculo do domínio</h2>
      <dl className="grid gap-4 sm:grid-cols-2">
        <div>
          <dt className="text-sm text-tertiary">Empresa</dt>
          <dd className="mt-1 text-sm font-medium wrap-anywhere">
            <Link className="table-link" href={`/empresas/${item.companyId}`}>{item.company}</Link>
          </dd>
        </div>
        {can(actor.role, 'servers') && <div>
          <dt className="text-sm text-tertiary">Servidor</dt>
          <dd className="mt-1 text-sm font-medium wrap-anywhere">
            <Link className="table-link" href={`/servidores/${item.serverId}`}>{item.server}</Link>
          </dd>
        </div>}
      </dl>
      {can(actor.role, 'manage') && <div className="mt-4">
        <Button href="/dominios#vinculos" color="secondary" size="sm">Gerenciar vínculos</Button>
      </div>}
    </section>
  </>
}

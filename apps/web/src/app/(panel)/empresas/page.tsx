import { CompanyAdministration } from '@/components/admin/companies'
import { listAdminDirectory } from '@/server/admin-store'
import { Catalog } from '@/components/catalog'
import { PageHeading } from '@/components/page-heading'
import { messages } from '@/i18n/pt-BR'
import { requireActor } from '@/server/access'
import { listCompanies } from '@/server/inventory'

const page = messages.pages.companies
export const metadata = { title: page.title }

export default async function Companies() {
  const actor = await requireActor()
  const companies = await listCompanies(actor)
  const directory = actor.role === 'master' ? await listAdminDirectory(actor) : null
  return <><PageHeading {...page} /><Catalog title={page.title}
    headings={[messages.labels.name, messages.labels.identifier]}
    rows={companies.map(company => ({ id: company.id, cells: [company.name, company.slug] }))} />{directory && <CompanyAdministration companies={companies} managers={directory.managers} invites={directory.invites.map(item => ({ ...item, expiresAt: item.expiresAt.toISOString() }))} />}</>
}

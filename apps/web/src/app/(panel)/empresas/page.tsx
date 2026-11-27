import { Catalog } from '@/components/catalog'
import { PageHeading } from '@/components/page-heading'
import { messages } from '@/i18n/pt-BR'
import { requireActor } from '@/server/access'
import { listCompanies } from '@/server/inventory'

const page = messages.pages.companies
export const metadata = { title: page.title }

export default async function Companies() {
  const companies = await listCompanies(await requireActor())
  return <><PageHeading {...page} /><Catalog title={page.title}
    headings={[messages.labels.name, messages.labels.identifier]}
    rows={companies.map(company => ({ id: company.id, cells: [company.name, company.slug] }))} /></>
}

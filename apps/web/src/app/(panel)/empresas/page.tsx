import { CompaniesWorkspace } from '@/components/admin/companies'
import { messages } from '@/i18n/pt-BR'
import { requireActor } from '@/server/access'
import { listAdminDirectory } from '@/server/admin-store'
import { listCompanies } from '@/server/inventory'

export const metadata = { title: messages.pages.companies.title }

export default async function Companies() {
  const actor = await requireActor()
  const companies = await listCompanies(actor)
  // Somente o master recebe o diretório de gestores; o servidor também recusa comandos de outros papéis.
  const directory = actor.role === 'master' ? await listAdminDirectory(actor) : null
  return <CompaniesWorkspace
    companies={companies.map(({ id, name, slug }) => ({ id, name, slug }))}
    managers={directory?.managers ?? null}
    invites={directory?.invites.map(item => ({ ...item, expiresAt: item.expiresAt.toISOString() })) ?? null} />
}

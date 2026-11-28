import { notFound } from 'next/navigation'
import { requireActor } from '@/server/access'
import { listCompanies, listDomains } from '@/server/inventory'
import { listAdminDirectory } from '@/server/admin-store'
import { can } from '@/server/permissions'
import { CompanyDetail } from './company-detail'

export const metadata = { title: 'Detalhe da empresa' }

export default async function CompanyDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const actor = await requireActor()

  const companies = await listCompanies(actor)
  const company = companies.find(c => c.id === id)
  if (!company) notFound()

  const allDomains = await listDomains(actor)
  const domains = allDomains.filter(d => d.companyId === id)

  // Gestores apenas para master — nunca serialize dados de gestor para outros papéis
  const isMaster = can(actor.role, 'manage')
  const showServers = can(actor.role, 'servers')
  const directory = isMaster ? await listAdminDirectory(actor) : null
  const managers = directory
    ? directory.managers
        .filter(m => m.companies.some(c => c.id === id))
        .map(m => ({ userId: m.userId, name: m.name, email: m.email, active: m.active }))
    : null

  return (
    <CompanyDetail
      company={{ id: company.id, name: company.name, slug: company.slug }}
      domains={domains.map(item => showServers ? { name: item.name, server: item.server } : { name: item.name })}
      showServers={showServers}
      managers={managers}
      isMaster={isMaster}
    />
  )
}

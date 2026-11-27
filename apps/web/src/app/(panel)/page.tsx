import Link from 'next/link'
import { ArrowUpRight, Building2, Globe2, Mail } from 'lucide-react'
import { PageHeading } from '@/components/page-heading'
import { locale, messages } from '@/i18n/pt-BR'
import { requireActor } from '@/server/access'
import { listCompanies, listDomains } from '@/server/inventory'

export const metadata = { title: messages.pages.overview.title }

export default async function Dashboard() {
  const actor = await requireActor()
  const [companies, domains] = await Promise.all([listCompanies(actor), listDomains(actor)])
  const format = new Intl.NumberFormat(locale)
  const links = [
    { href: '/empresas', label: messages.pages.companies.title, icon: Building2, count: companies.length },
    { href: '/dominios', label: messages.pages.domains.title, icon: Globe2, count: domains.length },
    { href: '/caixas-postais', label: messages.pages.mailboxes.title, icon: Mail },
  ]
  return <>
    <PageHeading {...messages.pages.overview} />
    <div className="dashboard-links">
      {links.map(({ href, label, icon: Icon, count }) => <Link href={href} key={href}>
        <span className="dashboard-icon"><Icon size={20} aria-hidden="true" /></span>
        <span>{label}</span>
        {count !== undefined && <strong>{format.format(count)}</strong>}
        <ArrowUpRight size={17} aria-hidden="true" />
      </Link>)}
    </div>
  </>
}

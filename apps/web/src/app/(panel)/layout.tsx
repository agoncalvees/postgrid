import type { ReactNode } from 'react'
import { requireActor } from '@/server/access'
import { Shell } from '@/components/shell'
import { QueryProvider } from '@/components/query-provider'
import { listCompanies } from '@/server/inventory'

export default async function Layout({ children }: { children: ReactNode }) {
  const actor = await requireActor()
  const companies = actor.role === null ? await listCompanies(actor) : null
  return <Shell identity={{ name: actor.name, provider: actor.provider.name, role: actor.role,
    companies: companies?.map(({ name }) => name) ?? null }}>
    <QueryProvider key={actor.userId}>{children}</QueryProvider>
  </Shell>
}

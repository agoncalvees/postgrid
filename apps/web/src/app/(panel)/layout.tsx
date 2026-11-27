import type { ReactNode } from 'react'
import { requireActor } from '@/server/access'
import { Shell } from '@/components/shell'
import { QueryProvider } from '@/components/query-provider'

export default async function Layout({ children }: { children: ReactNode }) {
  const actor = await requireActor()
  return <Shell identity={{ name: actor.name, provider: actor.provider.name, role: actor.role }}>
    <QueryProvider key={actor.userId}>{children}</QueryProvider>
  </Shell>
}

import 'server-only'
import { cache } from 'react'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { and, eq } from 'drizzle-orm'
import { administrator, company, installationManager, member, provider } from '@postgrid/database/schema'
import { z } from 'zod'
import { authentication } from './auth'
import { database } from './db'
import { hasInstallationAccess, visibleOrganizations } from './permissions'

export const actor = cache(async () => {
  const requestHeaders = await headers()
  const session = await authentication().api.getSession({ headers: requestHeaders })
  if (!session) return null

  const db = database()
  const providerId = z.uuid().parse(process.env.POSTGRID_PROVIDER_ID)
  const [installation] = await db.select({ id: provider.id, name: provider.name }).from(provider).where(eq(provider.id, providerId))
  if (!installation) return null
  const [admin] = await db.select({ role: administrator.role }).from(administrator)
    .where(and(eq(administrator.userId, session.user.id), eq(administrator.providerId, providerId)))
  const role = admin?.role ?? null
  const [memberships, [manager]] = role ? [[], []] as const : await Promise.all([
    db.select({ organizationId: member.organizationId, role: member.role })
      .from(member).innerJoin(company, eq(member.organizationId, company.id))
      .where(and(eq(member.userId, session.user.id), eq(company.providerId, providerId))),
    db.select({ active: installationManager.active }).from(installationManager)
      .where(and(eq(installationManager.providerId, providerId), eq(installationManager.userId, session.user.id))),
  ])
  const companies = visibleOrganizations(role, memberships)
  if (!hasInstallationAccess(role, manager?.active, companies)) return null

  return {
    userId: session.user.id, name: session.user.name, email: session.user.email,
    twoFactorEnabled: session.user.twoFactorEnabled === true, role, provider: installation,
    companies,
  }
})

export type Actor = NonNullable<Awaited<ReturnType<typeof actor>>>

export async function requireActor() {
  const current = await actor()
  if (!current) redirect('/entrar')
  return current
}

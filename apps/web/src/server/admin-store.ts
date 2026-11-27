import 'server-only'
import { and, asc, eq, gt, inArray, sql } from 'drizzle-orm'
import { administrator, audit, company, domain, installationManager, managerInvite, member, organization, user } from '@postgrid/database/schema'
import type { Actor } from './access'
import { database } from './db'
import { can } from './permissions'

export type AdminTransaction = Parameters<Parameters<ReturnType<typeof database>['transaction']>[0]>[0]

export const adminErrorStatus = {
  denied: 403, invalid: 400, missing: 404, conflict: 409, agentUnavailable: 503, failed: 500, expired: 410,
} as const

export class AdminError extends Error {
  constructor(readonly code: keyof typeof adminErrorStatus) {
    super(code)
  }
}

type AuditConnection = Pick<ReturnType<typeof database>, 'insert'>
type Outcome = 'success' | 'denied' | 'unavailable' | 'failed'

export async function auditAdmin(connection: AuditConnection, providerId: string, actorId: string, action: string, target: string, outcome: Outcome) {
  await connection.insert(audit).values({ providerId, actorId, action, target, outcome })
}

export function providerLock(tx: AdminTransaction, providerId: string) {
  return tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${providerId}, 0))`)
}

export async function assertMaster(tx: AdminTransaction, actor: Actor) {
  const [record] = await tx.select({ role: administrator.role }).from(administrator)
    .where(and(eq(administrator.providerId, actor.provider.id), eq(administrator.userId, actor.userId)))
  if (!record || !can(record.role, 'manage')) throw new AdminError('denied')
}

export async function assertCompany(tx: AdminTransaction, providerId: string, companyId: string) {
  const [record] = await tx.select({ id: company.id }).from(company)
    .where(and(eq(company.providerId, providerId), eq(company.id, companyId)))
  if (!record) throw new AdminError('missing')
}

export async function listAdminDirectory(actor: Actor) {
  if (!can(actor.role, 'manage')) throw new AdminError('denied')
  const db = database()
  const id = actor.provider.id
  const [registered, assigned, staff, invites] = await Promise.all([
    db.select({ userId: user.id, name: user.name, email: user.email, active: installationManager.active })
      .from(installationManager).innerJoin(user, eq(user.id, installationManager.userId))
      .where(eq(installationManager.providerId, id)),
    db.select({ userId: user.id, name: user.name, email: user.email, companyId: company.id, company: organization.name })
      .from(member).innerJoin(user, eq(user.id, member.userId)).innerJoin(company, eq(company.id, member.organizationId))
      .innerJoin(organization, eq(organization.id, company.id))
      .where(and(eq(company.providerId, id), eq(member.role, 'member'))).orderBy(asc(organization.name)),
    db.select({ userId: administrator.userId }).from(administrator).where(eq(administrator.providerId, id)),
    db.select({ id: managerInvite.id, name: managerInvite.name, email: managerInvite.email, expiresAt: managerInvite.expiresAt })
      .from(managerInvite).where(and(eq(managerInvite.providerId, id), eq(managerInvite.state, 'pending'), gt(managerInvite.expiresAt, new Date())))
      .orderBy(asc(managerInvite.expiresAt)),
  ])
  const administrators = new Set(staff.map(item => item.userId))
  const managers = new Map(registered.map(record => [record.userId, { ...record, companies: [] as { id: string; name: string }[] }]))
  for (const item of assigned) {
    const record = managers.get(item.userId) ?? { userId: item.userId, name: item.name, email: item.email, active: true, companies: [] }
    record.companies.push({ id: item.companyId, name: item.company })
    managers.set(item.userId, record)
  }
  return {
    managers: Array.from(managers.values()).filter(record => !administrators.has(record.userId))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    invites,
  }
}

export function listAdminDomains(actor: Actor) {
  if (!can(actor.role, 'manage')) throw new AdminError('denied')
  return database().select({ serverId: domain.serverId, legacyId: domain.legacyId, name: domain.name, companyId: domain.companyId })
    .from(domain).where(eq(domain.providerId, actor.provider.id))
}

export function scopedMemberships(tx: AdminTransaction, providerId: string, userId: string) {
  const organizationIds = tx.select({ id: company.id }).from(company).where(eq(company.providerId, providerId))
  return and(eq(member.userId, userId), eq(member.role, 'member'), inArray(member.organizationId, organizationIds))
}

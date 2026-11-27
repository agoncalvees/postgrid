import 'server-only'
import { and, asc, desc, eq, inArray, sql, type SQL } from 'drizzle-orm'
import { audit, company, domain, inventoryQuota, mailServer, organization } from '@postgrid/database/schema'
import type { inventoryQuery } from '@postgrid/contracts'
import type { z } from 'zod'
import type { Actor } from './access'
import { can } from './permissions'
import { database } from './db'
import { readAgent } from './agent'

export function listCompanies(actor: Actor) {
  return database().select({ id: company.id, name: organization.name, slug: organization.slug })
    .from(company).innerJoin(organization, eq(company.id, organization.id))
    .where(and(eq(company.providerId, actor.provider.id), companyFilter(actor, company.id)))
    .orderBy(asc(organization.name), asc(company.id))
}

function companyFilter(actor: Actor, column: typeof company.id | typeof domain.companyId): SQL | undefined {
  return actor.companies === null ? undefined : inArray(column, actor.companies)
}

function scope(actor: Actor) {
  return and(eq(domain.providerId, actor.provider.id), companyFilter(actor, domain.companyId))
}

export function listDomains(actor: Actor) {
  return database().select({ serverId: domain.serverId, companyId: domain.companyId, name: domain.name, company: organization.name, server: mailServer.name })
    .from(domain).innerJoin(mailServer, eq(mailServer.id, domain.serverId))
    .innerJoin(organization, eq(organization.id, domain.companyId)).where(scope(actor))
    .orderBy(asc(domain.name), asc(domain.serverId))
}

export async function listServers(actor: Actor) {
  if (!can(actor.role, 'servers')) return null
  return database().select({ id: mailServer.id, name: mailServer.name }).from(mailServer)
    .where(eq(mailServer.providerId, actor.provider.id)).orderBy(asc(mailServer.name))
}

export async function listAudit(actor: Actor) {
  if (!can(actor.role, 'audit')) return null
  return database().select({ id: audit.id, actor: audit.actorId, action: audit.action, target: audit.target,
    result: audit.outcome, time: audit.createdAt }).from(audit)
    .where(eq(audit.providerId, actor.provider.id)).orderBy(desc(audit.createdAt), desc(audit.id)).limit(100)
}

export async function consumeInventoryQuota(actor: Actor) {
  const bucket = Math.floor(Date.now() / 60_000)
  const [row] = await database().insert(inventoryQuota).values({ userId: actor.userId, bucket, count: 1 })
    .onConflictDoUpdate({
      target: inventoryQuota.userId,
      set: { bucket, count: sql`case when ${inventoryQuota.bucket} = ${bucket} then ${inventoryQuota.count} + 1 else 1 end` },
      setWhere: sql`${inventoryQuota.bucket} < ${bucket} or (${inventoryQuota.bucket} = ${bucket} and ${inventoryQuota.count} < 60)`,
    }).returning({ count: inventoryQuota.count })
  return Boolean(row)
}

export async function findMailDomain(actor: Actor, server: string, name: string) {
  const [registered] = await database().select({
    id: domain.legacyId, name: domain.name, agentUrl: mailServer.agentUrl, certificatePin: mailServer.certificatePin,
  }).from(domain).innerJoin(mailServer, eq(mailServer.id, domain.serverId))
    .where(and(scope(actor), eq(domain.serverId, server), eq(domain.name, name)))
  return registered
}

export async function listMailboxes(actor: Actor, query: z.output<typeof inventoryQuery>) {
  const db = database()
  const target = `${query.server}/${query.domain}`
  const registered = await findMailDomain(actor, query.server, query.domain)

  const event = { providerId: actor.provider.id, actorId: actor.userId, action: 'mailboxes.read', target }
  if (!registered) {
    await db.insert(audit).values({ ...event, outcome: 'denied' })
    return { kind: 'missing' } as const
  }

  let data
  try {
    data = await readAgent(registered, {
      domainId: registered.id, domainName: registered.name, limit: 25, after: query.after, search: query.search, status: query.status,
    })
  } catch {
    await db.insert(audit).values({ ...event, outcome: 'unavailable' })
    return { kind: 'unavailable' } as const
  }
  await db.insert(audit).values({ ...event, outcome: 'success' })
  return { kind: 'ok', data } as const
}

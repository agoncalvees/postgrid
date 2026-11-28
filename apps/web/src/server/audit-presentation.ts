import 'server-only'
import { and, eq, exists, inArray, or } from 'drizzle-orm'
import { administrator, company, installationManager, managerInvite, member, user } from '@postgrid/database/schema'
import type { Actor } from './access'
import { database } from './db'
import { listAdminDomains } from './admin-store'
import { listAudit, listCompanies, listServers } from './inventory'

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i

export async function auditPresentation(actor: Actor) {
  const events = await listAudit(actor)
  if (!events) return null
  if (!events.length) return []

  const db = database()
  const providerId = actor.provider.id
  const people = new Set(events.map(event => event.actor))
  const inviteIds = new Set<string>()
  for (const { action, target } of events) {
    if (action.startsWith('admin.manager.invite')) {
      if (uuid.test(target)) inviteIds.add(target)
    } else if (action.startsWith('admin.manager.')) {
      people.add(target.split('/')[0])
    }
  }

  const scopedAdministrator = db.select({ id: administrator.userId }).from(administrator)
    .where(and(eq(administrator.providerId, providerId), eq(administrator.userId, user.id)))
  const scopedManager = db.select({ id: installationManager.userId }).from(installationManager)
    .where(and(eq(installationManager.providerId, providerId), eq(installationManager.userId, user.id)))
  const scopedMember = db.select({ id: member.userId }).from(member)
    .innerJoin(company, eq(company.id, member.organizationId))
    .where(and(eq(company.providerId, providerId), eq(member.userId, user.id), eq(member.role, 'member')))

  const [users, companies, domains, servers, invites] = await Promise.all([
    db.select({ id: user.id, name: user.name }).from(user).where(and(
      inArray(user.id, [...people]), or(exists(scopedAdministrator), exists(scopedManager), exists(scopedMember)),
    )),
    listCompanies(actor),
    listAdminDomains(actor),
    listServers(actor),
    inviteIds.size
      ? db.select({ id: managerInvite.id, name: managerInvite.name }).from(managerInvite)
        .where(and(eq(managerInvite.providerId, providerId), inArray(managerInvite.id, [...inviteIds])))
      : Promise.resolve([]),
  ])

  const userNames = new Map(users.map(item => [item.id, item.name]))
  const companyNames = new Map(companies.map(item => [item.id, item.name]))
  const serverNames = new Map(servers?.map(item => [item.id, item.name]))
  const inviteNames = new Map(invites.map(item => [item.id, item.name]))
  const domainNames = new Map(domains.map(item => [`${item.serverId}/${item.name}`, item.name]))
  const domainIds = new Map(domains.map(item => [`${item.serverId}/${item.legacyId}`, item.name]))

  return events.map(event => {
    const [first, second, third] = event.target.split('/')
    let resource: string | undefined
    if (event.action.startsWith('admin.company.')) resource = companyNames.get(event.target)
    else if (event.action.startsWith('admin.server.')) resource = serverNames.get(event.target)
    else if (event.action.startsWith('admin.manager.invite')) resource = inviteNames.get(event.target)
    else if (event.action.startsWith('admin.manager.')) {
      const name = userNames.get(first)
      const companyName = second ? companyNames.get(second) : undefined
      resource = second ? [name, companyName].filter(Boolean).join(' · ') || undefined : name
    } else if (event.action.startsWith('admin.domain.')) {
      resource = domainIds.get(event.target)
    } else if (event.action === 'mailboxes.read') {
      resource = domainNames.get(event.target)
    } else if ((event.action.startsWith('mailbox.') || event.action.startsWith('alias.')) && event.result !== 'denied') {
      const domainName = domainNames.get(`${first}/${second}`)
      const address = third?.split(' [')[0]
      if (domainName) resource = address?.endsWith(`@${domainName}`) ? address : `Domínio ${domainName}`
    }

    return { ...event, actorName: userNames.get(event.actor) ?? null, resourceName: resource ?? null }
  })
}

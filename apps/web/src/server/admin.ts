import 'server-only'
import { randomUUID } from 'node:crypto'
import { and, eq, or } from 'drizzle-orm'
import { company, domain, mailServer, organization } from '@postgrid/database/schema'
import { agentDomains, agentHealth, type AdminCommand } from '../lib/admin-contract'
import type { Actor } from './access'
import { callAgent, type AgentEndpoint } from './agent'
import { createManager, changeManager, revokeInvite } from './admin-managers'
import { AdminError, type AdminTransaction, assertCompany, assertMaster, auditAdmin, providerLock } from './admin-store'
import { database } from './db'

async function serverEndpoint(tx: AdminTransaction, providerId: string, serverId: string) {
  const [server] = await tx.select({ agentUrl: mailServer.agentUrl, certificatePin: mailServer.certificatePin })
    .from(mailServer).where(and(eq(mailServer.providerId, providerId), eq(mailServer.id, serverId)))
  if (!server) throw new AdminError('missing')
  return server
}

async function checkHealth(server: AgentEndpoint) {
  try {
    return agentHealth.parse(await callAgent(server, '/v1/health'))
  } catch {
    throw new AdminError('agentUnavailable')
  }
}

async function discoverDomains(server: AgentEndpoint) {
  try {
    const { items } = agentDomains.parse(await callAgent(server, '/v1/domains'))
    return items.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
  } catch {
    throw new AdminError('agentUnavailable')
  }
}

function targetFor(command: AdminCommand) {
  if ('legacyId' in command) return `${command.serverId}/${command.legacyId}`
  if ('userId' in command && 'companyId' in command) return `${command.userId}/${command.companyId}`
  if ('userId' in command) return command.userId
  if ('serverId' in command) return command.serverId
  if ('inviteId' in command) return command.inviteId
  if (command.action === 'company.update') return command.companyId
  return '-'
}

function isUniqueViolation(error: unknown) {
  return error instanceof Error && error.cause !== null && typeof error.cause === 'object' &&
    'code' in error.cause && error.cause.code === '23505'
}

export async function executeAdmin(actor: Actor, command: AdminCommand) {
  const db = database()
  const providerId = actor.provider.id
  const action = `admin.${command.action}`
  const target = targetFor(command)
  try {
    return await db.transaction(async tx => {
      await assertMaster(tx, actor)
      await providerLock(tx, providerId)
      const result = await applyCommand(tx, providerId, command)
      await assertMaster(tx, actor)
      await auditAdmin(tx, providerId, actor.userId, action, result?.target ?? target, 'success')
      return result?.data
    })
  } catch (error) {
    const reason = error instanceof AdminError ? error : new AdminError(isUniqueViolation(error) ? 'conflict' : 'failed')
    const outcome = reason.code === 'agentUnavailable' ? 'unavailable' : reason.code === 'failed' ? 'failed' : 'denied'
    await auditAdmin(db, providerId, actor.userId, action, target, outcome)
    throw reason
  }
}

async function applyCommand(tx: AdminTransaction, providerId: string, command: AdminCommand) {
  switch (command.action) {
    case 'company.create': {
      const id = randomUUID()
      await tx.insert(organization).values({ id, name: command.name, slug: command.slug, createdAt: new Date() })
      await tx.insert(company).values({ id, providerId })
      return { target: id }
    }
    case 'company.update':
      await assertCompany(tx, providerId, command.companyId)
      await tx.update(organization).set({ name: command.name, slug: command.slug }).where(eq(organization.id, command.companyId))
      return
    case 'manager.create':
    case 'manager.invite':
      return createManager(tx, providerId, command)
    case 'manager.invite.revoke':
      await revokeInvite(tx, providerId, command.inviteId)
      return
    case 'manager.link':
    case 'manager.unlink':
    case 'manager.disable':
    case 'manager.enable':
      return { target: await changeManager(tx, providerId, command) }
    case 'server.create': {
      const health = await checkHealth(command)
      const origin = new URL(command.agentUrl)
      const [registered] = await tx.select({ id: mailServer.id }).from(mailServer).where(and(eq(mailServer.providerId, providerId),
        or(eq(mailServer.agentUrl, origin.origin), eq(mailServer.agentUrl, origin.href), eq(mailServer.certificatePin, command.certificatePin))))
      if (registered) throw new AdminError('conflict')
      const id = randomUUID()
      await tx.insert(mailServer).values({ id, providerId, name: command.name, agentUrl: origin.origin, certificatePin: command.certificatePin })
      return { target: id, data: health }
    }
    case 'server.health':
      return { data: await checkHealth(await serverEndpoint(tx, providerId, command.serverId)) }
    case 'server.discover':
      return { data: { items: await discoverDomains(await serverEndpoint(tx, providerId, command.serverId)) } }
    case 'domain.link': {
      await assertCompany(tx, providerId, command.companyId)
      const endpoint = await serverEndpoint(tx, providerId, command.serverId)
      const discovery = await discoverDomains(endpoint)
      if (!discovery.some(item => item.id === command.legacyId && item.name === command.domainName)) throw new AdminError('missing')
      const identity = and(eq(domain.providerId, providerId), eq(domain.serverId, command.serverId), eq(domain.legacyId, command.legacyId))
      const [linked] = await tx.select({ name: domain.name, companyId: domain.companyId }).from(domain).where(identity)
      if ((linked?.companyId ?? null) !== command.previousCompanyId || (linked && linked.name !== command.domainName)) {
        throw new AdminError('conflict')
      }
      if (linked) await tx.update(domain).set({ companyId: command.companyId }).where(identity)
      else await tx.insert(domain).values({ providerId, serverId: command.serverId, legacyId: command.legacyId,
        name: command.domainName, companyId: command.companyId })
      return
    }
    case 'domain.unlink': {
      const [revoked] = await tx.delete(domain).where(and(eq(domain.providerId, providerId), eq(domain.serverId, command.serverId),
        eq(domain.legacyId, command.legacyId), eq(domain.companyId, command.companyId))).returning({ id: domain.legacyId })
      if (!revoked) throw new AdminError('missing')
    }
  }
}

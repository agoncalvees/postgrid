import 'server-only'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { and, eq, gt } from 'drizzle-orm'
import { administrator, installationManager, managerInvite, member, session, user } from '@postgrid/database/schema'
import type { AdminCommand, InviteActivation } from '../lib/admin-contract'
import { createAuth } from './auth'
import { database } from './db'
import { AdminError, type AdminTransaction, assertCompany, auditAdmin, providerLock, scopedMemberships } from './admin-store'

type NewManager = Extract<AdminCommand, { action: 'manager.create' | 'manager.invite' }>
type ManagerChange = Extract<AdminCommand, { userId: string }>

function inviteDigest(token: string) {
  return createHash('sha256').update(token, 'ascii').digest('hex')
}

async function revokePendingInvites(tx: AdminTransaction, providerId: string, email: string) {
  await tx.update(managerInvite).set({ state: 'revoked' })
    .where(and(eq(managerInvite.providerId, providerId), eq(managerInvite.email, email), eq(managerInvite.state, 'pending')))
}

async function assertNewIdentity(tx: AdminTransaction, email: string) {
  const [existing] = await tx.select({ id: user.id }).from(user).where(eq(user.email, email))
  if (existing) throw new AdminError('conflict')
}

async function makeManager(tx: AdminTransaction, providerId: string, identity: { name: string; email: string; password: string }, companyId?: string) {
  const { user: created } = await createAuth(true, tx).api.signUpEmail({ body: identity })
  await tx.insert(installationManager).values({ providerId, userId: created.id })
  if (companyId) await tx.insert(member).values({ id: randomUUID(), organizationId: companyId, userId: created.id, role: 'member', createdAt: new Date() })
  return created.id
}

export async function createManager(tx: AdminTransaction, providerId: string, command: NewManager) {
  const { email, name, companyId } = command
  await assertNewIdentity(tx, email)
  if (companyId) await assertCompany(tx, providerId, companyId)
  await revokePendingInvites(tx, providerId, email)
  if (command.action === 'manager.create') {
    const id = await makeManager(tx, providerId, { email, name, password: command.password }, companyId)
    return { target: id }
  }
  const id = randomUUID()
  const token = randomBytes(32).toString('base64url')
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000)
  const url = new URL('/ativar-gestor', process.env.BETTER_AUTH_URL)
  url.hash = token
  await tx.insert(managerInvite).values({ id, providerId, email, name, companyId, tokenDigest: inviteDigest(token), state: 'pending', expiresAt })
  return { target: id, data: { url: url.href, expiresAt } }
}

export async function revokeInvite(tx: AdminTransaction, providerId: string, inviteId: string) {
  const [revoked] = await tx.update(managerInvite).set({ state: 'revoked' }).where(and(
    eq(managerInvite.providerId, providerId), eq(managerInvite.id, inviteId), eq(managerInvite.state, 'pending'),
  )).returning({ id: managerInvite.id })
  if (!revoked) throw new AdminError('missing')
}

async function managedIdentity(tx: AdminTransaction, providerId: string, userId: string) {
  const [administratorRecord] = await tx.select({ id: administrator.userId }).from(administrator)
    .where(and(eq(administrator.providerId, providerId), eq(administrator.userId, userId)))
  if (administratorRecord) throw new AdminError('denied')

  const [manager] = await tx.select({ active: installationManager.active }).from(installationManager)
    .where(and(eq(installationManager.providerId, providerId), eq(installationManager.userId, userId)))
  if (manager) return manager

  const [legacy] = await tx.select({ id: member.id }).from(member).where(scopedMemberships(tx, providerId, userId)).limit(1)
  if (!legacy) throw new AdminError('missing')
  await tx.insert(installationManager).values({ providerId, userId })
  return { active: true }
}

async function removeUnusedSessions(tx: AdminTransaction, userId: string) {
  const memberships = await Promise.all([
    tx.select({ id: administrator.userId }).from(administrator).where(eq(administrator.userId, userId)).limit(1),
    tx.select({ id: installationManager.userId }).from(installationManager)
      .where(and(eq(installationManager.userId, userId), eq(installationManager.active, true))).limit(1),
    tx.select({ id: member.id }).from(member).where(and(eq(member.userId, userId), eq(member.role, 'member'))).limit(1),
  ])
  if (memberships.every(records => records.length === 0)) await tx.delete(session).where(eq(session.userId, userId))
}

export async function changeManager(tx: AdminTransaction, providerId: string, command: ManagerChange) {
  const { userId } = command
  const manager = await managedIdentity(tx, providerId, userId)
  const managerKey = and(eq(installationManager.providerId, providerId), eq(installationManager.userId, userId))
  switch (command.action) {
    case 'manager.link':
    case 'manager.unlink': {
      if (!manager.active) throw new AdminError('denied')
      const { companyId } = command
      await assertCompany(tx, providerId, companyId)
      if (command.action === 'manager.link') {
        const [linked] = await tx.insert(member).values({ id: randomUUID(), userId, organizationId: companyId, role: 'member', createdAt: new Date() })
          .onConflictDoNothing().returning({ id: member.id })
        if (!linked) throw new AdminError('conflict')
      } else {
        const [revoked] = await tx.delete(member).where(and(eq(member.organizationId, companyId), eq(member.userId, userId), eq(member.role, 'member')))
          .returning({ id: member.id })
        if (!revoked) throw new AdminError('missing')
      }
      return `${userId}/${companyId}`
    }
    case 'manager.disable': {
      await tx.update(installationManager).set({ active: false }).where(managerKey)
      await tx.delete(member).where(scopedMemberships(tx, providerId, userId))
      const [identity] = await tx.select({ email: user.email }).from(user).where(eq(user.id, userId))
      if (identity) await revokePendingInvites(tx, providerId, identity.email)
      await removeUnusedSessions(tx, userId)
      return userId
    }
    case 'manager.enable':
      await tx.update(installationManager).set({ active: true }).where(managerKey)
      return userId
  }
}

export async function activateManager(providerId: string, command: InviteActivation) {
  const db = database()
  const action = 'admin.manager.invite.accept'
  let target: string | undefined
  try {
    await db.transaction(async tx => {
      await providerLock(tx, providerId)
      const [record] = await tx.select({ id: managerInvite.id, name: managerInvite.name, email: managerInvite.email,
        companyId: managerInvite.companyId }).from(managerInvite).where(and(
        eq(managerInvite.providerId, providerId), eq(managerInvite.tokenDigest, inviteDigest(command.token)),
        eq(managerInvite.state, 'pending'), gt(managerInvite.expiresAt, new Date()),
      ))
      if (!record) throw new AdminError('expired')
      target = record.id
      await assertNewIdentity(tx, record.email)
      const id = await makeManager(tx, providerId, { name: record.name, email: record.email, password: command.password }, record.companyId ?? undefined)
      await tx.update(managerInvite).set({ state: 'accepted' }).where(eq(managerInvite.id, record.id))
      await revokePendingInvites(tx, providerId, record.email)
      await auditAdmin(tx, providerId, id, action, record.id, 'success')
    })
  } catch (error) {
    if (target) await auditAdmin(db, providerId, `invite/${target}`, action, target, error instanceof AdminError ? 'denied' : 'failed')
    throw error
  }
}

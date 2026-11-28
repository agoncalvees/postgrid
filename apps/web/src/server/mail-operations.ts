import 'server-only'
import { and, eq, inArray } from 'drizzle-orm'
import { audit, mailOperation } from '@postgrid/database/schema'
import { agentOperationReceipt, mailMutation, panelOperationReceipt } from '@postgrid/contracts'
import type { z } from 'zod'
import type { Actor } from './access'
import { AgentHttpError, callAgent } from './agent'
import { database } from './db'
import { findMailDomain } from './inventory'
import { canWriteMail, writeAvailability } from './mail-policy'

type Input = z.output<typeof mailMutation>
type Receipt = z.output<typeof panelOperationReceipt>
type Row = typeof mailOperation.$inferSelect

export function mailWritesEnabled(actor: Actor) {
  return canWriteMail(actor.role, actor.companies, process.env.POSTGRID_MAIL_WRITES === '1')
}

export function mailWriteState(actor: Actor, agentReadOnly = false, agentUnavailable = false) {
  return writeAvailability(actor.role, actor.companies, process.env.POSTGRID_MAIL_WRITES === '1', agentReadOnly, agentUnavailable)
}

function auditEvent(actor: Actor, action: string, target: string, outcome: string) {
  return { providerId: actor.provider.id, actorId: actor.userId, action, target, outcome }
}

function auditTarget(record: Pick<Row, 'id' | 'serverId' | 'domainName' | 'target'>) {
  return `${record.serverId}/${record.domainName}/${record.target} [${record.id}]`
}

const toReceipt = (row: Row) => panelOperationReceipt.parse({
  operation: row.id, status: row.status, code: row.code, resourceId: row.resourceId,
})

async function setOutcome(actor: Actor, original: Row, receipt: Receipt) {
  return database().transaction(async tx => {
    const [changed] = await tx.update(mailOperation).set({
      status: receipt.status, code: receipt.code, resourceId: receipt.resourceId, updatedAt: new Date(),
    }).where(and(eq(mailOperation.id, original.id), eq(mailOperation.providerId, actor.provider.id),
      inArray(mailOperation.status, receipt.status === 'indeterminate' ? ['pending'] : ['pending', 'indeterminate'])))
      .returning()
    if (changed) {
      const outcome = changed.code ? `${changed.status}:${changed.code}` : changed.status
      await tx.insert(audit).values(auditEvent(actor, changed.action, auditTarget(changed), outcome))
      return toReceipt(changed)
    }
    const [record] = await tx.select().from(mailOperation)
      .where(and(eq(mailOperation.id, original.id), eq(mailOperation.providerId, actor.provider.id)))
    if (!record) throw new Error('Operation missing')
    return toReceipt(record)
  })
}

function parseAgentReceipt(response: unknown, id: string) {
  const receipt = agentOperationReceipt.parse(response)
  if (receipt.operation !== id) throw new Error('Operation receipt mismatch')
  return receipt
}

export async function runMailOperation(actor: Actor, input: Input) {
  const db = database()
  const fields = 'source' in input ? {
    source: `${input.source}@${input.domain}`, destination: `${input.destination}@${input.domain}`,
  } : input.action === 'mailbox.create' ? { email: `${input.local}@${input.domain}` } : {}
  const identity = 'aliasId' in input ? {
    aliasId: input.aliasId, previousSource: input.previousSource, previousDestination: input.previousDestination,
  } : 'mailboxId' in input ? { mailboxId: input.mailboxId } : {}
  const target = fields.email ?? fields.source ?? String(identity.aliasId ?? identity.mailboxId)
  const context = { id: input.operation, serverId: input.server, domainName: input.domain, target }
  const writeState = mailWriteState(actor)
  if (writeState === 'installation_disabled') {
    await db.insert(audit).values(auditEvent(actor, input.action, auditTarget(context), 'denied'))
    return { kind: 'disabled' } as const
  }
  if (writeState === 'role_denied') {
    await db.insert(audit).values(auditEvent(actor, input.action, auditTarget(context), 'denied'))
    return { kind: 'forbidden' } as const
  }

  const endpoint = await findMailDomain(actor, input.server, input.domain)
  if (!endpoint) {
    await db.insert(audit).values(auditEvent(actor, input.action, auditTarget(context), 'denied'))
    return { kind: 'missing' } as const
  }

  const created = await db.transaction(async tx => {
    const [row] = await tx.insert(mailOperation).values({
      ...context, providerId: actor.provider.id, actorId: actor.userId, legacyId: endpoint.id, action: input.action,
    }).onConflictDoNothing().returning()
    if (row) await tx.insert(audit).values(auditEvent(actor, row.action, auditTarget(row), 'started'))
    return row
  })
  if (!created) return { kind: 'used' } as const

  let receipt: Receipt
  try {
    receipt = parseAgentReceipt(await callAgent(endpoint, '/v1/operations', { timeout: 8000, body: {
      domainId: endpoint.id, domainName: endpoint.name, operation: created.id, action: created.action,
      ...fields, ...identity,
      password: 'password' in input ? input.password : undefined,
    } }), created.id)
  } catch (error) {
    const certain = error instanceof AgentHttpError && [400, 403, 404].includes(error.status)
    const code = error instanceof AgentHttpError && error.status === 403 ? 'writes_disabled' :
      error instanceof AgentHttpError && error.status === 404 ? 'scope_missing' : 'agent_rejected'
    receipt = certain
      ? { operation: created.id, status: 'rejected', code, resourceId: null }
      : { operation: created.id, status: 'indeterminate', code: 'agent_unavailable', resourceId: null }
  }
  return { kind: 'ok', receipt: await setOutcome(actor, created, receipt) } as const
}

export async function reconcileMailOperation(actor: Actor, operation: string) {
  const db = database()
  const [record] = await db.select().from(mailOperation).where(and(
    eq(mailOperation.id, operation), eq(mailOperation.providerId, actor.provider.id),
    actor.role === 'master' ? undefined : eq(mailOperation.actorId, actor.userId),
  ))
  if (!record) return null
  const endpoint = await findMailDomain(actor, record.serverId, record.domainName)
  if (!endpoint || endpoint.id !== record.legacyId) return null
  if (record.status === 'applied' || record.status === 'rejected') return toReceipt(record)
  let receipt
  try {
    receipt = parseAgentReceipt(await callAgent(endpoint, '/v1/operations', { query: {
      operation, domainId: endpoint.id, domainName: endpoint.name,
    } }), operation)
  } catch {
    return toReceipt(record)
  }
  return setOutcome(actor, record, receipt)
}

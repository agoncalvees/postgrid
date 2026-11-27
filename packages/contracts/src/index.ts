import { z } from 'zod'

export const resourceId = z.number().int().min(1).max(2_147_483_647)
export const resourceParam = z.string().regex(/^[1-9][0-9]{0,9}$/).transform(Number).pipe(resourceId)
export const domainName = z.string().max(253).regex(/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/)
export const searchTerm = z.string().max(80).refine(value => !/[\u0000-\u001f\u007f]/u.test(value))
export const mailboxStatus = z.enum(['active', 'suspended'])
export const mailboxQuery = z.strictObject({
  domainId: resourceId, domainName, limit: z.number().int().min(1).max(100),
  after: resourceId.optional(), search: searchTerm.optional(), status: mailboxStatus.optional(),
})
export const mailboxItem = z.strictObject({
  id: resourceId, email: z.string().min(1).max(254), active: z.boolean(),
})
export const mailboxPage = z.strictObject({
  items: z.array(mailboxItem).max(100),
  next: resourceId.nullable(),
})
export const browserScope = z.strictObject({ server: z.uuid(), domain: domainName })
export const inventoryQuery = browserScope.extend({
  after: resourceId.optional(), search: searchTerm.optional(), status: mailboxStatus.optional(),
})
export const operationId = z.uuidv4().refine(value => value === value.toLowerCase())
export const localPart = z.string().regex(/^[a-z0-9](?:[a-z0-9._+-]{0,62}[a-z0-9])?$/)
  .refine(value => !value.includes('..'))
export const mailPassword = z.string().refine(value => {
  const length = new TextEncoder().encode(value).length
  return length >= 12 && length <= 72 && !value.includes('\0') && !/[\uD800-\uDFFF]/u.test(value)
})
const mutationBase = { ...browserScope.shape, operation: operationId }
export const mailboxMutation = z.discriminatedUnion('action', [
  z.strictObject({ ...mutationBase, action: z.literal('mailbox.create'), local: localPart, password: mailPassword }),
  z.strictObject({ ...mutationBase, action: z.literal('mailbox.password'), mailboxId: resourceId, password: mailPassword }),
  z.strictObject({ ...mutationBase, action: z.literal('mailbox.suspend'), mailboxId: resourceId }),
  z.strictObject({ ...mutationBase, action: z.literal('mailbox.reactivate'), mailboxId: resourceId }),
])
const aliasValue = z.string().min(1).max(254)
const previous = { previousSource: aliasValue, previousDestination: aliasValue, aliasId: resourceId }
export const aliasMutation = z.discriminatedUnion('action', [
  z.strictObject({ ...mutationBase, action: z.literal('alias.create'), source: localPart, destination: localPart }),
  z.strictObject({ ...mutationBase, ...previous, action: z.literal('alias.update'), source: localPart, destination: localPart }),
  z.strictObject({ ...mutationBase, ...previous, action: z.literal('alias.remove') }),
])
export const aliasItem = z.strictObject({ id: resourceId, source: aliasValue, destination: aliasValue })
export const aliasPage = z.strictObject({ items: z.array(aliasItem).max(100), next: resourceId.nullable() })
export const mailMutation = z.union([mailboxMutation, aliasMutation])
export const writeCode = z.enum(['address_conflict', 'scope_missing', 'mailbox_missing', 'agent_rejected', 'invalid_destination', 'alias_cycle', 'alias_missing', 'graph_limit', 'stale_alias'])
export const agentOperationReceipt = z.discriminatedUnion('status', [
  z.strictObject({ operation: operationId, status: z.literal('applied'), code: z.null(), resourceId }),
  z.strictObject({ operation: operationId, status: z.literal('rejected'), code: writeCode, resourceId: z.null() }),
])
export const panelOperationReceipt = z.union([
  agentOperationReceipt,
  z.strictObject({ operation: operationId, status: z.enum(['pending', 'indeterminate']), code: z.null(), resourceId: z.null() }),
])

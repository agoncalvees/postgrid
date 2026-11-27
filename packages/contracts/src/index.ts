import { z } from 'zod'
export const resourceId = z.number().int().min(1).max(2_147_483_647)
export const domainName = z.string().max(253).regex(/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/)
export const searchTerm = z.string().max(80).refine(value => !/[\u0000-\u001f\u007f]/u.test(value))
export const mailboxQuery = z.strictObject({
  domainId: resourceId, domainName, limit: z.number().int().min(1).max(100),
  after: resourceId.optional(), search: searchTerm.optional(),
})
export const mailboxPage = z.strictObject({
  items: z.array(z.strictObject({ id: resourceId, email: z.string().min(1).max(254), active: z.boolean() })).max(100),
  next: resourceId.nullable(),
})
export const inventoryQuery = z.strictObject({
  server: z.uuid(), domain: domainName, after: resourceId.optional(), search: searchTerm.optional(),
})

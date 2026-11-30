import 'server-only'
import { legacyAddress, resourceId } from '@postgrid/contracts'
import { z } from 'zod'
import { callAgent, type AgentEndpoint } from './agent'

const snapshot = z.strictObject({
  sampledAt: z.iso.datetime(), complete: z.boolean(),
  items: z.array(z.strictObject({
    id: resourceId, email: legacyAddress, diskBytes: z.int().nonnegative(),
    logicalBytes: z.int().nonnegative(), available: z.boolean(),
  })).max(500),
})

export async function readStorageSnapshot(endpoint: AgentEndpoint & { id: number; name: string }, timeout?: number) {
  return snapshot.parse(await callAgent(endpoint, '/v1/storage', {
    timeout, query: { domainId: endpoint.id, domainName: endpoint.name },
  }))
}

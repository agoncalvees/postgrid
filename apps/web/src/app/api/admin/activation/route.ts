import { z } from 'zod'
import { inviteActivation } from '@/lib/admin-contract'
import { activateManager } from '@/server/admin-managers'
import { adminFailure, adminResponse, readAdminJson, trustedAdminOrigin } from '@/server/admin-http'
import { AdminError } from '@/server/admin-store'

export async function POST(request: Request) {
  try {
    if (!trustedAdminOrigin(request)) throw new AdminError('denied')
    const result = inviteActivation.safeParse(await readAdminJson(request))
    if (!result.success) throw new AdminError('invalid')
    await activateManager(z.uuid().parse(process.env.POSTGRID_PROVIDER_ID), result.data)
    return adminResponse({ ok: true })
  } catch (error) {
    return adminFailure(error)
  }
}

import { adminCommand } from '@/lib/admin-contract'
import { actor } from '@/server/access'
import { executeAdmin } from '@/server/admin'
import { adminFailure, adminResponse, readAdminJson, trustedAdminOrigin } from '@/server/admin-http'
import { apiFailure } from '@/server/http'
import { AdminError, auditAdmin } from '@/server/admin-store'
import { database } from '@/server/db'
import { can } from '@/server/permissions'

export async function POST(request: Request) {
  try {
    const current = await actor()
    if (!current) return apiFailure('session_expired')
    const { provider: { id }, userId } = current
    if (!trustedAdminOrigin(request) || !can(current.role, 'manage')) {
      await auditAdmin(database(), id, userId, 'admin.request', '-', 'denied')
      throw new AdminError('denied')
    }
    let input
    try {
      input = adminCommand.safeParse(await readAdminJson(request))
      if (!input.success) throw new AdminError('invalid')
    } catch {
      await auditAdmin(database(), id, userId, 'admin.request', '-', 'denied')
      throw new AdminError('invalid')
    }
    return adminResponse({ ok: true, data: await executeAdmin(current, input.data) })
  } catch (error) {
    return adminFailure(error)
  }
}

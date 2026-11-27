import { sql } from 'drizzle-orm'
import type { openDatabase } from './index'

export async function grantRuntimeAccess(db: ReturnType<typeof openDatabase>['db']) {
  await db.transaction(async tx => {
    await tx.execute(sql`GRANT USAGE ON SCHEMA public TO postgrid_app`)
    await tx.execute(sql`GRANT SELECT ON provider, administrator, company, mail_server, mail_domain,
      auth_account, auth_organization, auth_member TO postgrid_app`)
    await tx.execute(sql`GRANT SELECT, UPDATE ON auth_user TO postgrid_app`)
    await tx.execute(sql`GRANT SELECT, INSERT, UPDATE, DELETE ON auth_session, auth_verification,
      auth_two_factor, auth_rate_limit, inventory_quota TO postgrid_app`)
    await tx.execute(sql`GRANT SELECT, INSERT ON audit_event TO postgrid_app`)
  })
}

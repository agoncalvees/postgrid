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
    await tx.execute(sql`GRANT SELECT, INSERT, UPDATE (status, code, resource_id, updated_at) ON mail_operation TO postgrid_app`)
    await tx.execute(sql`GRANT SELECT, INSERT ON audit_event TO postgrid_app`)
    await tx.execute(sql`GRANT INSERT ON auth_user, auth_account, auth_organization, company,
      auth_member, mail_server, mail_domain TO postgrid_app`)
    await tx.execute(sql`GRANT SELECT, INSERT ON installation_manager, manager_invite TO postgrid_app`)
    await tx.execute(sql`GRANT UPDATE (name, slug) ON auth_organization TO postgrid_app`)
    await tx.execute(sql`GRANT UPDATE (active) ON installation_manager TO postgrid_app`)
    await tx.execute(sql`GRANT UPDATE (state) ON manager_invite TO postgrid_app`)
    await tx.execute(sql`GRANT UPDATE (company_id) ON mail_domain TO postgrid_app`)
    await tx.execute(sql`GRANT DELETE ON auth_member, mail_domain TO postgrid_app`)
  })
}

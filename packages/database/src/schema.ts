import { sql } from 'drizzle-orm'
import { bigint, boolean, check, foreignKey, index, integer, numeric, pgEnum, pgTable, primaryKey, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core'

const time = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' })
// MariaDB virtual_domains.id is INT UNSIGNED (1..4294967295): bigint keeps it exact
// as a JavaScript number. Mailbox and alias IDs are BIGINT UNSIGNED, beyond bigint and
// Number.MAX_SAFE_INTEGER, so numeric(20,0) stores them and Drizzle returns strings.
const legacyDomainId = (name: string) => bigint(name, { mode: 'number' })
const legacyRowId = (name: string) => numeric(name, { precision: 20, scale: 0 })
export const user = pgTable('auth_user', {
  id: text().primaryKey(), name: text().notNull(), email: text().notNull().unique(),
  emailVerified: boolean('email_verified').default(false).notNull(), image: text(),
  createdAt: time('created_at').defaultNow().notNull(), updatedAt: time('updated_at').defaultNow().notNull(),
  twoFactorEnabled: boolean('two_factor_enabled').default(false).notNull(),
})
export const organization = pgTable('auth_organization', {
  id: text().primaryKey(), name: text().notNull(), slug: text().notNull().unique(), logo: text(),
  createdAt: time('created_at').notNull(), metadata: text(),
})
export const session = pgTable('auth_session', {
  id: text().primaryKey(), expiresAt: time('expires_at').notNull(), token: text().notNull().unique(),
  createdAt: time('created_at').defaultNow().notNull(), updatedAt: time('updated_at').notNull(),
  ipAddress: text('ip_address'), userAgent: text('user_agent'),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  activeOrganizationId: text('active_organization_id'),
}, t => [index().on(t.userId)])
export const account = pgTable('auth_account', {
  id: text().primaryKey(), accountId: text('account_id').notNull(), providerId: text('provider_id').notNull(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'), refreshToken: text('refresh_token'), idToken: text('id_token'),
  accessTokenExpiresAt: time('access_token_expires_at'), refreshTokenExpiresAt: time('refresh_token_expires_at'),
  scope: text(), password: text(), createdAt: time('created_at').defaultNow().notNull(), updatedAt: time('updated_at').notNull(),
}, t => [index().on(t.userId), unique().on(t.providerId, t.accountId)])
export const verification = pgTable('auth_verification', {
  id: text().primaryKey(), identifier: text().notNull(), value: text().notNull(), expiresAt: time('expires_at').notNull(),
  createdAt: time('created_at').defaultNow().notNull(), updatedAt: time('updated_at').defaultNow().notNull(),
}, t => [index().on(t.identifier)])
export const member = pgTable('auth_member', {
  id: text().primaryKey(), organizationId: text('organization_id').notNull().references(() => organization.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  role: text().notNull(), createdAt: time('created_at').notNull(),
}, t => [unique().on(t.organizationId, t.userId), index().on(t.userId)])
export const invitation = pgTable('auth_invitation', {
  id: text().primaryKey(), organizationId: text('organization_id').notNull().references(() => organization.id, { onDelete: 'cascade' }),
  inviterId: text('inviter_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  email: text().notNull(), role: text(), status: text().notNull(), expiresAt: time('expires_at').notNull(),
  createdAt: time('created_at').defaultNow().notNull(),
})
export const twoFactor = pgTable('auth_two_factor', {
  id: text().primaryKey(), secret: text().notNull(), backupCodes: text('backup_codes').notNull(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }).unique(),
  verified: boolean().default(true),
  failedVerificationCount: integer('failed_verification_count').default(0),
  lockedUntil: time('locked_until'),
}, t => [index().on(t.secret)])
export const rateLimit = pgTable('auth_rate_limit', {
  id: text().primaryKey(), key: text().notNull().unique(), count: integer().notNull(),
  lastRequest: bigint('last_request', { mode: 'number' }).notNull(),
})

export const provider = pgTable('provider', { id: uuid().primaryKey(), name: text().notNull() })
export const instanceRole = pgEnum('instance_role', ['master', 'operator'])
export const administrator = pgTable('administrator', {
  providerId: uuid('provider_id').notNull().references(() => provider.id),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  role: instanceRole().notNull(),
}, t => [primaryKey({ columns: [t.providerId, t.userId] })])
export const company = pgTable('company', {
  id: text().primaryKey().references(() => organization.id),
  providerId: uuid('provider_id').notNull().references(() => provider.id),
}, t => [unique().on(t.providerId, t.id)])
export const mailServer = pgTable('mail_server', {
  id: uuid().primaryKey(), providerId: uuid('provider_id').notNull().references(() => provider.id),
  name: text().notNull(), agentUrl: text('agent_url').notNull(), certificatePin: text('certificate_pin').notNull(),
}, t => [unique().on(t.providerId, t.id)])
export const domain = pgTable('mail_domain', {
  providerId: uuid('provider_id').notNull(), serverId: uuid('server_id').notNull(),
  legacyId: legacyDomainId('legacy_id').notNull(), name: text().notNull(), companyId: text('company_id').notNull(),
}, t => [
  primaryKey({ columns: [t.serverId, t.legacyId] }),
  foreignKey({ columns: [t.providerId, t.serverId], foreignColumns: [mailServer.providerId, mailServer.id] }),
  foreignKey({ columns: [t.providerId, t.companyId], foreignColumns: [company.providerId, company.id] }),
  unique().on(t.serverId, t.name), index().on(t.providerId, t.companyId, t.name),
  check('legacy_id_positive', sql`${t.legacyId} > 0`),
  check('legacy_id_unsigned_int', sql`${t.legacyId} <= 4294967295`),
])
export const audit = pgTable('audit_event', {
  id: uuid().defaultRandom().primaryKey(), providerId: uuid('provider_id').notNull().references(() => provider.id),
  actorId: text('actor_id').notNull(), action: text().notNull(), target: text().notNull(),
  outcome: text().notNull(), createdAt: time('created_at').defaultNow().notNull(),
}, t => [index().on(t.providerId, t.createdAt)])
export const inventoryQuota = pgTable('inventory_quota', {
  userId: text('user_id').primaryKey().references(() => user.id, { onDelete: 'cascade' }),
  bucket: integer().notNull(), count: integer().notNull(),
})

export const installationManager = pgTable('installation_manager', {
  providerId: uuid('provider_id').notNull().references(() => provider.id),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  active: boolean().default(true).notNull(),
}, t => [primaryKey({ columns: [t.providerId, t.userId] })])

export const managerInviteState = pgEnum('manager_invite_state', ['pending', 'accepted', 'revoked'])
export const managerInvite = pgTable('manager_invite', {
  id: uuid().primaryKey(), providerId: uuid('provider_id').notNull().references(() => provider.id),
  email: text().notNull(), name: text().notNull(), companyId: text('company_id'),
  tokenDigest: text('token_digest').notNull().unique(), state: managerInviteState().notNull(),
  expiresAt: time('expires_at').notNull(), createdAt: time('created_at').defaultNow().notNull(),
}, t => [
  foreignKey({ columns: [t.providerId, t.companyId], foreignColumns: [company.providerId, company.id] }),
  index().on(t.providerId, t.state, t.expiresAt),
])

export const mailOperationStatus = pgEnum('mail_operation_status', ['pending', 'applied', 'rejected', 'indeterminate'])
export const mailOperation = pgTable('mail_operation', {
  id: uuid().primaryKey(), providerId: uuid('provider_id').notNull(),
  actorId: text('actor_id').notNull(), serverId: uuid('server_id').notNull(),
  legacyId: legacyDomainId('legacy_id').notNull(), domainName: text('domain_name').notNull(),
  action: text().notNull(), target: text().notNull(),
  status: mailOperationStatus().default('pending').notNull(),
  code: text(), resourceId: legacyRowId('resource_id'),
  createdAt: time('created_at').defaultNow().notNull(),
  updatedAt: time('updated_at').defaultNow().notNull(),
}, t => [
  foreignKey({ columns: [t.providerId, t.serverId], foreignColumns: [mailServer.providerId, mailServer.id] }),
  index().on(t.providerId, t.actorId, t.createdAt),
  check('mail_operation_legacy_id_positive', sql`${t.legacyId} > 0`),
  check('mail_operation_legacy_id_unsigned_int', sql`${t.legacyId} <= 4294967295`),
  check('mail_operation_resource_id_unsigned_bigint', sql`${t.resourceId} between 1 and 18446744073709551615`),
])

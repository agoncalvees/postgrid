import { eq, sql } from 'drizzle-orm'
import { z } from 'zod'
import { openDatabase } from '@postgrid/database'
import { administrator, company, domain, mailServer, member, organization, provider, user } from '@postgrid/database/schema'
import { createAuth } from '../src/server/auth'

const credentials = z.object({ email: z.email(), password: z.string().min(14).max(128) })
type Credentials = z.output<typeof credentials>

function bootstrapConfig() {
  const providerId = z.uuid().parse(process.env.POSTGRID_PROVIDER_ID)
  const admin = credentials.parse({ email: process.env.POSTGRID_ADMIN_EMAIL, password: process.env.POSTGRID_ADMIN_PASSWORD })
  const demo = process.env.POSTGRID_DEMO === '1'
  if (!demo) return {
    providerId, admin, demo: null,
    name: z.string().trim().min(1).max(120).parse(process.env.POSTGRID_PROVIDER_NAME),
  }
  const manager = credentials.parse({ email: process.env.POSTGRID_MANAGER_EMAIL, password: process.env.POSTGRID_MANAGER_PASSWORD })
  const operator = process.env.POSTGRID_OPERATOR_EMAIL ? credentials.parse({
    email: process.env.POSTGRID_OPERATOR_EMAIL, password: process.env.POSTGRID_OPERATOR_PASSWORD,
  }) : null
  const lab = process.env.POSTGRID_DEMO_AGENT2_URL ? {
    agentUrl: z.url({ protocol: /^https$/ }).parse(process.env.POSTGRID_DEMO_AGENT2_URL),
    certificatePin: z.string().regex(/^[a-f0-9]{64}$/).parse(process.env.AGENT2_SERVER_PIN),
    manager: credentials.parse({ email: process.env.POSTGRID_MANAGER2_EMAIL, password: process.env.POSTGRID_MANAGER2_PASSWORD }),
  } : null
  const emails = [admin, manager, ...(operator ? [operator] : []), ...(lab ? [lab.manager] : [])].map(account => account.email.toLowerCase())
  if (emails.some(email => !email.endsWith('.test')) || new Set(emails).size !== emails.length) {
    throw new Error('Contas fictícias obrigatórias')
  }
  const agentUrl = z.url({ protocol: /^https$/ }).parse(process.env.POSTGRID_DEMO_AGENT_URL)
  const certificatePin = z.string().regex(/^[a-f0-9]{64}$/).parse(process.env.AGENT_SERVER_PIN)
  return { providerId, admin, demo: { manager, operator, agentUrl, certificatePin, lab }, name: 'Operação demonstrativa' }
}

async function seed() {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL obrigatória')
  const { providerId, admin, demo, name } = bootstrapConfig()
  const { db, close } = openDatabase(url)
  try {
    await db.transaction(async tx => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${providerId}, 0))`)
      const auth = createAuth(true, tx)

      async function ensureUser(name: string, { email, password }: Credentials) {
        const [existing] = await tx.select({ id: user.id }).from(user).where(eq(user.email, email.toLowerCase()))
        if (existing) {
          if (!demo) throw new Error('Use uma conta inédita para inicializar a instalação')
          return existing.id
        }
        const result = await auth.api.signUpEmail({ body: { name, email, password } })
        return result.user.id
      }

      const installation = { id: providerId, name }
      if (demo) await tx.insert(provider).values(installation).onConflictDoNothing()
      else await tx.insert(provider).values(installation)
      const adminId = await ensureUser(demo ? 'Admin local' : 'Admin da instalação', admin)
      await tx.insert(administrator).values({ providerId, userId: adminId, role: 'master' }).onConflictDoNothing()
      if (!demo) return

      const managerId = await ensureUser('Gestor Aroeira', demo.manager)
      const serverId = '2454210a-930d-46ed-b99b-b3d1b6fff2d2'
      const organizations = [
        { id: 'demo-company-aroeira', name: 'Aroeira Labs', slug: 'aroeira-labs', createdAt: new Date() },
        { id: 'demo-company-jatoba', name: 'Jatobá Studio', slug: 'jatoba-studio', createdAt: new Date() },
      ]
      await tx.insert(organization).values(organizations).onConflictDoNothing()
      await tx.insert(company).values(organizations.map(item => ({ id: item.id, providerId }))).onConflictDoNothing()
      await tx.insert(member).values({ id: 'demo-aroeira-manager', userId: managerId, organizationId: organizations[0].id,
        role: 'member', createdAt: new Date() }).onConflictDoNothing()
      await tx.insert(mailServer).values({
        id: serverId, providerId, name: 'Correio de demonstração', agentUrl: demo.agentUrl, certificatePin: demo.certificatePin,
      }).onConflictDoNothing()
      await tx.insert(domain).values([
        { providerId, serverId, legacyId: 1, name: 'aroeira.test', companyId: organizations[0].id },
        { providerId, serverId, legacyId: 2, name: 'contas.aroeira.test', companyId: organizations[0].id },
        { providerId, serverId, legacyId: 3, name: 'jatoba.test', companyId: organizations[1].id },
      ]).onConflictDoNothing()
      if (demo.operator) {
        const operatorId = await ensureUser('Operador local', demo.operator)
        await tx.insert(administrator).values({ providerId, userId: operatorId, role: 'operator' }).onConflictDoNothing()
      }
      if (demo.lab) {
        const manager2Id = await ensureUser('Gestora Jatobá', demo.lab.manager)
        await tx.insert(member).values({
          id: 'demo-jatoba-manager', userId: manager2Id, organizationId: organizations[1].id,
          role: 'member', createdAt: new Date(),
        }).onConflictDoNothing()

        const secondaryServer = '4b62e5a2-0fff-4668-89f2-cae4f11e3f84'
        await tx.insert(mailServer).values({
          id: secondaryServer, providerId, name: 'Correio de homologação B',
          agentUrl: demo.lab.agentUrl, certificatePin: demo.lab.certificatePin,
        }).onConflictDoNothing()
        await tx.insert(domain).values([
          { providerId, serverId: secondaryServer, legacyId: 1, name: 'oficinas.aroeira.test', companyId: organizations[0].id },
          { providerId, serverId: secondaryServer, legacyId: 4_000_000_002, name: 'operacao.jatoba.test', companyId: organizations[1].id },
        ]).onConflictDoNothing()
      }
    })
  } finally {
    await close()
  }
}

try {
  await seed()
  console.log('Instalação inicializada.')
} catch {
  console.error('Falha no bootstrap. Revise a configuração e o estado do banco administrativo.')
  process.exitCode = 1
}

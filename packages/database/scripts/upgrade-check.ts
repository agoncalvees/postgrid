// Upgrade rehearsal for the administrative PostgreSQL: applies an older migration set,
// writes data at the previous limits, applies the current migrations and verifies that
// data survive and that the unsigned identifier limits are enforced.
//   DATABASE_URL=... OLD_MIGRATIONS=/path/to/old/migrations tsx scripts/upgrade-check.ts
import { fileURLToPath } from 'node:url'
import { sql } from 'drizzle-orm'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import { openDatabase } from '../src/index'

const url = process.env.DATABASE_URL
const old = process.env.OLD_MIGRATIONS
if (!url || !old) throw new Error('DATABASE_URL e OLD_MIGRATIONS obrigatórias')
const { db, close } = openDatabase(url)
const results: string[] = []
let failures = 0
const check = (label: string, ok: boolean, detail = '') => {
  results.push(`${ok ? 'OK    ' : 'FALHOU'}  ${label}${detail ? ` -> ${detail}` : ''}`)
  if (!ok) failures++
}
async function rejects(label: string, statement: ReturnType<typeof sql>) {
  try {
    await db.transaction(async tx => { await tx.execute(statement) })
    check(label, false, 'aceito')
  } catch (error) {
    const code = (error as { cause?: { code?: string } }).cause?.code ?? (error as { code?: string }).code
    check(label, code === '23514' || code === '22003', `recusado (${code})`)
  }
}
async function accepts(label: string, statement: ReturnType<typeof sql>) {
  try {
    await db.transaction(async tx => { await tx.execute(statement) })
    check(label, true, 'aceito')
  } catch (error) {
    check(label, false, String((error as { cause?: { code?: string } }).cause?.code ?? error))
  }
}

try {
  await migrate(db, { migrationsFolder: old })
  const [{ count: before }] = await db.execute<{ count: string }>(sql`select count(*)::text as count from drizzle.__drizzle_migrations`)
  check('base anterior criada com as migrations 0000-0002', before === '3', `${before} migrations`)
  const [{ type }] = await db.execute<{ type: string }>(sql`select data_type as type from information_schema.columns where table_name = 'mail_operation' and column_name = 'resource_id'`)
  check('resource_id anterior é integer', type === 'integer', type)

  await db.execute(sql`insert into provider (id, name) values ('ce7074b5-c7ef-4c8a-90cc-fd322a657edd', 'Anterior')`)
  await db.execute(sql`insert into mail_server (id, provider_id, name, agent_url, certificate_pin) values
    ('2454210a-930d-46ed-b99b-b3d1b6fff2d2', 'ce7074b5-c7ef-4c8a-90cc-fd322a657edd', 'Servidor', 'https://agent.test:8443', ${'a'.repeat(64)})`)
  await db.execute(sql`insert into auth_organization (id, name, slug, created_at) values ('empresa', 'Empresa', 'empresa', now())`)
  await db.execute(sql`insert into company (id, provider_id) values ('empresa', 'ce7074b5-c7ef-4c8a-90cc-fd322a657edd')`)
  await db.execute(sql`insert into mail_domain (provider_id, server_id, legacy_id, name, company_id) values
    ('ce7074b5-c7ef-4c8a-90cc-fd322a657edd', '2454210a-930d-46ed-b99b-b3d1b6fff2d2', 2147483647, 'antigo.test', 'empresa')`)
  await db.execute(sql`insert into mail_operation (id, provider_id, actor_id, server_id, legacy_id, domain_name, action, target, status, resource_id) values
    ('617f4247-693e-4564-94dc-cc6096d37158', 'ce7074b5-c7ef-4c8a-90cc-fd322a657edd', 'ator', '2454210a-930d-46ed-b99b-b3d1b6fff2d2',
     2147483647, 'antigo.test', 'mailbox.suspend', '2147483647', 'applied', 2147483647)`)

  await migrate(db, { migrationsFolder: fileURLToPath(new URL('../migrations/', import.meta.url)) })
  const [{ count: after }] = await db.execute<{ count: string }>(sql`select count(*)::text as count from drizzle.__drizzle_migrations`)
  check('atualização aplicou somente a 0003', after === '4', `${after} migrations`)
  const columns = await db.execute<{ c: string }>(sql`select table_name || '.' || column_name || ' ' || data_type || coalesce('(' || numeric_precision || ',' || numeric_scale || ')', '') as c
    from information_schema.columns where (table_name, column_name) in (('mail_domain','legacy_id'),('mail_operation','legacy_id'),('mail_operation','resource_id')) order by 1`)
  check('tipos ampliados', columns.map(r => r.c).join('; ') === 'mail_domain.legacy_id bigint(64,0); mail_operation.legacy_id bigint(64,0); mail_operation.resource_id numeric(20,0)',
    columns.map(r => r.c).join('; '))
  const [kept] = await db.execute<{ d: string; o: string; r: string }>(sql`select d.legacy_id::text as d, o.legacy_id::text as o, o.resource_id::text as r
    from mail_domain d, mail_operation o`)
  check('dados anteriores preservados', kept.d === '2147483647' && kept.o === '2147483647' && kept.r === '2147483647', JSON.stringify(kept))

  const server = sql`'2454210a-930d-46ed-b99b-b3d1b6fff2d2'`
  const domainRow = (id: string) => sql`insert into mail_domain (provider_id, server_id, legacy_id, name, company_id) values
    ('ce7074b5-c7ef-4c8a-90cc-fd322a657edd', ${server}, ${sql.raw(id)}, ${'d' + id + '.test'}, 'empresa')`
  await accepts('domínio 4294967295 (INT UNSIGNED máximo)', domainRow('4294967295'))
  await accepts('domínio 4000000002', domainRow('4000000002'))
  await rejects('domínio 4294967296', domainRow('4294967296'))
  await rejects('domínio 0', domainRow('0'))
  const operation = (id: string, resource: string) => sql`insert into mail_operation (id, provider_id, actor_id, server_id, legacy_id, domain_name, action, target, status, resource_id)
    values (${id}, 'ce7074b5-c7ef-4c8a-90cc-fd322a657edd', 'ator', ${server}, 1, 'x.test', 'mailbox.suspend', 'x', 'applied', ${sql.raw(resource)})`
  await accepts('resource_id 18446744073709551615 (BIGINT UNSIGNED máximo)', operation('117f4247-693e-4564-94dc-cc6096d37158', '18446744073709551615'))
  await accepts('resource_id 9007199254740993 (2^53 + 1)', operation('217f4247-693e-4564-94dc-cc6096d37158', '9007199254740993'))
  await rejects('resource_id 18446744073709551616', operation('317f4247-693e-4564-94dc-cc6096d37158', '18446744073709551616'))
  await rejects('resource_id 0', operation('417f4247-693e-4564-94dc-cc6096d37158', '0'))
  // numeric(20,0) rounds fractional input before CHECK runs, so the database cannot
  // reject it. The panel only stores canonical decimal strings validated by the
  // contracts (resourceId), which is the effective control. Recorded, not hidden.
  await accepts('resource_id 1.5 (arredondado pelo tipo; a aplicação valida o texto canônico)', operation('517f4247-693e-4564-94dc-cc6096d37158', '1.5'))
  const [rounded] = await db.execute<{ r: string }>(sql`select resource_id::text as r from mail_operation where id = '517f4247-693e-4564-94dc-cc6096d37158'`)
  check('comportamento documentado: numeric(20,0) arredonda 1.5 para 2', rounded.r === '2', rounded.r)
  const [exact] = await db.execute<{ r: string }>(sql`select resource_id::text as r from mail_operation where id = '217f4247-693e-4564-94dc-cc6096d37158'`)
  check('valor acima de 2^53 lido sem perda', exact.r === '9007199254740993', exact.r)
} finally {
  await close()
}
console.log(results.join('\n'))
console.log(failures ? `${failures} verificação(ões) falharam.` : 'Atualização e limites aprovados.')
process.exitCode = failures ? 1 : 0

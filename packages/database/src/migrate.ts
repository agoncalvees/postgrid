import { fileURLToPath } from 'node:url'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import { openDatabase } from './index'
import { grantRuntimeAccess } from './grants'

const url = process.env.DATABASE_URL
if (!url) throw new Error('DATABASE_URL obrigatória')
const { db, close } = openDatabase(url)
try {
  await migrate(db, { migrationsFolder: fileURLToPath(new URL('../migrations/', import.meta.url)) })
  if (process.env.POSTGRID_INSTALL_GRANTS === '1') await grantRuntimeAccess(db)
} finally {
  await close()
}

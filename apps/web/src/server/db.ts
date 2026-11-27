import { openDatabase } from '@postgrid/database'

let connection: ReturnType<typeof openDatabase> | undefined
export function database() {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL obrigatória')
  connection ??= openDatabase(url)
  return connection.db
}

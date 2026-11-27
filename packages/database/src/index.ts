import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import * as schema from './schema'

export function openDatabase(url: string) {
  const client = postgres(url, { max: 10, connect_timeout: 4, idle_timeout: 30, connection: { statement_timeout: 5000 } })
  return { db: drizzle(client, { schema }), close: () => client.end() }
}

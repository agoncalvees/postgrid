import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { organization, twoFactor } from 'better-auth/plugins'
import * as schema from '@postgrid/database/schema'
import { database } from './db'

export function createAuth(bootstrap = false, connection: Parameters<typeof drizzleAdapter>[0] = database()) {
  const secret = process.env.BETTER_AUTH_SECRET
  const baseURL = process.env.BETTER_AUTH_URL
  if (!secret || secret.length < 32 || !baseURL) throw new Error('Configuração de autenticação incompleta')
  const origin = new URL(baseURL)
  if (origin.protocol !== 'https:' &&
      (origin.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(origin.hostname))) {
    throw new Error('HTTPS obrigatório fora do loopback')
  }

  return betterAuth({
    appName: 'Postgrid', baseURL, secret, trustedOrigins: [origin.origin],
    database: drizzleAdapter(connection, { provider: 'pg', schema }),
    emailAndPassword: { enabled: true, disableSignUp: !bootstrap, autoSignIn: false, minPasswordLength: 14, maxPasswordLength: 128 },
    session: { expiresIn: 60 * 60 * 12, updateAge: 60 * 60 },
    rateLimit: { enabled: true, storage: 'database', window: 60, max: 30,
      customRules: { '/sign-in/email': { window: 60, max: 8 } } },
    advanced: { useSecureCookies: origin.protocol === 'https:', ipAddress: {
      ipAddressHeaders: process.env.TRUSTED_CLIENT_IP_HEADER ? [process.env.TRUSTED_CLIENT_IP_HEADER] : [],
    } },
    plugins: [organization({ allowUserToCreateOrganization: false }), twoFactor()],
    logger: { disabled: true },
  })
}

let auth: ReturnType<typeof createAuth> | undefined
export function authentication() {
  auth ??= createAuth()
  return auth
}

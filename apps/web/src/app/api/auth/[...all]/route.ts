import { authentication } from '@/server/auth'

const readable = new Set(['get-session'])
const writable = new Set(['sign-in/email', 'sign-out', 'two-factor/enable', 'two-factor/disable', 'two-factor/verify-totp', 'two-factor/verify-backup-code'])

type Context = { params: Promise<{ all: string[] }> }

async function dispatch(request: Request, context: Context, allowed: Set<string>) {
  const path = (await context.params).all.join('/')
  if (!allowed.has(path)) return new Response(null, { status: 404 })
  if (request.method === 'POST' && request.headers.get('origin') !== new URL(process.env.BETTER_AUTH_URL!).origin) {
    return new Response(null, { status: 403 })
  }
  return authentication().handler(request)
}

export function GET(request: Request, context: Context) {
  return dispatch(request, context, readable)
}

export function POST(request: Request, context: Context) {
  return dispatch(request, context, writable)
}

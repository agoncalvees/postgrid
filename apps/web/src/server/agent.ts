import 'server-only'
import { readFile } from 'node:fs/promises'
import { request } from 'node:https'
import { checkServerIdentity } from 'node:tls'
import { isIP } from 'node:net'
import { createHash } from 'node:crypto'
import { mailboxPage, mailboxQuery } from '@postgrid/contracts'
import { prepareAgentEndpoint } from './agent-endpoint'
import type { z } from 'zod'

export type AgentEndpoint = { agentUrl: string; certificatePin: string }

export class AgentUnavailableError extends Error {
  constructor() { super('Agente indisponível') }
}

export class AgentHttpError extends AgentUnavailableError {
  constructor(readonly status: number) { super() }
}

async function credentials() {
  const { AGENT_CLIENT_CA, AGENT_CLIENT_CERT, AGENT_CLIENT_KEY } = process.env
  if (!AGENT_CLIENT_CA || !AGENT_CLIENT_CERT || !AGENT_CLIENT_KEY) throw new Error('Credenciais do agente ausentes')
  const [ca, cert, key] = await Promise.all([AGENT_CLIENT_CA, AGENT_CLIENT_CERT, AGENT_CLIENT_KEY].map(path => readFile(path)))
  return { ca, cert, key }
}

async function requestAgent(endpoint: AgentEndpoint, path: string, options: {
  query?: Record<string, string | number | undefined>
  body?: unknown
  timeout?: number
} = {}): Promise<unknown> {
  if (!/^\/v1\/[a-z-]+$/.test(path) || !/^[a-f0-9]{64}$/.test(endpoint.certificatePin)) throw new Error('Endpoint inválido')
  const deadline = AbortSignal.timeout(options.timeout ?? 5000)
  const [{ origin, address, family, port, servername }, tls] = await Promise.all([prepareAgentEndpoint(endpoint.agentUrl), credentials()])
  const url = new URL(path, origin)
  for (const [key, value] of Object.entries(options.query ?? {})) {
    if (value !== undefined) url.searchParams.set(key, String(value))
  }

  const body = options.body === undefined ? undefined : JSON.stringify(options.body)
  const raw = await new Promise<string>((resolve, reject) => {
    const req = request(url, {
      ...tls, minVersion: 'TLSv1.3', signal: deadline, agent: false,
      // The connection goes to the vetted address and port (the local tunnel port in
      // tunnel mode). TLS keeps the origin host name for SNI, SAN and pin checks.
      lookup(_hostname, _options, callback) { callback(null, address, family) },
      family, port,
      ...(isIP(servername) ? {} : { servername }),
      method: body === undefined ? 'GET' : 'POST',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
      checkServerIdentity(host, certificate) {
        const identityError = checkServerIdentity(host, certificate)
        if (identityError) return identityError
        if (createHash('sha256').update(certificate.raw).digest('hex') !== endpoint.certificatePin) return new Error('Identidade do agente inválida')
      },
    }, response => {
      response.once('error', reject)
      if (response.statusCode !== 200) {
        response.resume()
        reject(new AgentHttpError(response.statusCode ?? 502))
        return
      }
      let bytes = 0
      const chunks: Buffer[] = []
      response.on('data', (chunk: Buffer) => {
        bytes += chunk.length
        if (bytes > 256 * 1024) req.destroy(new Error('Resposta excede limite'))
        else chunks.push(chunk)
      })
      response.once('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    })
    req.once('error', reject)
    req.end(body)
  })
  return JSON.parse(raw) as unknown
}

export async function callAgent(endpoint: AgentEndpoint, path: string, options: {
  query?: Record<string, string | number | undefined>
  body?: unknown
  timeout?: number
} = {}) {
  try {
    return await requestAgent(endpoint, path, options)
  } catch (cause) {
    if (cause instanceof AgentUnavailableError) throw cause
    throw new AgentUnavailableError()
  }
}

export async function readAgent(endpoint: AgentEndpoint, query: z.input<typeof mailboxQuery>) {
  return mailboxPage.parse(await callAgent(endpoint, '/v1/mailboxes', { query: mailboxQuery.parse(query) }))
}

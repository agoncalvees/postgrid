import 'server-only'
import { readFile } from 'node:fs/promises'
import { request } from 'node:https'
import { checkServerIdentity } from 'node:tls'
import { createHash } from 'node:crypto'
import { mailboxPage, mailboxQuery } from '@postgrid/contracts'
import type { z } from 'zod'

type Endpoint = { agentUrl: string; certificatePin: string }

async function credentials() {
  const { AGENT_CLIENT_CA, AGENT_CLIENT_CERT, AGENT_CLIENT_KEY } = process.env
  if (!AGENT_CLIENT_CA || !AGENT_CLIENT_CERT || !AGENT_CLIENT_KEY) throw new Error('Credenciais do agente ausentes')
  const [ca, cert, key] = await Promise.all([AGENT_CLIENT_CA, AGENT_CLIENT_CERT, AGENT_CLIENT_KEY].map(path => readFile(path)))
  return { ca, cert, key }
}

export async function readAgent(endpoint: Endpoint, query: z.input<typeof mailboxQuery>) {
  const origin = new URL(endpoint.agentUrl)
  if (origin.protocol !== 'https:' || origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash ||
      !/^[a-f0-9]{64}$/.test(endpoint.certificatePin)) throw new Error('Endpoint inválido')
  const url = new URL('/v1/mailboxes', origin)
  for (const [key, value] of Object.entries(mailboxQuery.parse(query))) {
    if (value !== undefined) url.searchParams.set(key, String(value))
  }

  const tls = await credentials()
  const raw = await new Promise<string>((resolve, reject) => {
    const req = request(url, {
      ...tls, minVersion: 'TLSv1.3', signal: AbortSignal.timeout(5000), agent: false,
      checkServerIdentity(host, certificate) {
        const identityError = checkServerIdentity(host, certificate)
        if (identityError) return identityError
        if (createHash('sha256').update(certificate.raw).digest('hex') !== endpoint.certificatePin) return new Error('Identidade do agente inválida')
      },
    }, response => {
      if (response.statusCode !== 200) {
        response.resume()
        reject(new Error('Consulta recusada pelo agente'))
        return
      }
      let bytes = 0
      const chunks: Buffer[] = []
      response.on('data', (chunk: Buffer) => {
        bytes += chunk.length
        if (bytes > 256 * 1024) req.destroy(new Error('Resposta excede limite'))
        else chunks.push(chunk)
      })
      response.once('error', reject)
      response.once('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    })
    req.once('error', reject)
    req.end()
  })
  return mailboxPage.parse(JSON.parse(raw))
}

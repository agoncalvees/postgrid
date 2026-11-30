import { lookup } from 'node:dns/promises'
import { BlockList, isIP } from 'node:net'

const protectedAddresses = new BlockList()
protectedAddresses.addSubnet('0.0.0.0', 8, 'ipv4')
protectedAddresses.addSubnet('127.0.0.0', 8, 'ipv4')
protectedAddresses.addSubnet('169.254.0.0', 16, 'ipv4')
protectedAddresses.addSubnet('224.0.0.0', 3, 'ipv4')
protectedAddresses.addAddress('100.100.100.200', 'ipv4')
protectedAddresses.addAddress('168.63.129.16', 'ipv4')
protectedAddresses.addAddress('fd00:ec2::254', 'ipv6')
protectedAddresses.addSubnet('2001::', 32, 'ipv6')
protectedAddresses.addSubnet('2002::', 16, 'ipv6')

const unicastV6 = new BlockList()
unicastV6.addSubnet('2000::', 3, 'ipv6')
unicastV6.addSubnet('fc00::', 7, 'ipv6')

function destinationOrigin(raw: string) {
  const match = /^https:\/\/([^\s\\/?#@%]+)\/?$/i.exec(raw)
  if (!match) throw new Error('Origem do agente inválida')
  const origin = new URL(raw)
  const written = match[1].toLowerCase()
  const host = origin.hostname.toLowerCase()
  const ipv6Literal = /^\[[0-9a-f:.]+\](?::\d+)?$/.test(written) && isIP(host.slice(1, -1)) === 6
  const exactHost = written === origin.host || (!origin.port && written === `${host}:443`)
  const dnsName = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/.test(host)
  if ((!exactHost && !ipv6Literal) || (!dnsName && !ipv6Literal) || host.length > 253) {
    throw new Error('Host do agente inválido')
  }
  return origin
}

function addressAllowlist(origin: URL) {
  const configured = (process.env.POSTGRID_AGENT_ENDPOINTS ?? '').split(',').map(value => value.trim()).filter(Boolean)
  for (const entry of configured) {
    const [raw, addresses, ...unexpected] = entry.split('=')
    if (destinationOrigin(raw).origin !== origin.origin) continue
    if (unexpected.length || addresses === '') throw new Error('Configuração de destinos inválida')
    if (addresses === undefined) return null
    const list = new BlockList()
    for (const range of addresses.split('|')) {
      const [address, bits, ...unexpected] = range.trim().split('/')
      const family = isIP(address)
      if (!family || unexpected.length || (bits !== undefined && !/^\d+$/.test(bits))) {
        throw new Error('Faixa de destino inválida')
      }
      const type = family === 6 ? 'ipv6' : 'ipv4'
      if (bits === undefined) list.addAddress(address, type)
      else list.addSubnet(address, Number(bits), type)
    }
    return list
  }
  throw new Error('Destino do agente fora da configuração autorizada')
}

// SSH tunnel mode for self-hosted installations. The installation operator maps a
// logical agent origin to a local forwarded port in POSTGRID_AGENT_TUNNELS, e.g.
//   https://postgrid-agent.papa1.internal:8443=127.0.0.1:18443
// The logical name is never resolved; it is the TLS server name checked against the
// agent certificate SAN, together with the CA and the leaf pin. Only exact origins
// listed by the operator use loopback; every other origin keeps the SSRF rules.
type Tunnel = { address: '127.0.0.1' | '::1'; family: 4 | 6; port: number }
const tunnelTarget = /^(127\.0\.0\.1|\[::1\]):([1-9][0-9]{3,4})$/

function tunnelEntries() {
  const configured = (process.env.POSTGRID_AGENT_TUNNELS ?? '').split(',').map(value => value.trim()).filter(Boolean)
  if (configured.length > 32) throw new Error('Configuração de túneis inválida')
  const entries = new Map<string, Tunnel>()
  const ports = new Set<string>()
  for (const entry of configured) {
    const [raw, target, ...unexpected] = entry.split('=')
    if (unexpected.length || !raw || !target) throw new Error('Configuração de túneis inválida')
    const origin = destinationOrigin(raw)
    const host = origin.hostname
    if (isIP(host.replace(/^\[|\]$/g, '')) || host === 'localhost' || host.endsWith('.localhost') || !host.includes('.')) {
      throw new Error('O túnel exige um nome lógico DNS presente no certificado do agente')
    }
    const match = tunnelTarget.exec(target.trim())
    const port = match ? Number(match[2]) : 0
    if (!match || port < 1024 || port > 65535 || entries.has(origin.origin) || ports.has(target.trim())) {
      throw new Error('Destino de túnel inválido')
    }
    ports.add(target.trim())
    entries.set(origin.origin, match[1] === '127.0.0.1'
      ? { address: '127.0.0.1', family: 4, port }
      : { address: '::1', family: 6, port })
  }
  return entries
}

function listedAsDirect(origin: URL) {
  return (process.env.POSTGRID_AGENT_ENDPOINTS ?? '').split(',').map(value => value.trim()).filter(Boolean)
    .some(entry => destinationOrigin(entry.split('=')[0]).origin === origin.origin)
}

function localLabTarget(origin: URL) {
  if (process.env.POSTGRID_LOCAL_LAB !== '1' || Number(origin.port) < 1024 ||
      !['localhost', '127.0.0.1'].includes(origin.hostname)) return false
  const panel = process.env.BETTER_AUTH_URL && new URL(process.env.BETTER_AUTH_URL)
  return Boolean(panel && panel.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(panel.hostname))
}

async function resolve(host: string) {
  const family = isIP(host)
  if (family) return [{ family, address: host }]
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      lookup(host, { all: true, order: 'verbatim' }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Resolução do agente expirou')), 3000)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

export type AgentDestination = { origin: URL; address: string; family: 4 | 6; port: number; servername: string; tunnel: boolean }

export async function prepareAgentEndpoint(raw: string): Promise<AgentDestination> {
  const origin = destinationOrigin(raw)
  const tunnel = tunnelEntries().get(origin.origin)
  if (tunnel) {
    if (listedAsDirect(origin)) throw new Error('Origem configurada como túnel e como destino direto')
    return { origin, ...tunnel, servername: origin.hostname, tunnel: true }
  }
  const restrictedAddresses = addressAllowlist(origin)
  const localLab = localLabTarget(origin)
  const host = origin.hostname.startsWith('[') ? origin.hostname.slice(1, -1) : origin.hostname
  if (!localLab && (host === 'localhost' || host.endsWith('.localhost'))) throw new Error('Destino do agente proibido')
  const answers = await resolve(host)
  const vetted = answers.map(({ address, family }) => {
    if ((family !== 4 && family !== 6) || family !== isIP(address)) throw new Error('Endereço do agente inválido')
    const type = family === 6 ? 'ipv6' : 'ipv4'
    const permitted = localLab ? address === '127.0.0.1' || address === '::1' :
      !protectedAddresses.check(address, type) && (family === 4 || unicastV6.check(address, type))
    if (!permitted || (restrictedAddresses && !restrictedAddresses.check(address, type))) {
      throw new Error('Endereço do agente fora do escopo autorizado')
    }
    return { address, family } as const
  })
  const selected = (localLab && vetted.find(answer => answer.family === 4)) || vetted[0]
  if (!selected) throw new Error('Agente sem endereço resolvido')
  return { origin, ...selected, port: Number(origin.port || 443), servername: host, tunnel: false }
}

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

export async function prepareAgentEndpoint(raw: string): Promise<{ origin: URL; address: string; family: 4 | 6 }> {
  const origin = destinationOrigin(raw)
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
  return { origin, ...selected }
}

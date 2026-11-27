import { randomBytes, X509Certificate } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const local = fileURLToPath(new URL('../../.local/', import.meta.url))
mkdirSync(local, { recursive: true, mode: 0o700 })
if (existsSync(new URL('../../.local/compose.env', import.meta.url))) {
  console.log('Ambiente fictício já preparado em .local.')
  process.exit(0)
}

chmodSync(local, 0o700)
const openssl = (args) => execFileSync(process.env.OPENSSL_BIN || 'openssl', args, { cwd: local, stdio: ['ignore', 'ignore', 'ignore'] })
const write = (name, content, mode = 0o600) => writeFileSync(new URL(`../../.local/${name}`, import.meta.url), content, { mode })
try {
  openssl(['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:P-256', '-noenc',
    '-keyout', 'ca.key', '-out', 'ca.pem', '-days', '30', '-subj', '/CN=Postgrid local test CA',
    '-addext', 'basicConstraints=critical,CA:TRUE', '-addext', 'keyUsage=critical,keyCertSign,cRLSign'])
  for (const [name, extensions] of [
    ['agent', 'extendedKeyUsage=serverAuth\nsubjectAltName=DNS:agent,DNS:localhost,IP:127.0.0.1\n'],
    ['panel', 'extendedKeyUsage=clientAuth\n'],
  ]) {
    write(`${name}.ext`, `basicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature\n${extensions}`)
    openssl(['req', '-new', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:P-256', '-noenc',
      '-keyout', `${name}.key`, '-out', `${name}.csr`, '-subj', `/CN=postgrid-local-${name}`])
    openssl(['x509', '-req', '-in', `${name}.csr`, '-CA', 'ca.pem', '-CAkey', 'ca.key',
      '-CAcreateserial', '-out', `${name}.pem`, '-days', '30', '-extfile', `${name}.ext`])
  }
} catch {
  console.error('Não foi possível gerar a PKI. Use OpenSSL 3 ou configure OPENSSL_BIN.')
  process.exit(1)
}

const pin = (name) => new X509Certificate(readFileSync(new URL(`../../.local/${name}.pem`, import.meta.url)))
  .fingerprint256.replaceAll(':', '').toLowerCase()
const secret = () => randomBytes(24).toString('hex')
const pg = secret()
const mariaRoot = secret()
const mariaReader = secret()
const master = secret()
const manager = secret()
write('mail-dsn', `postgrid_reader:${mariaReader}@tcp(mariadb:3306)/mailserver`, 0o644)
// The containing directory is private. Only the intended leaf files are mounted in each container.
for (const name of ['ca.pem', 'agent.pem', 'agent.key', 'panel.pem', 'panel.key']) {
  chmodSync(new URL(`../../.local/${name}`, import.meta.url), 0o644)
}
write('compose.env', Object.entries({
  POSTGRES_PASSWORD: pg, POSTGRES_APP_PASSWORD: secret(), MARIADB_ROOT_PASSWORD: mariaRoot, MAIL_READER_PASSWORD: mariaReader,
  BETTER_AUTH_SECRET: secret(), POSTGRID_PROVIDER_ID: 'ce7074b5-c7ef-4c8a-90cc-fd322a657edd',
  POSTGRID_ADMIN_EMAIL: 'admin@postgrid.test', POSTGRID_ADMIN_PASSWORD: master,
  POSTGRID_MANAGER_EMAIL: 'gestor@postgrid.test', POSTGRID_MANAGER_PASSWORD: manager,
  AGENT_SERVER_PIN: pin('agent'), AGENT_CLIENT_PIN: pin('panel'),
}).map(([key, value]) => `${key}=${value}`).join('\n') + '\n')
console.log('Ambiente fictício preparado em .local. As credenciais de teste estão em .local/compose.env.')

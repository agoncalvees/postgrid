import { randomBytes, X509Certificate } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const lab = process.argv.includes('--lab')
const directory = new URL(lab ? '../../.local/lab/' : '../../.local/', import.meta.url)
const local = fileURLToPath(directory)
mkdirSync(local, { recursive: true, mode: 0o700 })
if (existsSync(new URL('compose.env', directory))) {
  console.log(`Ambiente fictício já preparado em ${local}`)
  process.exit(0)
}

chmodSync(local, 0o700)
const openssl = (args) => execFileSync(process.env.OPENSSL_BIN || 'openssl', args, { cwd: local, stdio: ['ignore', 'ignore', 'ignore'] })
const write = (name, content, mode = 0o600) => writeFileSync(new URL(name, directory), content, { mode })
const identities = [
  ['agent', 'extendedKeyUsage=serverAuth\nsubjectAltName=DNS:agent,DNS:localhost,IP:127.0.0.1\n'],
  ['panel', 'extendedKeyUsage=clientAuth\n'],
]
if (lab) identities.push(
  ['agent2', 'extendedKeyUsage=serverAuth\nsubjectAltName=DNS:agent2\n'],
  ['mail', 'extendedKeyUsage=serverAuth\nsubjectAltName=DNS:mail,DNS:mail2,DNS:localhost,IP:127.0.0.1\n'],
)
try {
  openssl(['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:P-256', '-noenc',
    '-keyout', 'ca.key', '-out', 'ca.pem', '-days', '30', '-subj', '/CN=Postgrid local test CA',
    '-addext', 'basicConstraints=critical,CA:TRUE', '-addext', 'keyUsage=critical,keyCertSign,cRLSign'])
  for (const [name, extensions] of identities) {
    write(`${name}.ext`, `basicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature\n${extensions}`)
    openssl(['req', '-new', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:P-256', '-noenc',
      '-keyout', `${name}.key`, '-out', `${name}.csr`, '-subj', `/CN=postgrid-local-${name}`])
    openssl(['x509', '-req', '-in', `${name}.csr`, '-CA', 'ca.pem', '-CAkey', 'ca.key',
      '-CAcreateserial', '-out', `${name}.pem`, '-days', '30', '-extfile', `${name}.ext`])
    rmSync(new URL(`${name}.csr`, directory))
    rmSync(new URL(`${name}.ext`, directory))
  }
  chmodSync(new URL('ca.key', directory), 0o600)
} catch {
  console.error('Não foi possível gerar a PKI. Use OpenSSL 3 ou configure OPENSSL_BIN.')
  process.exit(1)
}

const pin = (name) => new X509Certificate(readFileSync(new URL(`${name}.pem`, directory)))
  .fingerprint256.replaceAll(':', '').toLowerCase()
const secret = () => randomBytes(24).toString('hex')
const pg = secret()
const mariaRoot = secret()
const mariaReader = secret()
const master = secret()
const manager = secret()
write('mail-dsn', `postgrid_reader:${mariaReader}@tcp(mariadb:3306)/mailserver`, 0o644)
// The containing directory is private. Only the intended leaf files are mounted in each container.
for (const name of ['ca.pem', ...identities.flatMap(([name]) => [`${name}.pem`, `${name}.key`])]) {
  chmodSync(new URL(name, directory), 0o644)
}
const values = {
  POSTGRES_PASSWORD: pg, POSTGRES_APP_PASSWORD: secret(), MARIADB_ROOT_PASSWORD: mariaRoot, MAIL_READER_PASSWORD: mariaReader,
  BETTER_AUTH_SECRET: secret(), POSTGRID_PROVIDER_ID: 'ce7074b5-c7ef-4c8a-90cc-fd322a657edd',
  POSTGRID_ADMIN_EMAIL: 'admin@postgrid.test', POSTGRID_ADMIN_PASSWORD: master,
  POSTGRID_MANAGER_EMAIL: 'gestor@postgrid.test', POSTGRID_MANAGER_PASSWORD: manager,
  AGENT_SERVER_PIN: pin('agent'), AGENT_CLIENT_PIN: pin('panel'),
}
if (lab) {
  Object.assign(values, {
    MARIADB2_ROOT_PASSWORD: secret(), MAIL_READER2_PASSWORD: secret(),
    MAIL_WRITER_PASSWORD: secret(), MAIL_WRITER2_PASSWORD: secret(),
    LAB_POSTFIX_PASSWORD: secret(), LAB_POSTFIX2_PASSWORD: secret(),
    LAB_DOVECOT_PASSWORD: secret(), LAB_DOVECOT2_PASSWORD: secret(),
    LAB_MAIL_CONTACT_PASSWORD: secret(), LAB_MAIL_SHA512_PASSWORD: secret(),
    // Traditional DES crypt accepts up to eight characters.
    LAB_MAIL_CRYPT_PASSWORD: randomBytes(6).toString('base64url'),
    LAB_MAIL_SECOND_PASSWORD: secret(),
    POSTGRID_OPERATOR_EMAIL: 'operador@postgrid.test', POSTGRID_OPERATOR_PASSWORD: secret(),
    POSTGRID_MANAGER2_EMAIL: 'gestora@postgrid.test', POSTGRID_MANAGER2_PASSWORD: secret(),
    AGENT2_SERVER_PIN: pin('agent2'), POSTGRID_LAB: '1',
  })
  write('mail2-dsn', `postgrid_reader:${values.MAIL_READER2_PASSWORD}@tcp(mariadb2:3306)/mailserver`, 0o644)
  write('mail-writer-dsn', `postgrid_writer:${values.MAIL_WRITER_PASSWORD}@tcp(mariadb:3306)/mailserver`, 0o644)
  write('mail-writer2-dsn', `postgrid_writer:${values.MAIL_WRITER2_PASSWORD}@tcp(mariadb2:3306)/mailserver`, 0o644)
  write('roundcube-a-key', randomBytes(18).toString('base64url'))
  write('roundcube-b-key', randomBytes(18).toString('base64url'))
}
write('compose.env', Object.entries(values).map(([key, value]) => `${key}=${value}`).join('\n') + '\n')
console.log(`Ambiente fictício preparado. Credenciais de teste em ${fileURLToPath(new URL('compose.env', directory))}`)

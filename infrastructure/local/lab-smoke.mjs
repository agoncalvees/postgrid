import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, writeFileSync, unlinkSync, rmdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadEnvFile } from 'node:process'

loadEnvFile(process.argv[2] ?? '.local/lab/compose.env')
const env = process.env
const executable = process.platform === 'win32' ? 'curl.exe' : 'curl'
const ca = '.local/lab/ca.pem'
function curl(args, input, expected = true) {
  const result = spawnSync(executable, ['--silent', '--fail', '--max-time', '15', ...args],
    { input, encoding: 'utf-8', maxBuffer: 256 * 1024 })
  if ((result.status === 0) !== expected) throw new Error('Resultado inesperado no protocolo do laboratório.')
  return result.stdout ?? ''
}
function credentials(user, password) {
  if (!/^[0-9a-f]{48}$/.test(password ?? '')) throw new Error('Credencial fictícia ausente ou inválida.')
  return `user = "${user}:${password}"\n`
}
function list(port, user, password) {
  return curl(['--config', '-', '--cacert', ca, `imaps://localhost:${port}/`], credentials(user, password))
}

const health = JSON.parse(curl([`${env.BETTER_AUTH_URL ?? 'http://localhost:3000'}/api/health`]))
if (health.status !== 'ok') throw new Error('PostgreSQL indisponível.')
const imap = env.LAB_IMAP_PORT ?? '1993'
const imap2 = env.LAB_IMAP2_PORT ?? '2993'
const smtp = env.LAB_SMTP_PORT ?? '1587'
const sender = 'contato@aroeira.test'
for (const [port, user, password] of [
  [imap, sender, env.LAB_MAIL_CONTACT_PASSWORD],
  [imap, 'financeiro@aroeira.test', env.LAB_MAIL_SHA512_PASSWORD],
  [imap, 'cobranca@contas.aroeira.test', env.LAB_MAIL_CRYPT_PASSWORD],
  [imap2, 'contato@oficinas.aroeira.test', env.LAB_MAIL_SECOND_PASSWORD],
]) list(port, user, password)

const subject = `Postgrid lab ${randomUUID()}`
const auth = credentials(sender, env.LAB_MAIL_CONTACT_PASSWORD)
const directory = mkdtempSync(join(tmpdir(), 'postgrid-lab-'))
const messageFile = join(directory, 'message.eml')
function submit(recipient, allowed) {
  const payload = `From: ${sender}\r\nTo: ${recipient}\r\nSubject: ${subject}\r\n\r\nTeste do laboratorio Postgrid.\r\n`
  writeFileSync(messageFile, payload, { mode: 0o600 })
  curl(['--config', '-', '--cacert', ca, '--ssl-reqd', `smtp://localhost:${smtp}`, '--mail-from', sender,
    '--mail-rcpt', recipient, '--upload-file', messageFile], auth, allowed)
}
try {
  submit('oi@aroeira.test', true)
  submit('blocked@outbound.test', false)
} finally {
  unlinkSync(messageFile)
  rmdirSync(directory)
}

for (let attempt = 0; attempt < 12; attempt++) {
  const matches = curl(['--config', '-', '--cacert', ca, `imaps://localhost:${imap}/INBOX`,
    '--request', `SEARCH HEADER Subject "${subject}"`], auth)
  if (/\* SEARCH\s+\d/.test(matches)) break
  if (attempt === 11) throw new Error('Mensagem do alias ausente na caixa de destino.')
  await new Promise(resolve => setTimeout(resolve, 1000))
}
for (const port of [env.LAB_ROUNDCUBE_PORT ?? '8080', env.LAB_ROUNDCUBE2_PORT ?? '8081']) {
  curl([`http://localhost:${port}/`])
}

// Legacy alias with several destinations (UNIQUE(source, destination)): Postfix
// must deliver one message to every destination row.
const fanout = `Postgrid fanout ${randomUUID()}`
const fanoutDirectory = mkdtempSync(join(tmpdir(), 'postgrid-lab-'))
const fanoutFile = join(fanoutDirectory, 'message.eml')
try {
  writeFileSync(fanoutFile, `From: ${sender}\r\nTo: equipe@aroeira.test\r\nSubject: ${fanout}\r\n\r\nTeste de alias com varios destinos.\r\n`, { mode: 0o600 })
  curl(['--config', '-', '--cacert', ca, '--ssl-reqd', `smtp://localhost:${smtp}`, '--mail-from', sender,
    '--mail-rcpt', 'equipe@aroeira.test', '--upload-file', fanoutFile], auth)
} finally {
  unlinkSync(fanoutFile)
  rmdirSync(fanoutDirectory)
}
for (const [user, password] of [[sender, env.LAB_MAIL_CONTACT_PASSWORD], ['financeiro@aroeira.test', env.LAB_MAIL_SHA512_PASSWORD]]) {
  for (let attempt = 0; attempt < 12; attempt++) {
    const matches = curl(['--config', '-', '--cacert', ca, `imaps://localhost:${imap}/INBOX`,
      '--request', `SEARCH HEADER Subject "${fanout}"`], credentials(user, password))
    if (/\* SEARCH\s+\d/.test(matches)) break
    if (attempt === 11) throw new Error('Alias com vários destinos não entregou a todos os destinos.')
    await new Promise(resolve => setTimeout(resolve, 1000))
  }
}

// The preflight parser must find BLF-CRYPT inside the lab's `passdb sql { }`.
const compose = ['compose', '--env-file', process.argv[2] ?? '.local/lab/compose.env',
  '-f', 'compose.yaml', '-f', 'compose.demo.yaml', '-f', 'compose.lab.yaml']
for (const service of ['mail', 'mail2']) {
  const doveconf = spawnSync('docker', [...compose, 'exec', '-T', service, 'doveconf', '-n'], { encoding: 'utf-8', maxBuffer: 1024 * 1024 })
  if (doveconf.status !== 0) throw new Error(`doveconf indisponível no serviço ${service}.`)
  const parsed = spawnSync('awk', ['-f', 'infrastructure/deploy/dovecot-passdb-scheme.awk'], { input: doveconf.stdout, encoding: 'utf-8' })
  if (parsed.status !== 0 || parsed.stdout.trim() !== 'sql BLF-CRYPT') {
    throw new Error(`Esquema do passdb sql inesperado no serviço ${service}.`)
  }
}
console.log('PostgreSQL, IMAPS, SMTP, entrega de alias simples e com vários destinos, bloqueio externo, esquema do passdb e Roundcube passaram.')

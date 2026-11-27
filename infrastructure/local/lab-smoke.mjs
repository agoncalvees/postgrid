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
console.log('PostgreSQL, IMAPS, SMTP, entrega de alias, bloqueio externo e disponibilidade HTTP do Roundcube passaram.')

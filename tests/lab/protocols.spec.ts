import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, unlinkSync, rmdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { connect as tlsConnect } from 'node:tls'
import { expect, test } from '@playwright/test'

const origin = process.env.BETTER_AUTH_URL ?? 'http://localhost:3000'
const server = '2454210a-930d-46ed-b99b-b3d1b6fff2d2'
const second = '4b62e5a2-0fff-4668-89f2-cae4f11e3f84'
const domain = 'aroeira.test'
const ca = '.local/lab/ca.pem'
const sender = 'contato@aroeira.test'
const imap = process.env.LAB_IMAP_PORT ?? '1993'
const smtp = process.env.LAB_SMTP_PORT ?? '1587'

function curl(args: string[], login: string, password: string) {
  if (!/^[a-z0-9.@_-]+$/.test(login) || !/^[a-f0-9]{48}$/.test(password)) throw new Error('Credencial fictícia inválida.')
  return spawnSync(process.platform === 'win32' ? 'curl.exe' : 'curl', [
    '--silent', '--fail', '--max-time', '15', '--config', '-', '--cacert', ca, ...args,
  ], { input: `user = "${login}:${password}"\n`, encoding: 'utf-8' })
}

function list(mailbox: string, password: string) {
  return curl([`imaps://localhost:${imap}/`], mailbox, password).status === 0
}

async function openImapSession(mailbox: string, password: string) {
  const socket = tlsConnect({ host: 'localhost', port: Number(imap), ca: readFileSync(ca), servername: 'localhost' })
  let buffered = ''
  const readUntil = (pattern: RegExp) => new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => { cleanup(); reject(new Error('IMAP não respondeu no prazo.')) }, 5000)
    const onData = (chunk: Buffer) => {
      buffered += chunk.toString('utf8')
      if (pattern.test(buffered)) { const result = buffered; buffered = ''; cleanup(); resolve(result) }
    }
    const onError = (error: Error) => { cleanup(); reject(error) }
    const cleanup = () => { clearTimeout(timer); socket.off('data', onData); socket.off('error', onError) }
    socket.on('data', onData)
    socket.once('error', onError)
  })
  await new Promise<void>((resolve, reject) => {
    socket.once('secureConnect', resolve)
    socket.once('error', reject)
  })
  await readUntil(/^\* OK/m)
  const command = async (tag: string, value: string, expected: RegExp) => {
    socket.write(`${tag} ${value}\r\n`)
    return readUntil(expected)
  }
  const login = await command('a', `LOGIN "${mailbox}" "${password}"`, /^a OK/m)
  expect(login).toMatch(/^a OK/m)
  return { socket, command }
}

test('painel cria uma caixa que autentica no IMAP e Roundcube e recebe por um alias', async ({ page }) => {
  test.setTimeout(120_000)
  const admin = process.env.POSTGRID_ADMIN_EMAIL
  const secret = process.env.POSTGRID_ADMIN_PASSWORD
  const senderPassword = process.env.LAB_MAIL_CONTACT_PASSWORD
  if (!admin || !secret || !senderPassword) throw new Error('Inicie o laboratório de e-mail completo.')
  await page.goto('/entrar')
  await page.getByLabel('E-mail da conta').fill(admin)
  await page.getByLabel('Senha', { exact: true }).fill(secret)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page.getByRole('heading', { name: 'Visão geral' })).toBeVisible()
  const local = 'imap-' + randomUUID().slice(0, 8)
  const mailbox = `${local}@${domain}`
  const address = `alias-${local}@${domain}`
  await page.goto(`/caixas-postais?${new URLSearchParams({ server, domain })}`)
  await page.getByRole('button', { name: 'Criar caixa postal' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Parte local do endereço').fill(local)
  await dialog.getByRole('button', { name: 'Gerar senha forte' }).click()
  const password = await dialog.getByLabel('Nova senha').inputValue()
  await dialog.getByRole('button', { name: 'Confirmar' }).click()
  await expect(page.getByText('Operação concluída.')).toBeVisible()
  expect(list(mailbox, password)).toBe(true)

  const first = await page.request.get(`/api/mailboxes?${new URLSearchParams({ server, domain, mailboxId: '1' })}`)
  const other = await page.request.get(`/api/mailboxes?${new URLSearchParams({ server: second, domain: 'oficinas.aroeira.test', mailboxId: '9007199254740993' })}`)
  expect((await first.json()).email).toBe(sender)
  expect(await other.json()).toEqual({ id: '9007199254740993', email: 'contato@oficinas.aroeira.test', active: true })

  // Legacy identifiers beyond INT and 2^53 and multi-destination aliases stay exact.
  type AliasRow = { id: string; source: string; destination: string }
  const wideAliases = await page.request.get(`/api/aliases?${new URLSearchParams({ server: second, domain: 'oficinas.aroeira.test' })}`)
  expect(((await wideAliases.json()).items as AliasRow[]).map(item => item.id))
    .toEqual(['18446744073709550001', '18446744073709550003', '18446744073709550005'])
  const wideDomain = await page.request.get(`/api/mailboxes?${new URLSearchParams({ server: second, domain: 'operacao.jatoba.test' })}`)
  expect((await wideDomain.json()).items).toEqual([{ id: '9007199254740997', email: 'suporte@operacao.jatoba.test', active: true }])
  const groupPage = await page.request.get(`/api/aliases?${new URLSearchParams({ server, domain, search: 'equipe@' })}`)
  const group = ((await groupPage.json()).items as AliasRow[]).filter(item => item.source === `equipe@${domain}`)
  expect(group.map(item => item.destination).sort()).toEqual([`contato@${domain}`, `financeiro@${domain}`])
  const groupEdit = await page.request.post('/api/aliases', { headers: { origin }, data: {
    server, domain, operation: randomUUID(), action: 'alias.update', aliasId: group[0].id, source: 'equipe', destination: 'contato',
    previousSource: group[0].source, previousDestination: group[0].destination,
  } })
  expect(await groupEdit.json()).toMatchObject({ status: 'rejected', code: 'alias_multiple_destinations' })
  const throughGroup = await page.request.post('/api/aliases', { headers: { origin }, data: {
    server, domain, operation: randomUUID(), action: 'alias.create', source: `via-${local}`, destination: 'equipe',
  } })
  expect(await throughGroup.json()).toMatchObject({ status: 'rejected', code: 'alias_multiple_destinations' })

  const alias = await page.request.post('/api/aliases', { headers: { origin }, data: {
    server, domain, operation: randomUUID(), action: 'alias.create', source: address.split('@')[0], destination: local,
  } })
  const aliasReceipt = await alias.json()
  expect(aliasReceipt.status).toBe('applied')
  expect(aliasReceipt.resourceId).toMatch(/^[1-9][0-9]*$/)
  const aliasPage = await page.request.get(`/api/aliases?${new URLSearchParams({ server, domain, search: address })}`)
  const aliasId = ((await aliasPage.json()).items as AliasRow[])
    .find(item => item.source === address)?.id
  expect(aliasId).toBeTruthy()
  const update = await page.request.post('/api/aliases', { headers: { origin }, data: {
    server, domain, operation: randomUUID(), action: 'alias.update', aliasId,
    source: address.split('@')[0], destination: local,
    previousSource: address, previousDestination: `${local}@${domain}`,
  } })
  expect((await update.json()).status).toBe('applied')
  const cycle = await page.request.post('/api/aliases', { headers: { origin }, data: {
    server, domain, operation: randomUUID(), action: 'alias.update', aliasId,
    source: address.split('@')[0], destination: address.split('@')[0],
    previousSource: address, previousDestination: `${local}@${domain}`,
  } })
  expect((await cycle.json()).status).toBe('rejected')
  const invalidAddress = await page.request.post('/api/aliases', { headers: { origin }, data: {
    server, domain, operation: randomUUID(), action: 'alias.create', source: 'Bad Address', destination: local,
  } })
  expect(invalidAddress.status()).toBe(400)
  const temp = mkdtempSync(join(tmpdir(), 'postgrid-mail-'))
  const buffer = join(temp, 'message.eml')
  try {
    const subject = 'Postgrid-' + randomUUID()
    writeFileSync(buffer, `From: ${sender}\r\nTo: ${address}\r\nSubject: ${subject}\r\n\r\nPostgrid test.\r\n`, { mode: 0o600 })
    expect(curl(['--ssl-reqd', `smtp://localhost:${smtp}`, '--mail-from', sender, '--mail-rcpt', address, '--upload-file', buffer],
      sender, senderPassword).status).toBe(0)
    await expect.poll(() => curl([`imaps://localhost:${imap}/INBOX`, '--request', `SEARCH HEADER Subject "${subject}"`],
      mailbox, password).stdout).toMatch(/\* SEARCH\s+\d/)

    await expect.poll(async () => {
      const response = await page.request.get(`/api/storage?${new URLSearchParams({ server, domain })}`)
      if (!response.ok()) return 0
      const snapshot: { items: { email: string; available: boolean; logicalBytes: number }[] } = await response.json()
      return snapshot.items.find(item => item.email === mailbox && item.available)?.logicalBytes ?? 0
    }, { timeout: 35_000 }).toBeGreaterThan(0)

    const webmail = await page.context().newPage()
    await webmail.goto(`http://localhost:${process.env.LAB_ROUNDCUBE_PORT ?? '8080'}/`)
    await webmail.locator('input[name="_user"]').fill(mailbox)
    await webmail.locator('input[name="_pass"]').fill(password)
    await webmail.locator('#rcmloginsubmit').click()
    await expect(webmail.getByText(subject, { exact: true })).toBeVisible()
    await webmail.close()

    const detail = await page.request.get(`/api/mailboxes?${new URLSearchParams({ server, domain, search: mailbox })}`)
    const mailboxId = (await detail.json()).items[0].id
    const reset = '0123456789abcdef' + randomUUID().replaceAll('-', '')
    const passwordUpdate = await page.request.post('/api/mailboxes', { headers: { origin }, data: {
      server, domain, mailboxId, operation: randomUUID(), action: 'mailbox.password', password: reset,
    } })
    expect((await passwordUpdate.json()).status).toBe('applied')
    expect(list(mailbox, reset)).toBe(true)
    expect(list(mailbox, password)).toBe(false)

    const established = await openImapSession(mailbox, reset)
    const suspend = await page.request.post('/api/mailboxes', { headers: { origin }, data: {
      server, domain, mailboxId, operation: randomUUID(), action: 'mailbox.suspend',
    } })
    expect((await suspend.json()).status).toBe('applied')
    expect(await established.command('b', 'NOOP', /^b OK|^b BAD|^b NO/m)).toMatch(/^b OK/m)
    established.socket.end()
    expect(list(mailbox, reset)).toBe(false)
    expect(list(mailbox, password)).toBe(false)

    for (const [action, expected] of [['mailbox.reactivate', true]] as const) {
      const response = await page.request.post('/api/mailboxes', { headers: { origin }, data: {
        server, domain, mailboxId, operation: randomUUID(), action,
      } })
      expect((await response.json()).status).toBe('applied')
      expect(list(mailbox, reset)).toBe(expected)
      expect(list(mailbox, password)).toBe(false)
    }
    const remove = await page.request.post('/api/aliases', { headers: { origin }, data: {
      server, domain, operation: randomUUID(), action: 'alias.remove', aliasId,
      previousSource: address, previousDestination: `${local}@${domain}`,
    } })
    expect((await remove.json()).status).toBe('applied')
  } finally {
    try { unlinkSync(buffer) } finally { rmdirSync(temp) }
  }
})

test('SMTP e IMAP continuam funcionando com painel e agente Postgrid parados', async () => {
  test.setTimeout(60_000)
  const senderPassword = process.env.LAB_MAIL_CONTACT_PASSWORD
  if (!senderPassword) throw new Error('Inicie o laboratório de e-mail completo.')
  const compose = ['compose', '--env-file', '.local/lab/compose.env', '-f', 'compose.yaml', '-f', 'compose.demo.yaml', '-f', 'compose.lab.yaml']
  const stopped = spawnSync('docker', [...compose, 'stop', 'web', 'agent'], { encoding: 'utf8' })
  expect(stopped.status, stopped.stderr).toBe(0)
  try {
    const subject = `Postgrid-off-${randomUUID()}`
    const temp = mkdtempSync(join(tmpdir(), 'postgrid-mail-off-'))
    const buffer = join(temp, 'message.eml')
    try {
      writeFileSync(buffer, `From: ${sender}\r\nTo: ${sender}\r\nSubject: ${subject}\r\n\r\nDelivery with Postgrid stopped.\r\n`, { mode: 0o600 })
      expect(curl(['--ssl-reqd', `smtp://localhost:${smtp}`, '--mail-from', sender, '--mail-rcpt', sender, '--upload-file', buffer],
        sender, senderPassword).status).toBe(0)
      await expect.poll(() => curl([`imaps://localhost:${imap}/INBOX`, '--request', `SEARCH HEADER Subject "${subject}"`],
        sender, senderPassword).stdout).toMatch(/\* SEARCH\s+\d/)
    } finally {
      try { unlinkSync(buffer) } finally { rmdirSync(temp) }
    }
  } finally {
    const started = spawnSync('docker', [...compose, 'start', 'agent', 'web'], { encoding: 'utf8' })
    expect(started.status, started.stderr).toBe(0)
  }
})

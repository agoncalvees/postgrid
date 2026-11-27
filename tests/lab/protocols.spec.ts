import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, unlinkSync, rmdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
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
  const other = await page.request.get(`/api/mailboxes?${new URLSearchParams({ server: second, domain: 'oficinas.aroeira.test', mailboxId: '1' })}`)
  expect((await first.json()).email).toBe(sender)
  expect((await other.json()).email).toBe('contato@oficinas.aroeira.test')
  const alias = await page.request.post('/api/aliases', { headers: { origin }, data: {
    server, domain, operation: randomUUID(), action: 'alias.create', source: address.split('@')[0], destination: local,
  } })
  expect((await alias.json()).status).toBe('applied')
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
    for (const [action, fields, expected] of [
      ['mailbox.password', { password: reset }, true], ['mailbox.suspend', {}, false], ['mailbox.reactivate', {}, true],
    ] as const) {
      const response = await page.request.post('/api/mailboxes', { headers: { origin }, data: {
        server, domain, mailboxId, operation: randomUUID(), action, ...fields,
      } })
      expect((await response.json()).status).toBe('applied')
      expect(list(mailbox, reset)).toBe(expected)
      expect(list(mailbox, password)).toBe(false)
    }
  } finally {
    try { unlinkSync(buffer) } finally { rmdirSync(temp) }
  }
})

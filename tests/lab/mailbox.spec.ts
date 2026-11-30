import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'

const server = '2454210a-930d-46ed-b99b-b3d1b6fff2d2'
const domain = 'aroeira.test'
const origin = process.env.BETTER_AUTH_URL ?? 'http://localhost:3000'

async function signIn(page: Page, role: 'ADMIN' | 'MANAGER' | 'OPERATOR') {
  const email = process.env[`POSTGRID_${role}_EMAIL`]
  const password = process.env[`POSTGRID_${role}_PASSWORD`]
  if (!email || !password) throw new Error('A identidade fictícia não foi provisionada.')
  await page.goto('/entrar')
  await page.getByLabel('E-mail da conta').fill(email)
  await page.getByLabel('Senha', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page.getByRole('heading', { name: 'Visão geral' })).toBeVisible()
}

test('cria e altera caixa pelo painel e confirma estado real no agente', async ({ page }) => {
  await signIn(page, 'ADMIN')
  await page.goto(`/caixas-postais?${new URLSearchParams({ server, domain })}`)
  const local = `pn-${randomUUID().slice(0, 8)}`
  const address = `${local}@${domain}`
  await page.getByRole('button', { name: 'Criar caixa postal' }).click()
  let dialog = page.getByRole('dialog')
  await dialog.getByLabel('Parte local do endereço').fill(local)
  await dialog.getByRole('button', { name: 'Gerar senha forte' }).click()
  await dialog.getByRole('button', { name: 'Confirmar' }).click()
  await expect(page.getByText('Operação concluída.')).toBeVisible()
  await expect(page.getByText(`Caixa postal criada: ${address}.`)).toBeVisible()
  await page.getByLabel('Buscar por endereço').fill(address)
  await page.getByRole('button', { name: 'Buscar', exact: true }).click()
  await page.getByRole('button', { name: address }).click()
  dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Ativa')
  await dialog.getByRole('button', { name: 'Redefinir senha' }).click()
  await dialog.getByRole('button', { name: 'Gerar senha forte' }).click()
  await dialog.getByRole('button', { name: 'Confirmar' }).click()
  await expect(dialog).toHaveCount(0)

  await page.getByRole('button', { name: address }).click()
  await dialog.getByRole('button', { name: 'Suspender caixa' }).click()
  await dialog.getByRole('button', { name: 'Confirmar' }).click()
  await expect(dialog).toHaveCount(0)
  await page.getByRole('combobox', { name: 'Situação' }).selectOption('suspended')
  await expect(page.getByRole('row').filter({ hasText: address })).toContainText('Suspensa')

  await page.getByRole('button', { name: address }).click()
  await dialog.getByRole('button', { name: 'Reativar caixa' }).click()
  await dialog.getByRole('button', { name: 'Confirmar' }).click()
  await expect(dialog).toHaveCount(0)
  await page.getByRole('combobox', { name: 'Situação' }).selectOption('active')
  await expect(page.getByRole('row').filter({ hasText: address })).toContainText('Ativa')
})

test('409 de escrita oferece consulta de recibo e explica quando ainda não existe', async ({ page }) => {
  await signIn(page, 'ADMIN')
  await page.route('**/api/mailboxes', async route => {
    if (route.request().method() === 'POST') {
      await route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ message: 'conflito' }) })
    } else await route.continue()
  })
  await page.route(/\/api\/mail-operations\?/, route => route.fulfill({
    status: 404, contentType: 'application/json', body: JSON.stringify({ message: 'ausente' }),
  }))

  await page.goto(`/caixas-postais?${new URLSearchParams({ server, domain: 'aroeira.test' })}`)
  await page.getByRole('button', { name: 'Criar caixa postal' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Parte local do endereço').fill(`conflict-${randomUUID().slice(0, 8)}`)
  await dialog.getByLabel('Nova senha').fill('senha-de-teste-valida-123')
  await dialog.getByRole('button', { name: 'Criar caixa postal' }).click()

  await expect(page.getByRole('alert')).toContainText('Consulte o recibo em vez de repetir a alteração.')
  await page.getByRole('button', { name: 'Consultar recibo' }).click()
  await expect(page.getByRole('alert')).toContainText('O recibo ainda não está registrado.')
})

test('distingue domínio, operador, origem e forma de requisições manipuladas', async ({ browser }) => {
  const manager = await browser.newPage({ baseURL: origin })
  await signIn(manager, 'MANAGER')
  const request = { server, domain: 'jatoba.test', action: 'mailbox.suspend', mailboxId: '1', operation: randomUUID() }
  const allowedOrigin = { headers: { origin } }
  expect((await manager.request.post('/api/mailboxes', { ...allowedOrigin, data: request })).status()).toBe(404)
  expect((await manager.request.get(`/api/aliases?${new URLSearchParams({ server, domain: 'jatoba.test' })}`)).status()).toBe(404)
  expect((await manager.request.get(`/api/storage?${new URLSearchParams({ server, domain: 'jatoba.test' })}`)).status()).toBe(404)
  expect((await manager.request.post('/api/mailboxes', { ...allowedOrigin, data: { ...request, domainId: 1 } })).status()).toBe(400)
  expect((await manager.request.post('/api/mailboxes', { headers: { origin: 'https://origem.test' }, data: request })).status()).toBe(403)
  await manager.close()

  const operator = await browser.newPage({ baseURL: origin })
  await signIn(operator, 'OPERATOR')
  await operator.goto('/caixas-postais')
  await expect(operator.getByRole('button', { name: 'Criar caixa postal' })).toHaveCount(0)
  expect((await operator.request.post('/api/mailboxes', {
    ...allowedOrigin, data: { ...request, domain, operation: randomUUID() },
  })).status()).toBe(403)
  expect((await operator.request.post('/api/aliases', {
    ...allowedOrigin, data: { server, domain, operation: randomUUID(), action: 'alias.create', source: 'test', destination: 'contato' },
  })).status()).toBe(403)
  expect((await operator.request.post('/api/admin', {
    ...allowedOrigin, data: { action: 'company.create', name: 'bloqueada', slug: `bloqueada-${randomUUID()}` },
  })).status()).toBe(403)
  await operator.close()
})

test('resolve duplicidade concorrente e consulta recibo sem repetir a escrita', async ({ page }) => {
  await signIn(page, 'ADMIN')
  const local = `race-${randomUUID().slice(0, 8)}`
  const requests = [randomUUID(), randomUUID()].map(operation => ({
    operation, server, domain, local, action: 'mailbox.create', password: randomUUID(),
  }))
  const outcomes = await Promise.all(requests.map(data => page.request.post('/api/mailboxes', { headers: { origin }, data })))
  const receipts = await Promise.all(outcomes.map(response => response.json()))
  expect(receipts.map(receipt => receipt.status).sort()).toEqual(['applied', 'rejected'])
  const applied = receipts.find(receipt => receipt.status === 'applied')
  const lookup = await page.request.get(`/api/mail-operations?operation=${applied.operation}`)
  expect(await lookup.json()).toEqual(applied)
  const replay = await page.request.post('/api/mailboxes', {
    headers: { origin }, data: requests.find(input => input.operation === applied.operation),
  })
  expect(replay.status()).toBe(409)
})

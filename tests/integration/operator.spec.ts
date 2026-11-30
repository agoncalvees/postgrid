// Operator role against the demo database (`native-lab.mjs reset demo`), through the
// SSH tunnel mode: reads the whole inventory, sees servers, never manages, audits or writes.
import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'

const env = process.env
const origin = env.BETTER_AUTH_URL ?? 'http://127.0.0.1:3210'
const serverA = '2454210a-930d-46ed-b99b-b3d1b6fff2d2'
const serverB = '4b62e5a2-0fff-4668-89f2-cae4f11e3f84'

test('operador consulta o inventário de todas as empresas sem administrar nem escrever', async ({ page }) => {
  await page.goto('/entrar', { waitUntil: 'networkidle' })
  await page.getByLabel('E-mail da conta').fill(env.POSTGRID_OPERATOR_EMAIL!)
  await page.getByLabel('Senha', { exact: true }).fill(env.POSTGRID_OPERATOR_PASSWORD!)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page.getByRole('heading', { name: 'Visão geral' })).toBeVisible()

  // Inventory of both companies and both servers, including identifiers above 2^53.
  await page.goto(`/caixas-postais?${new URLSearchParams({ server: serverA, domain: 'jatoba.test' })}`)
  await expect(page.getByRole('table')).toContainText('suporte@jatoba.test')
  const wide = await page.request.get(`/api/mailboxes?${new URLSearchParams({ server: serverB, domain: 'oficinas.aroeira.test' })}`)
  expect((await wide.json()).items.map((item: { id: string }) => item.id)).toEqual(['9007199254740993', '9007199254740995'])
  expect((await page.goto('/servidores'))?.status()).toBe(200)

  // No management, no audit, no writes.
  await expect(page.getByLabel('Origem HTTPS do agente')).toHaveCount(0)
  expect((await page.goto('/auditoria'))?.status()).toBe(404)
  await page.goto('/caixas-postais')
  await expect(page.getByRole('button', { name: 'Criar caixa postal' })).toHaveCount(0)
  const admin = await page.request.post('/api/admin', { headers: { origin }, data: { action: 'server.discover', serverId: serverB } })
  expect(admin.status()).toBe(403)
  const write = await page.request.post('/api/mailboxes', { headers: { origin }, data: {
    server: serverB, domain: 'oficinas.aroeira.test', operation: randomUUID(), action: 'mailbox.suspend', mailboxId: '9007199254740993',
  } })
  expect(write.status()).toBe(403)
})

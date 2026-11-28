import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'

const origin = process.env.BETTER_AUTH_URL ?? 'http://localhost:3000'
const serverId = '2454210a-930d-46ed-b99b-b3d1b6fff2d2'

test('master cria empresa, descobre domínios e provisiona gestor com convite', async ({ page, browser }) => {
  const admin = process.env.POSTGRID_ADMIN_EMAIL
  const secret = process.env.POSTGRID_ADMIN_PASSWORD
  if (!admin || !secret) throw new Error('A conta fictícia não foi provisionada.')
  await page.goto('/entrar')
  await page.getByLabel('E-mail da conta').fill(admin)
  await page.getByLabel('Senha', { exact: true }).fill(secret)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page.getByRole('heading', { name: 'Visão geral' })).toBeVisible()
  const headers = { origin }
  const slug = 'fixture-' + randomUUID().slice(0, 8)
  const name = `Operação ${slug}`
  await page.goto('/empresas')
  await page.getByRole('button', { name: 'Nova empresa' }).click()
  const dialog = page.getByRole('dialog', { name: 'Nova empresa' })
  await dialog.getByRole('textbox', { name: 'Nome da empresa' }).fill(name)
  await expect(dialog.getByText(`operacao-${slug}`, { exact: true })).toBeVisible()
  await dialog.getByRole('button', { name: 'Personalizar identificador' }).click()
  const identifier = dialog.getByRole('textbox', { name: /^Identificador/ })
  await expect(identifier).toHaveValue(`operacao-${slug}`)
  await identifier.fill(slug)
  await dialog.getByRole('button', { name: 'Cadastrar empresa' }).click()
  await expect(dialog).toBeHidden()
  await page.getByRole('textbox', { name: 'Buscar nesta lista', exact: true }).fill(slug)
  const companies = page.getByRole('grid', { name: 'Empresas', exact: true })
  const row = companies.getByRole('row').filter({ has: page.getByRole('rowheader').getByText(name, { exact: true }) })
  await expect(row.getByRole('gridcell', { name: slug, exact: true })).toBeVisible()
  const discover = await page.request.post('/api/admin', { headers, data: { action: 'server.discover', serverId } })
  expect((await discover.json()).data.items).toContainEqual({ id: 1, name: 'aroeira.test' })

  const email = `${slug}@postgrid.test`
  const invite = await page.request.post('/api/admin', { headers, data: {
    action: 'manager.invite', name: slug, email, companyId: 'demo-company-aroeira',
  } })
  expect(invite.status()).toBe(200)
  const url = (await invite.json()).data.url
  const guest = await browser.newPage({ baseURL: origin })
  try {
    const password = randomUUID()
    await guest.goto(url)
    await guest.getByLabel('Senha', { exact: true }).fill(password)
    await guest.getByLabel('Confirme a senha').fill(`${password}-incorreta`)
    await guest.getByRole('button', { name: 'Ativar acesso' }).click()
    await expect(guest.getByRole('main').getByRole('alert')).toHaveText('As senhas devem ser iguais.')
    await guest.getByLabel('Confirme a senha').fill(password)
    await guest.getByRole('button', { name: 'Ativar acesso' }).click()
    await expect(guest.getByRole('status')).toContainText('Acesso ativado.')
    await guest.getByRole('link', { name: 'Ir para o login' }).click()
    await guest.getByLabel('E-mail da conta').fill(email)
    await guest.getByLabel('Senha', { exact: true }).fill(password)
    await guest.getByRole('button', { name: 'Entrar' }).click()
    await expect(guest.getByRole('heading', { name: 'Visão geral' })).toBeVisible()
    await guest.goto('/empresas')
    const visibleCompanies = guest.getByRole('grid', { name: 'Empresas', exact: true })
    await expect(visibleCompanies.getByRole('rowheader').getByText('Aroeira Labs', { exact: true })).toBeVisible()
    await expect(visibleCompanies.getByRole('rowheader').getByText('Jatobá Studio', { exact: true })).toHaveCount(0)
  } finally { await guest.close() }
})

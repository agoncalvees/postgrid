import { expect, test, type Page } from '@playwright/test'

const server = '2454210a-930d-46ed-b99b-b3d1b6fff2d2'

async function login(page: Page, kind: 'ADMIN' | 'MANAGER') {
  const email = process.env[`POSTGRID_${kind}_EMAIL`]
  const password = process.env[`POSTGRID_${kind}_PASSWORD`]
  if (!email || !password) throw new Error('Carregue as credenciais fictícias do ambiente')
  await page.goto('/entrar')
  await page.getByLabel('E-mail da conta').fill(email)
  await page.getByLabel('Senha', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page.getByRole('heading', { name: 'Visão geral' })).toBeVisible()
}

test('master consulta empresas, domínios, caixas e auditoria', async ({ page }) => {
  await login(page, 'ADMIN')
  await expect(page.getByRole('complementary', { name: 'Navegação do painel' }).getByText('Instalação', { exact: true })).toBeVisible()
  await page.getByRole('navigation').getByRole('link', { name: 'Empresas' }).click()
  await expect(page.getByRole('grid', { name: 'Empresas', exact: true })
    .getByRole('rowheader').getByText('Jatobá Studio', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Domínios' }).click()
  await page.getByRole('link', { name: 'jatoba.test', exact: true }).click()
  await expect(page.getByRole('table')).toContainText('suporte@jatoba.test')
  await expect(page.getByRole('table')).toContainText('Suspensa')

  await page.getByLabel('Domínio', { exact: true }).selectOption(`${server}/aroeira.test`)
  await expect(page.getByRole('table')).toContainText('contato@aroeira.test')
  await page.getByRole('button', { name: 'Próxima' }).click()
  await expect(page.getByRole('table')).toContainText('equipe26@aroeira.test')
  await page.getByRole('button', { name: 'Anterior' }).click()
  await expect(page.getByRole('table')).toContainText('contato@aroeira.test')

  await page.getByLabel('Buscar por endereço').fill('financeiro')
  await page.getByRole('button', { name: 'Buscar', exact: true }).click()
  await expect(page.getByRole('table')).toContainText('financeiro@aroeira.test')
  await expect(page.getByRole('table')).not.toContainText('contato@aroeira.test')
  await page.getByRole('link', { name: 'Auditoria' }).click()
  const audit = page.getByRole('table', { name: 'Eventos de auditoria' })
  const recent = audit.getByRole('row').filter({ hasText: 'Consulta de caixas postais' }).first()
  await expect(recent).toContainText('aroeira.test')
  await expect(audit).not.toContainText('mailboxes.read')
  const details = recent.getByRole('button', { name: 'Ver detalhes do evento' })
  await details.focus()
  await page.keyboard.press('Enter')
  const close = recent.getByRole('button', { name: 'Fechar detalhes do evento' })
  await expect(close).toHaveAttribute('aria-expanded', 'true')
  await expect(close).toBeFocused()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const panelId = await close.getAttribute('aria-controls')
  const expanded = page.locator('[id="' + panelId + '"]')
  await expect(expanded).toBeVisible()
  await expect(expanded.getByText('mailboxes.read', { exact: true })).toBeHidden()
  await expanded.getByText('Detalhes técnicos', { exact: true }).click()
  await expect(expanded.getByText('mailboxes.read', { exact: true })).toBeVisible()
  await expect(expanded.getByText('Data e hora (UTC)', { exact: true })).toBeVisible()
  await close.focus()
  await page.keyboard.press('Space')
  await expect(expanded).toBeHidden()
  await expect(details).toBeFocused()
})

test('gestor vê somente a própria empresa e não consegue atravessar o escopo', async ({ page }) => {
  await login(page, 'MANAGER')
  const content = page.getByRole('main')
  await expect(content.getByRole('link', { name: 'Caixas postais', exact: true })).toBeVisible()
  await expect(content.getByRole('link', { name: 'Aliases', exact: true })).toBeVisible()
  await page.getByRole('navigation').getByRole('link', { name: 'Domínios', exact: true }).click()
  await expect(page.getByRole('columnheader', { name: 'Servidor', exact: true })).toHaveCount(0)
  await page.getByRole('navigation').getByRole('link', { name: 'Empresas' }).click()
  const companies = page.getByRole('grid', { name: 'Empresas', exact: true })
  await expect(companies.getByRole('rowheader').getByText('Aroeira Labs', { exact: true })).toBeVisible()
  await expect(companies.getByRole('rowheader').getByText('Jatobá Studio', { exact: true })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Auditoria' })).toHaveCount(0)

  const unauthorized = await page.request.get(`/api/mailboxes?server=${server}&domain=jatoba.test`)
  expect(unauthorized.status()).toBe(404)
  expect(await unauthorized.text()).not.toContain('suporte@')
  const allowed = await page.request.get(`/api/mailboxes?server=${server}&domain=contas.aroeira.test`)
  expect(allowed.ok()).toBeTruthy()
  const body = await allowed.json()
  expect(body.items).toHaveLength(1)
  expect(Object.keys(body.items[0]).sort()).toEqual(['active', 'email', 'id'])
  expect(body.items[0].email).toBe('cobranca@contas.aroeira.test')
  const forged = await page.request.get(`/api/mailboxes?server=${server}&domain=contas.aroeira.test&domainId=3`)
  expect(forged.status()).toBe(400)
  expect((await page.request.get('/auditoria')).status()).toBe(404)
})

test('bloqueia consultas sem sessão e POST de outra origem', async ({ request }) => {
  expect((await request.get(`/api/mailboxes?server=${server}&domain=aroeira.test`)).status()).toBe(401)
  const response = await request.post('/api/auth/sign-in/email', {
    headers: { origin: 'https://origem.test' }, data: { email: 'other@fixture.test', password: 'invalid-value' },
  })
  expect(response.status()).toBe(403)
})

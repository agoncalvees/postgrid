import { expect, test, type Page } from '@playwright/test'

async function signInAsAdmin(page: Page) {
  const email = process.env.POSTGRID_ADMIN_EMAIL
  const password = process.env.POSTGRID_ADMIN_PASSWORD
  if (!email || !password) throw new Error('A conta fictícia de master não foi provisionada.')
  await page.goto('/entrar')
  await page.getByLabel('E-mail da conta').fill(email)
  await page.getByLabel('Senha', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page.getByRole('heading', { name: 'Visão geral' })).toBeVisible()
}

test('avisa que caixas e aliases estão somente leitura quando escrita está desabilitada', async ({ page }) => {
  test.skip(process.env.POSTGRID_MAIL_WRITES !== '0', 'Execute a aplicação explicitamente com POSTGRID_MAIL_WRITES=0.')
  await signInAsAdmin(page)

  await page.goto('/caixas-postais')
  await expect(page.getByRole('note')).toContainText('Somente leitura')
  await expect(page.getByRole('note')).toContainText('A escrita de e-mail está desabilitada')
  await expect(page.getByRole('button', { name: 'Criar caixa postal' })).toHaveCount(0)

  await page.goto('/aliases')
  await expect(page.getByRole('note')).toContainText('Somente leitura')
  await expect(page.getByRole('button', { name: 'Criar alias' })).toHaveCount(0)
})

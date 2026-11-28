import { expect, test, type Page } from '@playwright/test'

async function login(page: Page, role: 'ADMIN' | 'MANAGER') {
  const email = process.env[`POSTGRID_${role}_EMAIL`]
  const password = process.env[`POSTGRID_${role}_PASSWORD`]
  if (!email || !password) throw new Error('Carregue o ambiente fictício do laboratório')
  await page.goto('/entrar')
  await page.getByLabel('E-mail da conta').fill(email)
  await page.getByLabel('Senha', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Visão geral', exact: true })).toBeVisible()
}

test('Índice recolhe a barra mantendo nomes e destinos acessíveis', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await login(page, 'ADMIN')
  const sidebar = page.getByRole('complementary', { name: 'Navegação do painel' })
  const collapse = sidebar.getByRole('button', { name: 'Recolher barra lateral' })
  await collapse.click({ timeout: 2500 })
  const expand = sidebar.getByRole('button', { name: 'Expandir barra lateral' })
  await expect(expand).toHaveAttribute('aria-expanded', 'false')
  await expect(expand).toBeFocused()
  await sidebar.getByRole('link', { name: 'Empresas', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Empresas', exact: true, level: 1 })).toBeVisible()
  await expand.click()
  await expect(collapse).toHaveAttribute('aria-expanded', 'true')
})

test('gestor abre somente detalhes de empresas vinculadas', async ({ page, browser }) => {
  await login(page, 'ADMIN')
  await page.getByRole('navigation').getByRole('link', { name: 'Empresas', exact: true }).click()
  const link = page.getByRole('grid', { name: 'Empresas', exact: true }).getByRole('link', { name: 'Jatobá Studio' })
  const url = await link.getAttribute('href', { timeout: 5000 })
  if (!url) throw new Error('O diretório deve fornecer um endereço para o detalhe')
  await link.click()
  await expect(page.getByRole('heading', { level: 1, name: 'Jatobá Studio', exact: true })).toBeVisible()
  const manager = await browser.newPage({ baseURL: new URL(page.url()).origin })
  try {
    await login(manager, 'MANAGER')
    await expect(manager.getByRole('navigation').getByRole('link', { name: 'Servidores', exact: true })).toHaveCount(0)
    await expect(manager.getByRole('navigation').getByRole('link', { name: 'Auditoria', exact: true })).toHaveCount(0)
    const denied = await manager.goto(url)
    expect(denied?.status()).toBe(404)
    await manager.getByRole('navigation').getByRole('link', { name: 'Empresas', exact: true }).click()
    await manager.getByRole('grid', { name: 'Empresas', exact: true }).getByRole('link', { name: 'Aroeira Labs' }).click()
    await expect(manager.getByRole('heading', { level: 1, name: 'Aroeira Labs', exact: true })).toBeVisible()
    await expect(manager.getByRole('columnheader', { name: 'Servidor', exact: true })).toHaveCount(0)
    await expect(manager.getByRole('heading', { name: 'Gestores vinculados' })).toHaveCount(0)
  } finally {
    await manager.close()
  }
})

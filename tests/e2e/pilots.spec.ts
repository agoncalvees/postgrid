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
  await page.setViewportSize({ width: 390, height: 844 })
  await login(page, 'ADMIN')
  const skip = page.getByRole('link', { name: 'Pular para o conteúdo', exact: true })
  await page.keyboard.press('Tab')
  await expect(skip).toBeFocused()
  const skipVisible = await skip.evaluate(element => {
    const style = getComputedStyle(element)
    const rect = element.getBoundingClientRect()
    return style.visibility === 'visible' && Number(style.opacity) > 0 && style.clip === 'auto'
      && style.clipPath === 'none' && rect.width >= 100 && rect.height >= 32
      && rect.left >= 0 && rect.top >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight
  })
  expect.soft(skipVisible).toBe(true)
  await expect(page.getByText('Este painel mostra a resposta do agente na última verificação; não confirma a entrega de e-mail.', { exact: true })).toBeVisible()
  const localTimes = page.locator('time.pg-local-date-time')
  if (await localTimes.count()) await expect(localTimes.first()).toHaveAttribute('title', /Horário UTC:/)
  expect(await page.locator('section[aria-labelledby="overview-activity"] ol > li').count()).toBeLessThanOrEqual(4)
  await page.setViewportSize({ width: 1440, height: 900 })
  const sidebar = page.getByRole('complementary', { name: 'Navegação do painel' })
  const sidebarMotion = await page.locator('.pg-index').evaluate(element => {
    const grid = getComputedStyle(element)
    return { color: getComputedStyle(element.querySelector('.pg-index-sidebar')!).backgroundColor,
      properties: grid.transitionProperty.split(',').map(value => value.trim()),
      duration: Math.max(...grid.transitionDuration.split(',').map(value => parseFloat(value) * (value.includes('ms') ? 1 : 1000))) }
  })
  expect.soft(sidebarMotion.color).toBe('rgb(219, 234, 254)')
  expect.soft(sidebarMotion.properties).toContain('grid-template-columns')
  expect.soft(sidebarMotion.duration).toBeGreaterThanOrEqual(180)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  expect(await page.locator('.pg-index').evaluate(element => getComputedStyle(element).transitionDuration)).toBe('0s')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const collapse = sidebar.getByRole('button', { name: 'Recolher barra lateral' })
  await collapse.click({ timeout: 2500 })
  const expand = sidebar.getByRole('button', { name: 'Expandir barra lateral' })
  await expect(expand).toHaveAttribute('aria-expanded', 'false')
  await expect(expand).toBeFocused()
  await sidebar.getByRole('link', { name: 'Empresas', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Empresas', exact: true, level: 1 })).toBeVisible()
  await expand.click()
  await expect(collapse).toHaveAttribute('aria-expanded', 'true')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: 'Abrir menu de navegação', exact: true }).click()
  const mobileSidebar = page.getByRole('complementary', { name: 'Navegação do painel' })
  await expect(mobileSidebar).toBeVisible()
  expect(await mobileSidebar.evaluate(element => getComputedStyle(element).backgroundColor)).toBe('rgb(219, 234, 254)')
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
    await expect(manager.getByText('Domínios da sua conta', { exact: true })).toBeVisible()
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

test('login e ativação mantêm os textos legíveis e os alvos confortáveis no celular', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/entrar')
  const loginDescription = page.getByText('Use a conta fornecida pelo administrador da instalação.', { exact: true })
  await expect(loginDescription).toBeVisible()
  expect.soft(await loginDescription.evaluate(element => getComputedStyle(element).textWrap)).toBe('pretty')

  await page.goto('/ativar-gestor')
  const activationDescription = page.getByText('Defina a senha da sua conta para aceitar o convite.', { exact: true })
  await expect(activationDescription).toBeVisible()
  expect.soft(await activationDescription.evaluate(element => getComputedStyle(element).textWrap)).toBe('pretty')

  await page.setViewportSize({ width: 390, height: 844 })
  const controls = [
    page.getByLabel('Senha', { exact: true }),
    page.getByLabel('Confirme a senha', { exact: true }),
    page.getByRole('button', { name: 'Ativar acesso', exact: true }),
  ]
  for (const control of controls) {
    const bounds = await control.boundingBox()
    expect.soft(bounds?.height ?? 0).toBeGreaterThanOrEqual(44)
  }
})

test('protótipo de design não é publicado como rota do app', async ({ page }) => {
  const response = await page.goto('/prototypes/postgrid-v3')
  expect(response?.status()).toBe(404)
})

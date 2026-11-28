import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'

const sources = {
  populated: 'http://127.0.0.1:3425',
  empty: 'http://127.0.0.1:3426',
  failure: 'http://127.0.0.1:3427',
}
const path = 'docs/postgrid-v3/evidencias/pilotos'
const axePath = process.env.POSTGRID_V3_AXE
if (!axePath) throw new Error('Informe o caminho local de axe.min.js em POSTGRID_V3_AXE')
const evidence = []
const sessions = new Map()
const browser = await chromium.launch()
await mkdir(path, { recursive: true })

async function login(page, role) {
  const email = process.env['POSTGRID_' + role + '_EMAIL']
  const password = process.env['POSTGRID_' + role + '_PASSWORD']
  if (!email || !password) throw new Error('Carregue o ambiente fictício do laboratório')
  await page.getByLabel('E-mail da conta').fill(email)
  await page.getByLabel('Senha', { exact: true }).fill(password)
  const [response] = await Promise.all([
    page.waitForResponse(result => new URL(result.url()).pathname === '/api/auth/sign-in/email'),
    page.getByRole('button', { name: 'Entrar', exact: true }).click(),
  ])
  if (!response.ok()) {
    await page.getByLabel('Senha', { exact: true }).clear()
    throw new Error('Falha na autenticação do cenário ' + role + ' em ' + new URL(response.url()).origin + ': HTTP ' + response.status())
  }
  await page.waitForURL(url => url.pathname === '/', { timeout: 15000 })
}

async function capture(page, name, width) {
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  await expect.poll(() => page.locator('main [aria-busy="true"]:visible').count()).toBe(0)
  for (const img of await page.locator('main img').all()) {
    if (await img.isVisible()) await expect.poll(() => img.evaluate(el => el.naturalWidth)).toBeGreaterThan(0)
  }
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  await page.addStyleTag({ content: 'nextjs-portal { display:none }' })
  const png = name + '-' + width + '.png'
  await page.screenshot({ path: path + '/' + png, animations: 'disabled' })
  const runAxe = width !== 1280
  let violations = []
  if (runAxe) {
    if (!await page.evaluate(() => Boolean(window.axe))) await page.addScriptTag({ path: axePath })
    violations = await page.evaluate(async () => (await window.axe.run({
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] },
    })).violations.map(({ id, nodes }) => ({ id, nodes: nodes.map(node => node.target) })))
  }
  evidence.push({ png, width, runAxe, violations })
}

async function session(source, role, width, height, inspect) {
  const context = await browser.newContext({ baseURL: sources[source], viewport: { width, height },
    deviceScaleFactor: 1, locale: 'pt-BR', timezoneId: 'America/Fortaleza', reducedMotion: 'reduce' })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  try {
    const response = await page.goto('/entrar')
    assert.equal(response?.status(), 200)
    if (source === 'populated' && role === 'ADMIN') await capture(page, 'login', width)
    const key = source + '/' + role
    const cookies = sessions.get(key)
    if (cookies) {
      await context.addCookies(cookies)
      await page.goto('/')
    } else {
      await login(page, role)
      sessions.set(key, await context.cookies())
    }
    await page.getByRole('heading', { name: 'Visão geral', exact: true, level: 1 }).waitFor({ timeout: 15000 })
    await inspect(page)
    assert.deepEqual(errors, [], source + ' / ' + role + ' / ' + width)
  } finally { await context.close() }
}

try {
  for (const [width, height] of [[1440, 900], [1280, 800], [390, 844]]) {
    await session('populated', 'ADMIN', width, height, async page => {
      await capture(page, 'visao-global', width)
      if (width === 390) {
        await page.getByRole('button', { name: 'Abrir menu de navegação' }).click()
        await expect(page.getByRole('navigation', { name: 'Navegação principal' })).toBeVisible()
        await capture(page, 'navegacao-mobile', width)
      }
      await page.goto('/empresas')
      await expect(page.getByRole('heading', { level: 1, name: 'Empresas', exact: true })).toBeVisible()
      await capture(page, 'empresas', width)
      await page.getByRole('grid', { name: 'Empresas', exact: true }).getByRole('link', { name: 'Jatobá Studio' }).click()
      await expect(page.getByRole('heading', { level: 1, name: 'Jatobá Studio' })).toBeVisible()
      await capture(page, 'detalhe-empresa', width)
      await page.goto('/auditoria')
      const expand = page.getByRole('button', { name: /(?:Ver|Expandir) detalhes do evento/ }).first()
      await expand.focus()
      await page.keyboard.press('Enter')
      const expanded = page.getByRole('button', { name: 'Fechar detalhes do evento', exact: true }).first()
      await expect(expanded).toHaveAttribute('aria-expanded', 'true')
      await expect(expanded).toBeFocused()
      await expect(page.getByRole('dialog')).toHaveCount(0)
      const controls = await expanded.getAttribute('aria-controls')
      assert.ok(controls)
      await expect(page.locator('[id="' + controls + '"]')).toBeVisible()
      await capture(page, 'auditoria-inline', width)
    })
    await session('populated', 'MANAGER', width, height, async page => {
      await expect(page.getByText('Jatobá Studio', { exact: true })).toHaveCount(0)
      await expect(page.getByText('Servidores', { exact: true })).toHaveCount(0)
      await capture(page, 'visao-empresa', width)
    })
    await session('empty', 'ADMIN', width, height, async page => {
      await expect(page.getByText(/primeiro servidor/i).first()).toBeVisible()
      await capture(page, 'onboarding-inicial', width)
      await page.goto('/empresas')
      await expect(page.getByRole('heading', { level: 1, name: 'Empresas', exact: true })).toBeVisible()
      await capture(page, 'empresas-vazio', width)
    })
    await session('failure', 'ADMIN', width, height, async page => {
      await expect(page.getByText(/indisponível|falhou/i).first()).toBeVisible()
      await capture(page, 'visao-coleta-indisponivel', width)
    })
  }
} finally {
  await browser.close()
  await writeFile(path + '/verificacao.json', JSON.stringify(evidence, null, 2) + '\n')
}

assert.deepEqual(evidence.filter(item => item.violations.length), [], 'violações de acessibilidade')
console.log(evidence.length + ' capturas, ' + evidence.filter(item => item.runAxe).length + ' verificações axe.')

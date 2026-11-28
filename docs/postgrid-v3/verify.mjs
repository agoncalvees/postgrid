import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'

const path = process.env.POSTGRID_V3_EVIDENCE ?? 'docs/postgrid-v3/evidencias'
const origin = process.env.POSTGRID_V3_URL ?? 'http://127.0.0.1:3421'
const axe = process.env.POSTGRID_V3_AXE ?? '.local/v2-lab/qa/node_modules/axe-core/axe.min.js'
const findings = []
const captures = []
const browser = await chromium.launch()
await mkdir(path, { recursive: true })

try {
  for (const [width, height] of [[1440, 900], [1280, 800], [390, 844], [320, 720]]) {
    const page = await browser.newPage({ viewport: { width, height }, locale: 'pt-BR', reducedMotion: 'reduce' })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })

    async function open(query, heading) {
      const res = await page.goto(origin + '/prototypes/postgrid-v3?' + query)
      assert.equal(res?.status(), 200, query)
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
      await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toHaveCount(1)
      await page.addStyleTag({ content: 'nextjs-portal { display:none }' })
    }

    async function check(label, capture = false, accessibility = false) {
      await page.evaluate(() => document.fonts.ready.then(() => undefined))
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      if (capture) {
        const png = label + '-' + width + '.png'
        await page.screenshot({ path: path + '/' + png, animations: 'disabled' })
        captures.push(png)
      }
      let violations = []
      if (accessibility) {
        if (!await page.evaluate(() => Boolean(window.axe))) await page.addScriptTag({ path: axe })
        violations = await page.evaluate(async () => (await window.axe.run({
          runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] },
        })).violations.map(({ id, nodes }) => ({ id, nodes: nodes.map(node => node.target) })))
      }
      findings.push({ label, width, violations, accessibility })
    }

    for (const [v, variant, globalHeading, companyHeading] of [
      [1, 'indice', 'Visão geral da instalação', 'Orbe Engenharia'],
      [2, 'editorial', 'Empresas em operação', 'Administre o e-mail da sua empresa'],
      [3, 'estacoes', 'Operação da instalação', 'Administração de e-mail'],
    ]) {
      await open('v=' + v, globalHeading)
      await check(variant + '-global', width !== 320, width === 1440 || width === 390)
      if (v === 1 && width > 800) {
        await page.getByRole('button', { name: 'Recolher barra lateral' }).click()
        await expect(page.getByRole('button', { name: 'Expandir barra lateral' })).toBeVisible()
        await page.getByRole('button', { name: 'Expandir barra lateral' }).click()
      }
      if (width < 800) {
        await page.getByRole('button', { name: 'Abrir navegação' }).click()
        await expect(page.getByRole('navigation', { name: 'Navegação principal' })).toBeVisible()
        await page.getByRole('button', { name: 'Fechar navegação' }).click()
      }
      await page.getByRole('main').getByRole('link', { name: /Orbe Engenharia/ }).click()
      await expect(page.getByRole('heading', { level: 1, name: 'Orbe Engenharia' })).toBeVisible()
      const detailUrl = page.url()
      assert.ok(detailUrl.includes('pagina=empresa'), detailUrl)
      await page.reload()
      await expect(page.getByRole('heading', { level: 1, name: 'Orbe Engenharia' })).toBeVisible()
      await check(variant + '-empresa', width === 1440, width === 1440)
      await page.getByRole('navigation', { name: 'Detalhes da empresa' }).getByRole('link', { name: 'Gestores' }).click()
      await expect(page.getByText('renata@orbe.example')).toBeVisible()

      await page.getByRole('link', { name: 'Ver área da empresa' }).click()
      await expect(page.getByRole('heading', { level: 1, name: companyHeading })).toBeVisible()
      await expect(page.getByText('Linha Pesquisa', { exact: true })).toHaveCount(0)
      await expect(page.getByText('smtp-lab-01', { exact: true })).toHaveCount(0)
      await check(variant + '-cliente', width === 1440 || width === 390, width === 1440 || width === 390)

      await open('v=' + v + '&pagina=auditoria', 'Auditoria')
      const trigger = page.getByRole('button', { name: /^Detalhes do evento:/ }).first()
      await trigger.focus()
      await page.keyboard.press('Enter')
      await expect(trigger).toHaveAttribute('aria-expanded', 'true')
      await expect(trigger).toBeFocused()
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await page.getByText('Detalhes técnicos', { exact: true }).first().click()
      await expect(page.getByText('evento-lab-1', { exact: true })).toBeVisible()
      await check(variant + '-auditoria', width === 1440 || (v === 1 && width === 390), width === 1440 || width === 390)
      await trigger.focus()
      await page.keyboard.press('Space')
      await expect(trigger).toHaveAttribute('aria-expanded', 'false')

      await open('v=' + v + '&pagina=auditoria&contexto=empresa&empresa=linha&dados=stress', 'Atividade')
      await expect(page.getByRole('button', { name: /^Detalhes do evento:/ })).toHaveCount(40)
      await page.getByRole('button', { name: /^Detalhes do evento:/ }).first().click()
      await expect(page.getByText('Detalhes técnicos')).toHaveCount(0)
      await expect(page.getByText('gestao@orbe.example')).toHaveCount(0)
      await check(variant + '-auditoria-densa', v === 3 && width === 390, width === 390)

      await open('v=' + v + '&dados=empty', 'Conecte o primeiro servidor')
      await expect(page.locator('.v3-onboarding img')).toBeVisible()
      await expect.poll(() => page.locator('.v3-onboarding img').evaluate(img => img.naturalWidth)).toBeGreaterThan(0)
      await check(variant + '-onboarding', width === 1440, width === 1440)
      await page.getByRole('link', { name: 'Ver requisitos' }).click()
      await expect(page.getByText('Valide a conexão antes de vincular os domínios.')).toBeVisible()

      await open('v=' + v + '&dados=failure', globalHeading)
      await expect(page.getByText(/indisponível|falhou/i).first()).toBeVisible()
      await check(variant + '-falha', width === 1440, width === 390)
    }

    await open('contexto=empresa&dados=stress&pagina=caixas', 'Caixas postais')
    await expect(page.getByText('Somente leitura.', { exact: true })).toBeVisible()
    await expect(page.getByText(/departamento.internacional.de.engenharia/)).toBeVisible()
    await page.addStyleTag({ content: 'html { zoom: 2 }' })
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), 'overflow com zoom de 200%')
    await page.addStyleTag({ content: 'html { zoom: 1 }' })
    await check('caixas-dados-extremos', width === 390, width === 390)

    await open('pagina=arte', 'Swiss Technical')
    await expect(page.getByRole('figure')).toHaveCount(2)
    const concepts = page.getByRole('main').getByRole('img')
    await expect(concepts).toHaveCount(6)
    for (const concept of await concepts.all()) {
      await concept.scrollIntoViewIfNeeded()
      await expect.poll(() => concept.evaluate(img => img.naturalWidth)).toBeGreaterThan(0)
    }
    await check('pranchas', false, width === 390)
    await page.getByRole('navigation', { name: 'Propostas de navegação' }).getByRole('button', { name: 'Índice' }).focus()
    await page.keyboard.press('3')
    await expect(page.getByRole('button', { name: 'Estações' })).toHaveAttribute('aria-current', 'true')
    await page.reload()
    await expect(page.getByRole('button', { name: 'Estações' })).toHaveAttribute('aria-current', 'true')

    for (const direction of ['corte-modular', 'camadas-axonometricas']) {
      for (const [context, heading, concept] of [
        ['global', 'Conecte o primeiro servidor', 'infraestrutura'],
        ['empresa', 'Prepare o e-mail da sua empresa', 'organizacao'],
      ]) {
        await open('v=1&pagina=inicio&contexto=' + context + '&arte=' + direction, heading)
        const artwork = page.locator('.v3-onboarding img')
        await expect(artwork).toHaveAttribute('src', new RegExp(direction + '-' + concept + '\\.webp'))
        await expect.poll(() => artwork.evaluate(img => img.naturalWidth)).toBeGreaterThan(0)
        await check(direction + '-' + context, width === 1440 || width === 390, width === 390)
      }
    }

    assert.deepEqual(errors, [], width + ' px / erros do navegador')
    await page.close()
  }
} finally {
  await browser.close()
  await writeFile(path + '/verificacao.json', JSON.stringify({ captures, findings }, null, 2) + '\n')
}

const violations = findings.filter(finding => finding.violations.length)
assert.deepEqual(violations, [], 'violações de acessibilidade')
console.log(findings.length + ' estados verificados, ' + findings.filter(finding => finding.accessibility).length + ' verificações axe e ' + captures.length + ' capturas.')

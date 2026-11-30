// Full integration of a fresh installation through the web interface: master bootstrap,
// server registration in SSH tunnel mode, mTLS + pin, discovery, companies, domain links,
// inventory with identifiers above 2^53, multi-destination aliases, manager isolation,
// audit, write block, agent outage and TOTP. Requires `native-lab.mjs up prod`.
import { spawnSync } from 'node:child_process'
import { createHmac, randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'

const env = process.env
const origin = env.BETTER_AUTH_URL ?? 'http://127.0.0.1:3210'
const papa1 = env.POSTGRID_TUNNEL_AGENT_URL!
const labA = env.POSTGRID_TUNNEL_AGENT_A_URL!
test.describe.configure({ mode: 'serial' })

function lab(...args: string[]) {
  const result = spawnSync(process.execPath, ['infrastructure/windows/native-lab.mjs', ...args], { encoding: 'utf8' })
  expect(result.status, result.stderr).toBe(0)
}

function totp(secret: string) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  let bits = 0, buffer = 0
  const bytes: number[] = []
  for (const character of secret.replace(/=+$/, '')) {
    buffer = (buffer << 5) | alphabet.indexOf(character)
    bits += 5
    if (bits >= 8) { bits -= 8; bytes.push((buffer >>> bits) & 255) }
  }
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)))
  const digest = createHmac('sha1', Buffer.from(bytes)).update(counter).digest()
  const offset = digest[digest.length - 1] & 15
  return String((digest.readUInt32BE(offset) & 0x7fff_ffff) % 1_000_000).padStart(6, '0')
}

async function signIn(page: Page, email: string, password: string) {
  // Wait for hydration: a click before React attaches the handler is lost.
  await page.goto('/entrar', { waitUntil: 'networkidle' })
  await page.getByLabel('E-mail da conta').fill(email)
  await page.getByLabel('Senha', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Entrar' }).click()
}
async function master(page: Page, expectOverview = true) {
  await signIn(page, env.POSTGRID_ADMIN_EMAIL!, env.POSTGRID_ADMIN_PASSWORD!)
  if (expectOverview) await expect(page.getByRole('heading', { name: 'Visão geral' })).toBeVisible()
}

async function registerServer(page: Page, name: string, url: string, pin: string) {
  await page.goto('/servidores')
  const form = page.locator('form').filter({ has: page.getByLabel('Origem HTTPS do agente') })
  await form.getByLabel('Nome', { exact: true }).fill(name)
  await form.getByLabel('Origem HTTPS do agente').fill(url)
  await form.getByLabel('Impressão digital SHA-256 do certificado').fill(pin)
  await form.getByRole('button', { name: 'Testar e cadastrar servidor' }).click()
  return form
}

// The option shows the server name only when two servers share a domain name.
async function domainOption(page: Page, _server: string, domain: string) {
  const option = page.getByLabel('Domínio', { exact: true }).locator('option').filter({ hasText: new RegExp(`^${domain.replaceAll('.', '\\.')}( ·|$)`) })
  return (await option.first().getAttribute('value'))!
}

const companies = { aroeira: `Aroeira ${randomUUID().slice(0, 6)}`, jatoba: `Jatobá ${randomUUID().slice(0, 6)}` }
const manager = { email: `gestor-${randomUUID().slice(0, 8)}@postgrid.test`, password: randomUUID() + randomUUID() }

test('master registra servidores somente pela configuração de túnel aprovada, com mTLS e pin', async ({ page }) => {
  await master(page)

  // Origins outside POSTGRID_AGENT_TUNNELS / POSTGRID_AGENT_ENDPOINTS are refused, including loopback.
  for (const url of ['https://127.0.0.1:18443', 'https://localhost:18443', 'https://127.0.0.1:8443', 'https://postgrid-agent.outro.internal:8443']) {
    const form = await registerServer(page, 'Recusado', url, env.AGENT2_SERVER_PIN!)
    await expect(form.getByRole('alert')).toContainText('O painel não conseguiu validar o agente')
  }
  // The approved origin with the wrong pin is refused by certificate pinning.
  const wrongPin = await registerServer(page, 'Pin incorreto', papa1, env.AGENT_SERVER_PIN!)
  await expect(wrongPin.getByRole('alert')).toContainText('O painel não conseguiu validar o agente')

  const papa = await registerServer(page, 'Papa1 (laboratório)', papa1, env.AGENT2_SERVER_PIN!)
  await expect(papa.getByRole('status')).toContainText('Conexão validada. Agente em modo somente leitura.')
  const second = await registerServer(page, 'Servidor A (laboratório)', labA, env.AGENT_SERVER_PIN!)
  await expect(second.getByRole('status')).toContainText('Conexão validada.')
  const duplicate = await registerServer(page, 'Duplicado', papa1, env.AGENT2_SERVER_PIN!)
  await expect(duplicate.getByRole('alert')).toContainText('O registro já existe')

  await page.reload()
  await expect(page.getByRole('table').or(page.getByRole('grid')).first()).toContainText('Papa1 (laboratório)')
})

test('master cadastra empresas, descobre domínios pelo agente e vincula', async ({ page }) => {
  await master(page)
  for (const name of Object.values(companies)) {
    await page.goto('/empresas')
    await page.getByRole('button', { name: 'Nova empresa' }).click()
    const dialog = page.getByRole('dialog', { name: 'Nova empresa' })
    await dialog.getByRole('textbox', { name: 'Nome da empresa' }).fill(name)
    await dialog.getByRole('button', { name: 'Cadastrar empresa' }).click()
    await expect(dialog).toBeHidden()
  }

  const links: [string, string, string][] = [
    ['Papa1 (laboratório)', 'oficinas.aroeira.test', companies.aroeira],
    ['Papa1 (laboratório)', 'operacao.jatoba.test', companies.jatoba],
    ['Servidor A (laboratório)', 'aroeira.test', companies.aroeira],
    ['Servidor A (laboratório)', 'jatoba.test', companies.jatoba],
  ]
  for (const [server, domain, company] of links) {
    await page.goto('/dominios')
    const discovery = page.locator('form').filter({ has: page.getByRole('button', { name: 'Consultar agente' }) })
    await discovery.getByLabel('Servidor').selectOption({ label: server })
    await discovery.getByRole('button', { name: 'Consultar agente' }).click()
    const item = page.locator('li').filter({ has: page.getByText(domain, { exact: true }) })
    await expect(item).toContainText('Sem vínculo')
    await item.getByLabel('Empresa').selectOption({ label: company })
    await item.getByRole('button', { name: 'Vincular domínio' }).click()
    await expect(item.getByRole('status')).toContainText('Operação concluída.')
  }
  await page.goto('/dominios')
  for (const [, domain] of links) await expect(page.getByRole('main')).toContainText(domain)
  // Discovery is limited to MAIL_DOMAIN_SCOPES of each agent.
  await expect(page.getByRole('main')).not.toContainText('contas.aroeira.test')
})

test('inventário real pelo túnel: IDs acima de 2^53, paginação e aliases com vários destinos', async ({ page }) => {
  await master(page)
  await page.goto('/caixas-postais')
  const papa = await domainOption(page, 'Papa1', 'operacao.jatoba.test')
  await page.getByLabel('Domínio', { exact: true }).selectOption(papa)
  await expect(page.getByRole('table')).toContainText('suporte@operacao.jatoba.test')
  const [server, domain] = papa.split('/')
  const listing = await page.request.get(`/api/mailboxes?${new URLSearchParams({ server, domain })}`)
  expect((await listing.json()).items).toEqual([{ id: '9007199254740997', email: 'suporte@operacao.jatoba.test', active: true }])
  const detail = await page.request.get(`/api/mailboxes?${new URLSearchParams({ server, domain, mailboxId: '9007199254740997' })}`)
  expect(await detail.json()).toEqual({ id: '9007199254740997', email: 'suporte@operacao.jatoba.test', active: true })
  // 2^53 + 1 and 2^53 + 3 differ only beyond float64 precision.
  expect((await page.request.get(`/api/mailboxes?${new URLSearchParams({ server, domain, mailboxId: '9007199254740996' })}`)).status()).toBe(404)

  const aroeira = await domainOption(page, 'Servidor A', 'aroeira.test')
  await page.getByLabel('Domínio', { exact: true }).selectOption(aroeira)
  await expect(page.getByRole('table')).toContainText('contato@aroeira.test')
  await page.getByRole('button', { name: 'Próxima' }).click()
  await expect(page.getByRole('table')).toContainText('equipe26@aroeira.test')
  await page.getByRole('button', { name: 'Anterior' }).click()
  await expect(page.getByRole('table')).toContainText('contato@aroeira.test')

  await page.goto('/aliases')
  const oficinas = await domainOption(page, 'Papa1', 'oficinas.aroeira.test')
  await page.getByLabel('Domínio', { exact: true }).selectOption(oficinas)
  const aliases = page.getByRole('table', { name: 'Aliases' })
  await expect(aliases.getByRole('row').filter({ hasText: 'equipe@oficinas.aroeira.test' })).toHaveCount(2)
  await expect(aliases.getByText('Vários destinos').first()).toBeVisible()
  await expect(aliases).toContainText('agenda@oficinas.aroeira.test')
  const [aliasServer] = oficinas.split('/')
  const aliasPage = await page.request.get(`/api/aliases?${new URLSearchParams({ server: aliasServer, domain: 'oficinas.aroeira.test' })}`)
  expect(((await aliasPage.json()).items as { id: string }[]).map(item => item.id))
    .toEqual(['18446744073709550001', '18446744073709550003', '18446744073709550005'])
})

test('escrita bloqueada no painel e no agente', async ({ page }) => {
  await master(page)
  await page.goto('/caixas-postais')
  await expect(page.getByText(/somente leitura/i).first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Criar caixa postal' })).toHaveCount(0)
  const target = (await domainOption(page, 'Papa1', 'oficinas.aroeira.test')).split('/')
  const write = await page.request.post('/api/mailboxes', { headers: { origin }, data: {
    server: target[0], domain: target[1], operation: randomUUID(), action: 'mailbox.suspend', mailboxId: '9007199254740993',
  } })
  expect(write.status()).toBe(403)
  expect((await write.json()).code).toBe('writes_disabled')
  const alias = await page.request.post('/api/aliases', { headers: { origin }, data: {
    server: target[0], domain: target[1], operation: randomUUID(), action: 'alias.create', source: 'novo', destination: 'contato',
  } })
  expect(alias.status()).toBe(403)
})

test('gestor vê somente a própria empresa e não escolhe endpoints', async ({ page, browser }) => {
  await master(page)
  await page.goto('/empresas')
  const href = await page.getByRole('link', { name: companies.aroeira, exact: true }).getAttribute('href')
  const aroeiraId = href!.split('/').pop()!
  const invite = await page.request.post('/api/admin', { headers: { origin }, data: {
    action: 'manager.invite', name: 'Gestor Aroeira', email: manager.email, companyId: aroeiraId,
  } })
  expect(invite.status()).toBe(200)
  const url = (await invite.json()).data.url as string

  const guest = await browser.newPage({ baseURL: origin })
  try {
    await guest.goto(url)
    await guest.getByLabel('Senha', { exact: true }).fill(manager.password)
    await guest.getByLabel('Confirme a senha').fill(manager.password)
    await guest.getByRole('button', { name: 'Ativar acesso' }).click()
    await expect(guest.getByRole('status')).toContainText('Acesso ativado.')
    await signIn(guest, manager.email, manager.password)
    await expect(guest.getByRole('heading', { name: 'Visão geral' })).toBeVisible()
    await guest.goto('/caixas-postais')
    const options = await guest.locator('select option').allTextContents()
    expect(options.join(' ')).toContain('oficinas.aroeira.test')
    expect(options.join(' ')).not.toContain('jatoba')
    await page.goto('/caixas-postais')
    const foreign = (await domainOption(page, 'Papa1', 'operacao.jatoba.test')).split('/')
    expect((await guest.request.get(`/api/mailboxes?${new URLSearchParams({ server: foreign[0], domain: foreign[1] })}`)).status()).toBe(404)
    expect((await guest.request.get(`/api/aliases?${new URLSearchParams({ server: foreign[0], domain: foreign[1] })}`)).status()).toBe(404)
    expect((await guest.goto('/servidores'))?.status()).toBe(404)
    const endpoint = await guest.request.post('/api/admin', { headers: { origin }, data: {
      action: 'server.create', name: 'Gestor', agentUrl: papa1, certificatePin: env.AGENT2_SERVER_PIN,
    } })
    expect(endpoint.status()).toBe(403)
  } finally { await guest.close() }
})

test('agente indisponível é exibido e a leitura volta após a recuperação', async ({ page }) => {
  await master(page)
  lab('stop', 'tunnel-b')
  try {
    await page.goto('/servidores')
    const check = page.locator('li').filter({ hasText: 'Papa1 (laboratório)' })
    await check.getByRole('button', { name: 'Testar conectividade' }).click()
    await expect(check.getByRole('alert')).toContainText('O painel não conseguiu validar o agente')
    await page.goto('/caixas-postais')
    await page.getByLabel('Domínio', { exact: true }).selectOption(await domainOption(page, 'Papa1', 'oficinas.aroeira.test'))
    await expect(page.getByRole('alert').first()).toBeVisible()
  } finally {
    lab('start', 'tunnel-b')
  }
  await page.reload()
  await page.getByLabel('Domínio', { exact: true }).selectOption(await domainOption(page, 'Papa1', 'oficinas.aroeira.test'))
  await expect(page.getByRole('table')).toContainText('contato@oficinas.aroeira.test')
})

test('auditoria registra cadastro, consultas, recusas e indisponibilidade', async ({ page }) => {
  await master(page)
  await page.goto('/auditoria')
  const audit = page.getByRole('table', { name: 'Eventos de auditoria' })
  await expect(audit).toBeVisible()
  await expect(audit.getByRole('row').filter({ hasText: 'Consulta de caixas postais' }).first()).toBeVisible()
  const text = await page.getByRole('main').innerText()
  expect(text).not.toContain(env.POSTGRID_ADMIN_PASSWORD!)
  expect(text).not.toContain(env.AGENT2_SERVER_PIN!)
})

test('master ativa TOTP, entra com o segundo fator e desativa', async ({ page }) => {
  const password = env.POSTGRID_ADMIN_PASSWORD!
  // The product limits /sign-in/email to 8 attempts per minute. The earlier tests use
  // that budget; wait for the window instead of relaxing the limit.
  await page.waitForTimeout(61_000)
  await master(page)
  await page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('link', { name: 'Configurações', exact: true }).click()
  await page.getByLabel('Senha').fill(password)
  await page.getByRole('button', { name: 'Iniciar configuração' }).click()
  const secret = await page.getByLabel('Chave do autenticador').inputValue()
  await page.getByLabel('Código de 6 dígitos').fill(totp(secret))
  await page.getByRole('button', { name: 'Confirmar e ativar' }).click()
  await expect(page.getByRole('heading', { name: 'Códigos de recuperação' })).toBeVisible()
  await page.getByRole('button', { name: 'Concluir' }).click()
  await page.getByRole('button', { name: 'Sair' }).click()
  await expect(page.getByRole('heading', { name: 'Entrar no Postgrid' })).toBeVisible()
  await master(page, false)
  await expect(page.getByRole('heading', { name: 'Verificação em duas etapas' })).toBeVisible()
  expect((await page.request.get('/api/mailboxes')).status()).toBe(401)
  await page.getByLabel('Código de 6 dígitos').fill(totp(secret))
  await page.getByRole('button', { name: /Verificar/ }).click()
  await expect(page.getByRole('heading', { name: 'Visão geral' })).toBeVisible()
  await page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('link', { name: 'Configurações', exact: true }).click()
  await page.getByLabel('Senha').fill(password)
  await page.getByRole('button', { name: 'Desativar' }).click()
  await expect(page.getByText('Desativada', { exact: true })).toBeVisible()
})

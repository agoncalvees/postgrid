import { createHmac } from 'node:crypto'
import { expect, test } from '@playwright/test'

function totp(secret: string) {
  const base32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  let bits = 0
  let buffer = 0
  const bytes: number[] = []
  for (const character of secret.replace(/=+$/, '')) {
    const value = base32.indexOf(character)
    if (value === -1) throw new Error('Chave inválida do ambiente de teste')
    buffer = (buffer << 5) | value
    bits += 5
    if (bits >= 8) {
      bits -= 8
      bytes.push((buffer >>> bits) & 255)
    }
  }
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)))
  const digest = createHmac('sha1', Buffer.from(bytes)).update(counter).digest()
  const offset = digest[digest.length - 1] & 15
  return String((digest.readUInt32BE(offset) & 0x7fff_ffff) % 1_000_000).padStart(6, '0')
}

test('ativa TOTP, exige o segundo fator e permite desativá-lo', async ({ page }) => {
  const { POSTGRID_MANAGER_EMAIL: email, POSTGRID_MANAGER_PASSWORD: password } = process.env
  if (!email || !password) throw new Error('Carregue as credenciais fictícias do ambiente')
  async function signIn() {
    await page.goto('/entrar')
    await page.getByLabel('E-mail da conta').fill(email!)
    await page.getByLabel('Senha', { exact: true }).fill(password!)
    await page.getByRole('button', { name: 'Entrar' }).click()
  }
  await signIn()
  await page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('link', { name: 'Segurança da conta', exact: true }).click()
  await page.getByLabel('Senha', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Iniciar configuração' }).click()
  const secret = await page.getByLabel('Chave do autenticador').inputValue()
  const code = page.getByLabel('Código de 6 dígitos')
  await code.fill(totp(secret))
  await page.getByRole('button', { name: 'Confirmar e ativar' }).click()
  await expect(page.getByRole('heading', { name: 'Códigos de recuperação' })).toBeVisible()
  const backup = await page.locator('.recovery-codes code').first().textContent()
  if (!backup) throw new Error('Código de recuperação não foi fornecido')
  await page.getByRole('button', { name: 'Concluir' }).click()
  await expect(page.getByText('Ativada', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Sair' }).click()
  await expect(page.getByRole('heading', { name: 'Entrar no Postgrid' })).toBeVisible()
  await signIn()
  await expect(page.getByRole('heading', { name: 'Verificação em duas etapas' })).toBeVisible()
  expect((await page.request.get('/api/mailboxes')).status()).toBe(401)
  await page.getByRole('button', { name: 'Usar código de recuperação' }).click()
  await page.getByLabel('Código de recuperação').fill(backup)
  await page.getByRole('button', { name: 'Verificar código' }).click()
  await expect(page.getByRole('heading', { name: 'Visão geral' })).toBeVisible()
  await page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('link', { name: 'Segurança da conta', exact: true }).click()
  await page.getByLabel('Senha', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Desativar' }).click()
  await expect(page.getByText('Desativada', { exact: true })).toBeVisible()
})

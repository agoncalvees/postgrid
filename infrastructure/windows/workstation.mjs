#!/usr/bin/env node
// Postgrid panel on the TRIADE Windows workstation (production pilot, read-only).
// Everything listens on 127.0.0.1. No Docker, no Windows service, no administrator rights.
//
//   node infrastructure/windows/workstation.mjs init        dedicated PostgreSQL 18, roles, migrations, secrets
//   node infrastructure/windows/workstation.mjs bootstrap   master account (POSTGRID_ADMIN_EMAIL/PASSWORD from the session)
//   node infrastructure/windows/workstation.mjs pki-import <dir>   ca.pem, cliente.pem, cliente-key.pem from pki/gerar-certificados.sh
//   node infrastructure/windows/workstation.mjs start | stop | status
//   node infrastructure/windows/workstation.mjs tunnel <ssh-target>   prints the SSH tunnel command (never stores credentials)
//
// State: POSTGRID_HOME (default C:\Users\<user>\postgrid-local\producao). Secrets live in
// <home>\secrets with an ACL restricted to the current user.
import { spawn, spawnSync } from 'node:child_process'
import { randomBytes, randomUUID, X509Certificate } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../../', import.meta.url))
const home = process.env.POSTGRID_HOME ?? join(homedir(), 'postgrid-local', 'producao')
const pgBin = process.env.POSTGRID_PG_BIN ?? join(homedir(), 'postgrid-local', 'pgsql', 'bin')
const secrets = join(home, 'secrets')
const ports = { pg: Number(process.env.POSTGRID_PG_PORT ?? 55433), panel: Number(process.env.POSTGRID_PANEL_PORT ?? 3230), tunnel: 28443 }
const logicalOrigin = 'https://postgrid-agent.papa1.internal:8443'
const exe = name => process.platform === 'win32' ? `${name}.exe` : name
const secret = () => randomBytes(24).toString('hex')

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { encoding: 'utf8', windowsHide: true, ...options })
  if (result.status !== 0) throw new Error(`${command.split(/[\\/]/).pop()} ${args[0] ?? ''} falhou (${result.status}).`)
  return result.stdout
}
function restrict(path) {
  if (process.platform !== 'win32') return
  // Remove inherited permissions; only the current user keeps full control.
  run('icacls', [path, '/inheritance:r', '/grant:r', `${process.env.USERNAME}:(OI)(CI)F`], { stdio: 'ignore' })
}
function readEnv() {
  const file = join(secrets, 'postgrid.env')
  if (!existsSync(file)) throw new Error('Execute init antes.')
  return Object.fromEntries(readFileSync(file, 'utf8').split(/\r?\n/).filter(line => line && !line.startsWith('#')).map(line => {
    const index = line.indexOf('=')
    return [line.slice(0, index), line.slice(index + 1)]
  }))
}
const psql = (env, database, sql) => run(join(pgBin, exe('psql')), ['-X', '-q', '-v', 'ON_ERROR_STOP=1', '-h', '127.0.0.1',
  '-p', String(ports.pg), '-U', 'postgres', '-d', database], { input: sql, env: { ...process.env, PGPASSWORD: env.PG_SUPERUSER_PASSWORD } })
const pgReady = () => spawnSync(join(pgBin, exe('pg_isready')), ['-h', '127.0.0.1', '-p', String(ports.pg)]).status === 0

function startPostgres() {
  if (pgReady()) return
  const result = spawnSync(join(pgBin, exe('pg_ctl')), ['start', '-w', '-D', join(home, 'pgdata'), '-l', join(home, 'logs', 'postgres.log'),
    '-o', `-p ${ports.pg} -c listen_addresses=127.0.0.1`], { stdio: 'ignore', windowsHide: true })
  if (result.status !== 0 || !pgReady()) throw new Error('PostgreSQL não iniciou. Consulte logs\\postgres.log.')
}

function pnpm(args, env) {
  run(process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm', args, { cwd: root, shell: process.platform === 'win32', env: { ...process.env, ...env } })
}

function init() {
  if (existsSync(join(secrets, 'postgrid.env'))) throw new Error(`Instalação já existe em ${home}.`)
  for (const directory of [home, secrets, join(home, 'logs')]) mkdirSync(directory, { recursive: true })
  restrict(home)
  const env = {
    PG_SUPERUSER_PASSWORD: secret(), POSTGRES_PASSWORD: secret(), POSTGRES_APP_PASSWORD: secret(), BETTER_AUTH_SECRET: secret(),
    POSTGRID_PROVIDER_ID: randomUUID(), POSTGRID_PROVIDER_NAME: 'TRIADE',
    POSTGRID_AGENT_TUNNELS: `${logicalOrigin}=127.0.0.1:${ports.tunnel}`,
  }
  writeFileSync(join(secrets, 'postgrid.env'), '# Postgrid na estação. Não compartilhe este arquivo.\n' +
    Object.entries(env).map(([key, value]) => `${key}=${value}`).join('\n') + '\n')
  const pwfile = join(secrets, 'pg-superuser.tmp')
  writeFileSync(pwfile, env.PG_SUPERUSER_PASSWORD)
  try {
    run(join(pgBin, exe('initdb')), ['-D', join(home, 'pgdata'), '-U', 'postgres', '--auth=scram-sha-256', `--pwfile=${pwfile}`, '-E', 'UTF8', '--locale=C'])
  } finally { rmSync(pwfile, { force: true }) }
  startPostgres()
  psql(env, 'postgres', `CREATE ROLE postgrid LOGIN NOSUPERUSER NOCREATEROLE NOCREATEDB PASSWORD '${env.POSTGRES_PASSWORD}';
    CREATE ROLE postgrid_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '${env.POSTGRES_APP_PASSWORD}';
    CREATE DATABASE postgrid OWNER postgrid;`)
  psql(env, 'postgrid', 'REVOKE CREATE ON SCHEMA public FROM PUBLIC; ALTER SCHEMA public OWNER TO postgrid;')
  pnpm(['--filter', '@postgrid/database', 'migrate'], {
    DATABASE_URL: `postgresql://postgrid:${env.POSTGRES_PASSWORD}@127.0.0.1:${ports.pg}/postgrid`, POSTGRID_INSTALL_GRANTS: '1',
  })
  console.log(`PostgreSQL dedicado em 127.0.0.1:${ports.pg}, migrations aplicadas. Segredos em ${secrets}.`)
}

function bootstrap() {
  const env = readEnv()
  const { POSTGRID_ADMIN_EMAIL: email, POSTGRID_ADMIN_PASSWORD: password } = process.env
  if (!email || !password) throw new Error('Defina POSTGRID_ADMIN_EMAIL e POSTGRID_ADMIN_PASSWORD na sessão (veja o README da estação).')
  startPostgres()
  pnpm(['--filter', '@postgrid/web', 'seed'], {
    DATABASE_URL: `postgresql://postgrid:${env.POSTGRES_PASSWORD}@127.0.0.1:${ports.pg}/postgrid`,
    BETTER_AUTH_SECRET: env.BETTER_AUTH_SECRET, BETTER_AUTH_URL: `http://127.0.0.1:${ports.panel}`,
    POSTGRID_PROVIDER_ID: env.POSTGRID_PROVIDER_ID, POSTGRID_PROVIDER_NAME: env.POSTGRID_PROVIDER_NAME,
    POSTGRID_ADMIN_EMAIL: email, POSTGRID_ADMIN_PASSWORD: password,
  })
  console.log('Conta master criada. Ative o TOTP no primeiro acesso.')
}

function pkiImport(directory) {
  if (!directory) throw new Error('Informe o diretório gerado por pki/gerar-certificados.sh.')
  for (const name of ['ca.pem', 'cliente.pem', 'cliente-key.pem']) {
    if (!existsSync(join(directory, name))) throw new Error(`Arquivo ausente: ${name}`)
  }
  if (existsSync(join(directory, 'ca-key.pem'))) console.log('Atenção: guarde ca-key.pem offline. Ele não é copiado para o painel.')
  copyFileSync(join(directory, 'ca.pem'), join(secrets, 'agent-ca.pem'))
  copyFileSync(join(directory, 'cliente.pem'), join(secrets, 'panel-client.pem'))
  copyFileSync(join(directory, 'cliente-key.pem'), join(secrets, 'panel-client-key.pem'))
  const pin = new X509Certificate(readFileSync(join(secrets, 'panel-client.pem'))).fingerprint256.replaceAll(':', '').toLowerCase()
  console.log(`Certificados do painel importados. AGENT_CLIENT_PIN esperado no Papa1: ${pin}`)
}

async function start() {
  const env = readEnv()
  for (const name of ['agent-ca.pem', 'panel-client.pem', 'panel-client-key.pem']) {
    if (!existsSync(join(secrets, name))) throw new Error(`Importe os certificados (pki-import). Ausente: ${name}`)
  }
  startPostgres()
  const panel = join(root, 'apps', 'web')
  if (!existsSync(join(panel, '.next', 'BUILD_ID'))) throw new Error('Gere o build do painel antes: pnpm build')
  const log = openSync(join(home, 'logs', 'panel.log'), 'a')
  const child = spawn(process.execPath, [join(panel, 'node_modules', 'next', 'dist', 'bin', 'next'), 'start', '-H', '127.0.0.1', '-p', String(ports.panel)], {
    cwd: panel, detached: true, windowsHide: true, stdio: ['ignore', log, log], env: {
      ...process.env, NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1',
      DATABASE_URL: `postgresql://postgrid_app:${env.POSTGRES_APP_PASSWORD}@127.0.0.1:${ports.pg}/postgrid`,
      BETTER_AUTH_SECRET: env.BETTER_AUTH_SECRET, BETTER_AUTH_URL: `http://127.0.0.1:${ports.panel}`,
      POSTGRID_PROVIDER_ID: env.POSTGRID_PROVIDER_ID, POSTGRID_AGENT_TUNNELS: env.POSTGRID_AGENT_TUNNELS,
      POSTGRID_AGENT_ENDPOINTS: '', POSTGRID_MAIL_WRITES: '0',
      AGENT_CLIENT_CA: join(secrets, 'agent-ca.pem'), AGENT_CLIENT_CERT: join(secrets, 'panel-client.pem'), AGENT_CLIENT_KEY: join(secrets, 'panel-client-key.pem'),
    },
  })
  child.unref()
  writeFileSync(join(home, 'panel.pid'), String(child.pid))
  for (let attempt = 0; attempt < 120; attempt++) {
    try { if ((await fetch(`http://127.0.0.1:${ports.panel}/api/health`)).status === 200) break } catch { /* starting */ }
    await new Promise(resolve => setTimeout(resolve, 500))
  }
  console.log(`Painel em http://127.0.0.1:${ports.panel} (somente leitura). Origem do agente para o cadastro: ${logicalOrigin}`)
}

function stop() {
  const pidFile = join(home, 'panel.pid')
  if (existsSync(pidFile)) {
    spawnSync('taskkill', ['/PID', readFileSync(pidFile, 'utf8').trim(), '/T', '/F'], { stdio: 'ignore' })
    rmSync(pidFile)
  }
  spawnSync(join(pgBin, exe('pg_ctl')), ['stop', '-w', '-D', join(home, 'pgdata'), '-m', 'fast'], { stdio: 'ignore' })
  console.log('Painel e PostgreSQL da estação parados.')
}

async function status() {
  const panel = await fetch(`http://127.0.0.1:${ports.panel}/api/health`).then(r => r.status).catch(() => 'parado')
  const tunnel = await new Promise(resolve => {
    import('node:net').then(({ connect }) => {
      const socket = connect({ host: '127.0.0.1', port: ports.tunnel })
      socket.once('connect', () => { socket.destroy(); resolve('aberto') })
      socket.once('error', () => resolve('fechado'))
    })
  })
  console.log(`PostgreSQL 127.0.0.1:${ports.pg}: ${pgReady() ? 'ativo' : 'parado'}`)
  console.log(`Painel http://127.0.0.1:${ports.panel}: ${panel}`)
  console.log(`Túnel 127.0.0.1:${ports.tunnel} -> Papa1 127.0.0.1:8443: ${tunnel}`)
}

function tunnel(target) {
  if (!target || !/^[a-z0-9_.-]+@[A-Za-z0-9.-]+$/.test(target)) throw new Error('Informe usuario@host do túnel, por exemplo postgrid-tunnel@papa1.')
  console.log('Execute numa janela separada e mantenha-a aberta:')
  console.log(`ssh -N -T -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 -o IdentitiesOnly=yes -i $HOME\\.ssh\\postgrid-papa1-tunnel -L 127.0.0.1:${ports.tunnel}:127.0.0.1:8443 ${target}`)
}

const [command, argument] = process.argv.slice(2)
try {
  if (command === 'init') init()
  else if (command === 'bootstrap') bootstrap()
  else if (command === 'pki-import') pkiImport(argument)
  else if (command === 'start') await start()
  else if (command === 'stop') stop()
  else if (command === 'status') await status()
  else if (command === 'tunnel') tunnel(argument)
  else { console.error('Uso: workstation.mjs init|bootstrap|pki-import <dir>|start|stop|status|tunnel <usuario@host>'); process.exit(2) }
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
}

#!/usr/bin/env node
// Native Windows laboratory for the Postgrid panel in SSH tunnel mode.
//
//   node infrastructure/windows/native-lab.mjs init               PKI, secrets, PostgreSQL, MariaDB, agents
//   node infrastructure/windows/native-lab.mjs up [prod|demo]     start the stack with the chosen panel database
//   node infrastructure/windows/native-lab.mjs reset [prod|demo]  recreate the database (migrations + bootstrap) and start
//   node infrastructure/windows/native-lab.mjs down               stop everything
//   node infrastructure/windows/native-lab.mjs stop|start <name>  agent-a, agent-b, tunnel-a, tunnel-b, panel
//   node infrastructure/windows/native-lab.mjs migrate <db>       migrations as owner + runtime grants
//   node infrastructure/windows/native-lab.mjs bootstrap <db>     installation bootstrap (prod) or demo seed (demo)
//
// Topology (everything on 127.0.0.1, fictitious data only):
//   panel :3210 --mTLS--> tunnel-b :18443 --> agent-b (readonly build) :8443 --> MariaDB B :33072
//                 --mTLS--> tunnel-a :18444 --> agent-a                  :8444 --> MariaDB A :33071
//   panel --> PostgreSQL 18 :55432 (dedicated instance)
// The tunnels here are tcp-forward.mjs, a stand-in for `ssh -L`. Secrets live in .local/native.
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { randomBytes, X509Certificate } from 'node:crypto'
import { existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../../', import.meta.url))
const state = join(root, '.local', 'native')
const tools = process.env.POSTGRID_LOCAL_TOOLS ?? 'C:\\Users\\triade\\postgrid-local'
const bin = {
  pg: join(tools, 'pgsql', 'bin'), maria: join(tools, 'mariadb', 'bin'), go: join(tools, 'go', 'bin', 'go.exe'),
  openssl: process.env.OPENSSL_BIN ?? 'openssl',
}
const ports = { pg: 55432, mariaA: 33071, mariaB: 33072, agentA: 8444, agentB: 8443, tunnelA: 18444, tunnelB: 18443, panel: Number(process.env.POSTGRID_NATIVE_PANEL_PORT ?? 3210) }
const logical = { a: 'postgrid-agent.lab-a.internal', b: 'postgrid-agent.papa1.internal' }
const databases = { prod: 'postgrid', demo: 'postgrid_demo', upgrade: 'postgrid_upgrade' }
const providerId = 'ce7074b5-c7ef-4c8a-90cc-fd322a657edd'
const exe = name => process.platform === 'win32' ? `${name}.exe` : name

function readEnv() {
  const file = join(state, 'native.env')
  if (!existsSync(file)) throw new Error('Execute init antes.')
  return Object.fromEntries(readFileSync(file, 'utf8').split('\n').filter(Boolean).map(line => {
    const index = line.indexOf('=')
    return [line.slice(0, index), line.slice(index + 1)]
  }))
}
const pids = () => existsSync(join(state, 'pids.json')) ? JSON.parse(readFileSync(join(state, 'pids.json'), 'utf8')) : {}
const savePids = value => writeFileSync(join(state, 'pids.json'), JSON.stringify(value, null, 2))
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
const secret = () => randomBytes(24).toString('hex')

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { encoding: 'utf8', ...options })
  if (result.status !== 0) {
    throw new Error(`${command.split(/[\\/]/).pop()} ${args[0] ?? ''} falhou (${result.status}): ${(result.stderr || result.stdout || '').slice(0, 400)}`)
  }
  return result.stdout
}

function background(name, command, args, options = {}) {
  mkdirSync(join(state, 'logs'), { recursive: true })
  const log = openSync(join(state, 'logs', `${name}.log`), 'a')
  const child = spawn(command, args, { detached: true, windowsHide: true, stdio: ['ignore', log, log], ...options })
  child.unref()
  savePids({ ...pids(), [name]: child.pid })
  return child.pid
}

function kill(name) {
  const pid = pids()[name]
  if (!pid) return
  spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' })
  const next = pids()
  delete next[name]
  savePids(next)
}

async function waitFor(label, check, attempts = 60) {
  for (let attempt = 0; attempt < attempts; attempt++) {
    if (await check()) return
    await sleep(500)
  }
  throw new Error(`${label} não ficou disponível. Consulte .local/native/logs.`)
}

const maria = (instance, env, sql, user = 'root') => run(join(bin.maria, exe('mariadb')), [
  '--ssl=0', '-h127.0.0.1', `-P${instance === 'a' ? ports.mariaA : ports.mariaB}`, `-u${user}`, '--batch', '--skip-column-names',
], { input: sql, env: { ...process.env, MYSQL_PWD: user === 'root' ? env[`MARIADB_ROOT_${instance.toUpperCase()}`] : env[`MAIL_READER_${instance.toUpperCase()}`] } })

const psql = (env, database, sql, user = 'postgres') => run(join(bin.pg, exe('psql')), [
  '-X', '-q', '-v', 'ON_ERROR_STOP=1', '-h', '127.0.0.1', '-p', String(ports.pg), '-U', user, '-d', database, '-tA',
], { input: sql, env: { ...process.env, PGPASSWORD: user === 'postgres' ? env.PG_SUPERUSER_PASSWORD : env.POSTGRES_PASSWORD } })

function pki() {
  const directory = join(state, 'pki')
  mkdirSync(directory, { recursive: true })
  const openssl = args => execFileSync(bin.openssl, args, { cwd: directory, stdio: ['ignore', 'ignore', 'pipe'] })
  openssl(['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:P-256', '-noenc', '-keyout', 'ca.key', '-out', 'ca.pem',
    '-days', '30', '-subj', '/CN=Postgrid native lab CA', '-addext', 'basicConstraints=critical,CA:TRUE,pathlen:0',
    '-addext', 'keyUsage=critical,keyCertSign,cRLSign'])
  const leaves = {
    'agent-a': `extendedKeyUsage=serverAuth\nsubjectAltName=DNS:${logical.a}\n`,
    // Same SAN set the release script issues for Papa1 (pki/gerar-certificados.sh --agent-name).
    'agent-b': `extendedKeyUsage=serverAuth\nsubjectAltName=IP:127.0.0.1,DNS:localhost,DNS:${logical.b}\n`,
    panel: 'extendedKeyUsage=clientAuth\n',
    // Second client of the same CA with a different pin, for negative tests.
    intruder: 'extendedKeyUsage=clientAuth\n',
  }
  for (const [name, extensions] of Object.entries(leaves)) {
    writeFileSync(join(directory, `${name}.ext`), `basicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature\n${extensions}`)
    openssl(['req', '-new', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:P-256', '-noenc', '-keyout', `${name}.key`,
      '-out', `${name}.csr`, '-subj', `/CN=postgrid-native-${name}`])
    openssl(['x509', '-req', '-in', `${name}.csr`, '-CA', 'ca.pem', '-CAkey', 'ca.key', '-CAcreateserial', '-out', `${name}.pem`,
      '-days', '30', '-extfile', `${name}.ext`])
    rmSync(join(directory, `${name}.csr`))
    rmSync(join(directory, `${name}.ext`))
  }
  const pin = name => new X509Certificate(readFileSync(join(directory, `${name}.pem`))).fingerprint256.replaceAll(':', '').toLowerCase()
  return { agentA: pin('agent-a'), agentB: pin('agent-b'), panel: pin('panel') }
}

async function startPostgres() {
  const ready = () => spawnSync(join(bin.pg, exe('pg_isready')), ['-h', '127.0.0.1', '-p', String(ports.pg)]).status === 0
  if (ready()) return
  // pg_ctl's postmaster inherits the caller's handles: pipes would keep spawnSync waiting forever.
  const started = spawnSync(join(bin.pg, exe('pg_ctl')), ['start', '-w', '-D', join(state, 'pgdata'), '-l', join(state, 'logs', 'postgres.log'),
    '-o', `-p ${ports.pg} -c listen_addresses=127.0.0.1`], { stdio: 'ignore', windowsHide: true })
  if (started.status !== 0) throw new Error('pg_ctl start falhou. Consulte .local/native/logs/postgres.log.')
  await waitFor('PostgreSQL', ready)
}

async function startMaria(instance, env) {
  const port = instance === 'a' ? ports.mariaA : ports.mariaB
  const alive = () => spawnSync(join(bin.maria, exe('mariadb-admin')), ['--ssl=0', '-h127.0.0.1', `-P${port}`, '-uroot', 'ping'],
    { env: { ...process.env, MYSQL_PWD: env[`MARIADB_ROOT_${instance.toUpperCase()}`] } }).status === 0
  if (alive()) return
  background(`mariadb-${instance}`, join(bin.maria, exe('mariadbd')), [`--datadir=${join(state, `mariadb-${instance}`)}`,
    `--port=${port}`, '--bind-address=127.0.0.1', '--console'])
  await waitFor(`MariaDB ${instance.toUpperCase()}`, alive)
}

async function tcpReady(port) {
  const { connect } = await import('node:net')
  return new Promise(resolve => {
    const socket = connect({ host: '127.0.0.1', port })
    socket.once('connect', () => { socket.destroy(); resolve(true) })
    socket.once('error', () => resolve(false))
  })
}

function agentEnv(instance, env) {
  const pkiDir = join(state, 'pki')
  return {
    ...process.env, MAIL_DSN_FILE: join(state, `reader-${instance}.dsn`),
    MAIL_DOMAIN_SCOPES: instance === 'a' ? '1:aroeira.test,2:contas.aroeira.test,3:jatoba.test'
      : '1:oficinas.aroeira.test,4000000002:operacao.jatoba.test',
    AGENT_TLS_CA: join(pkiDir, 'ca.pem'), AGENT_TLS_CERT: join(pkiDir, `agent-${instance}.pem`),
    AGENT_TLS_KEY: join(pkiDir, `agent-${instance}.key`), AGENT_CLIENT_PIN: env.AGENT_CLIENT_PIN,
    ...(instance === 'a' ? { AGENT_LISTEN: `127.0.0.1:${ports.agentA}` } : {}),
  }
}

const services = {
  'agent-a': env => background('agent-a', join(state, exe('agent')), [], { env: agentEnv('a', env) }),
  // Agent B is the readonly release build: it listens on 127.0.0.1:8443 by itself.
  'agent-b': env => background('agent-b', join(state, exe('agent-readonly')), [], { env: agentEnv('b', env) }),
  'tunnel-a': () => background('tunnel-a', process.execPath, [join(root, 'infrastructure', 'windows', 'tcp-forward.mjs'), String(ports.tunnelA), String(ports.agentA)]),
  'tunnel-b': () => background('tunnel-b', process.execPath, [join(root, 'infrastructure', 'windows', 'tcp-forward.mjs'), String(ports.tunnelB), String(ports.agentB)]),
}
const servicePort = { 'agent-a': ports.agentA, 'agent-b': ports.agentB, 'tunnel-a': ports.tunnelA, 'tunnel-b': ports.tunnelB, panel: ports.panel }

export function panelEnv(env, database) {
  const pkiDir = join(state, 'pki')
  return {
    DATABASE_URL: `postgresql://postgrid_app:${env.POSTGRES_APP_PASSWORD}@127.0.0.1:${ports.pg}/${database}`,
    BETTER_AUTH_SECRET: env.BETTER_AUTH_SECRET, BETTER_AUTH_URL: `http://127.0.0.1:${ports.panel}`, POSTGRID_PROVIDER_ID: providerId,
    POSTGRID_AGENT_TUNNELS: `https://${logical.b}:8443=127.0.0.1:${ports.tunnelB},https://${logical.a}:8443=127.0.0.1:${ports.tunnelA}`,
    AGENT_CLIENT_CA: join(pkiDir, 'ca.pem'), AGENT_CLIENT_CERT: join(pkiDir, 'panel.pem'), AGENT_CLIENT_KEY: join(pkiDir, 'panel.key'),
  }
}

async function startPanel(env, database) {
  const panel = join(root, 'apps', 'web')
  background('panel', process.execPath, [join(panel, 'node_modules', 'next', 'dist', 'bin', 'next'), 'start', '-H', '127.0.0.1', '-p', String(ports.panel)],
    { cwd: panel, env: { ...process.env, NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1', ...panelEnv(env, database) } })
  await waitFor('Painel', async () => {
    try { return (await fetch(`http://127.0.0.1:${ports.panel}/api/health`)).status === 200 } catch { return false }
  }, 120)
  writeFileSync(join(state, 'panel-database'), database)
}

async function init() {
  if (existsSync(join(state, 'native.env'))) { console.log('Laboratório nativo já inicializado em .local/native.'); return }
  mkdirSync(join(state, 'logs'), { recursive: true })
  const pins = pki()
  const env = {
    PG_SUPERUSER_PASSWORD: secret(), POSTGRES_PASSWORD: secret(), POSTGRES_APP_PASSWORD: secret(),
    MARIADB_ROOT_A: secret(), MARIADB_ROOT_B: secret(), MAIL_READER_A: secret(), MAIL_READER_B: secret(),
    BETTER_AUTH_SECRET: secret(), BETTER_AUTH_URL: `http://127.0.0.1:${ports.panel}`, POSTGRID_PROVIDER_ID: providerId,
    POSTGRID_PROVIDER_NAME: 'Laboratório Papa1', POSTGRID_ADMIN_EMAIL: 'admin@postgrid.test', POSTGRID_ADMIN_PASSWORD: secret(),
    POSTGRID_MANAGER_EMAIL: 'gestor@postgrid.test', POSTGRID_MANAGER_PASSWORD: secret(),
    POSTGRID_MANAGER2_EMAIL: 'gestora@postgrid.test', POSTGRID_MANAGER2_PASSWORD: secret(),
    POSTGRID_OPERATOR_EMAIL: 'operador@postgrid.test', POSTGRID_OPERATOR_PASSWORD: secret(),
    AGENT_SERVER_PIN: pins.agentA, AGENT2_SERVER_PIN: pins.agentB, AGENT_CLIENT_PIN: pins.panel,
    POSTGRID_TUNNEL_AGENT_URL: `https://${logical.b}:8443`, POSTGRID_TUNNEL_AGENT_A_URL: `https://${logical.a}:8443`,
  }
  writeFileSync(join(state, 'native.env'), Object.entries(env).map(([key, value]) => `${key}=${value}`).join('\n') + '\n', { mode: 0o600 })

  // PostgreSQL 18 dedicated to Postgrid: SCRAM, loopback only, separate owner and runtime roles.
  const pwfile = join(state, 'pg-superuser.pw')
  writeFileSync(pwfile, env.PG_SUPERUSER_PASSWORD, { mode: 0o600 })
  try {
    run(join(bin.pg, exe('initdb')), ['-D', join(state, 'pgdata'), '-U', 'postgres', '--auth=scram-sha-256', `--pwfile=${pwfile}`,
      '-E', 'UTF8', '--locale=C'])
  } finally { rmSync(pwfile, { force: true }) }
  await startPostgres()
  psql(env, 'postgres', `
    CREATE ROLE postgrid LOGIN NOSUPERUSER NOCREATEROLE NOCREATEDB PASSWORD '${env.POSTGRES_PASSWORD}';
    CREATE ROLE postgrid_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '${env.POSTGRES_APP_PASSWORD}';
    ${Object.values(databases).map(name => `CREATE DATABASE ${name} OWNER postgrid;`).join('\n')}
  `)
  for (const name of Object.values(databases)) {
    psql(env, name, 'REVOKE CREATE ON SCHEMA public FROM PUBLIC; ALTER SCHEMA public OWNER TO postgrid;')
  }

  // Two fictitious MariaDB 11.8.6 instances with the real Papa1 schema.
  for (const instance of ['a', 'b']) {
    const datadir = join(state, `mariadb-${instance}`)
    run(join(bin.maria, exe('mariadb-install-db')), [`--datadir=${datadir}`, `--password=${env[`MARIADB_ROOT_${instance.toUpperCase()}`]}`])
    await startMaria(instance, env)
    maria(instance, env, readFileSync(join(root, 'infrastructure', 'mariadb', '01-schema.sql'), 'utf8'))
    maria(instance, env, readFileSync(join(root, instance === 'a' ? 'infrastructure/mariadb/02-fixtures.sql' : 'infrastructure/local/mail/fixtures-b.sql'), 'utf8'))
    // The read-only credential exactly as shipped in the release package.
    const password = env[`MAIL_READER_${instance.toUpperCase()}`]
    maria(instance, env, readFileSync(join(root, 'release', 'papa1-readonly', 'sql', 'provisionar-leitor.sql'), 'utf8').replaceAll('__SENHA__', password))
    writeFileSync(join(state, `reader-${instance}.dsn`), `postgrid_reader:${password}@tcp(127.0.0.1:${instance === 'a' ? ports.mariaA : ports.mariaB})/mailserver`, { mode: 0o600 })
  }

  // Agents from this source tree: agent-b is the readonly build used for Papa1.
  const agentDir = join(root, 'agent')
  const goEnv = { ...process.env, GOTOOLCHAIN: 'local', CGO_ENABLED: '0' }
  run(bin.go, ['build', '-trimpath', '-o', join(state, exe('agent')), '.'], { cwd: agentDir, env: goEnv })
  run(bin.go, ['build', '-tags', 'readonly', '-trimpath', '-ldflags', '-X main.version=native-lab', '-o', join(state, exe('agent-readonly')), '.'], { cwd: agentDir, env: goEnv })
  console.log('Laboratório nativo inicializado. Segredos em .local/native/native.env (somente local).')
}

async function migrate(name) {
  const env = readEnv()
  await startPostgres()
  run(process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm', ['--filter', '@postgrid/database', 'migrate'], {
    cwd: root, shell: process.platform === 'win32',
    env: { ...process.env, DATABASE_URL: `postgresql://postgrid:${env.POSTGRES_PASSWORD}@127.0.0.1:${ports.pg}/${databases[name]}`, POSTGRID_INSTALL_GRANTS: '1' },
  })
  console.log(`Migrations aplicadas em ${databases[name]}.`)
}

async function bootstrap(name) {
  const env = readEnv()
  await startPostgres()
  const common = {
    DATABASE_URL: `postgresql://postgrid:${env.POSTGRES_PASSWORD}@127.0.0.1:${ports.pg}/${databases[name]}`,
    BETTER_AUTH_SECRET: env.BETTER_AUTH_SECRET, BETTER_AUTH_URL: env.BETTER_AUTH_URL, POSTGRID_PROVIDER_ID: providerId,
    POSTGRID_ADMIN_EMAIL: env.POSTGRID_ADMIN_EMAIL, POSTGRID_ADMIN_PASSWORD: env.POSTGRID_ADMIN_PASSWORD,
  }
  const demo = name === 'demo' ? {
    POSTGRID_DEMO: '1', POSTGRID_MANAGER_EMAIL: env.POSTGRID_MANAGER_EMAIL, POSTGRID_MANAGER_PASSWORD: env.POSTGRID_MANAGER_PASSWORD,
    POSTGRID_OPERATOR_EMAIL: env.POSTGRID_OPERATOR_EMAIL, POSTGRID_OPERATOR_PASSWORD: env.POSTGRID_OPERATOR_PASSWORD,
    POSTGRID_DEMO_AGENT_URL: env.POSTGRID_TUNNEL_AGENT_A_URL, AGENT_SERVER_PIN: env.AGENT_SERVER_PIN,
    POSTGRID_DEMO_AGENT2_URL: env.POSTGRID_TUNNEL_AGENT_URL, AGENT2_SERVER_PIN: env.AGENT2_SERVER_PIN,
    POSTGRID_MANAGER2_EMAIL: env.POSTGRID_MANAGER2_EMAIL, POSTGRID_MANAGER2_PASSWORD: env.POSTGRID_MANAGER2_PASSWORD,
  } : { POSTGRID_PROVIDER_NAME: env.POSTGRID_PROVIDER_NAME }
  run(process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm', ['--filter', '@postgrid/web', 'seed'], {
    cwd: root, shell: process.platform === 'win32', env: { ...process.env, ...common, ...demo },
  })
  console.log(`Inicialização concluída em ${databases[name]}.`)
}

// Recreates a panel database from scratch: drop, create, migrations, bootstrap.
async function reset(name = 'prod') {
  const env = readEnv()
  if (!databases[name] || name === 'upgrade') throw new Error('Use reset prod ou reset demo.')
  kill('panel')
  await startPostgres()
  psql(env, 'postgres', `DROP DATABASE IF EXISTS ${databases[name]} WITH (FORCE); CREATE DATABASE ${databases[name]} OWNER postgrid;`)
  psql(env, databases[name], 'REVOKE CREATE ON SCHEMA public FROM PUBLIC; ALTER SCHEMA public OWNER TO postgrid;')
  await migrate(name)
  await bootstrap(name)
}

async function up(name = 'prod') {
  const env = readEnv()
  await startPostgres()
  for (const instance of ['a', 'b']) await startMaria(instance, env)
  for (const service of ['agent-a', 'agent-b', 'tunnel-a', 'tunnel-b']) {
    if (!(await tcpReady(servicePort[service]))) {
      services[service](env)
      await waitFor(service, () => tcpReady(servicePort[service]))
    }
  }
  kill('panel')
  await startPanel(env, databases[name])
  console.log(`Painel em http://127.0.0.1:${ports.panel} usando ${databases[name]}.`)
}

async function down() {
  const env = existsSync(join(state, 'native.env')) ? readEnv() : null
  for (const name of ['panel', 'tunnel-a', 'tunnel-b', 'agent-a', 'agent-b']) kill(name)
  if (env) {
    for (const instance of ['a', 'b']) {
      spawnSync(join(bin.maria, exe('mariadb-admin')), ['--ssl=0', '-h127.0.0.1', `-P${instance === 'a' ? ports.mariaA : ports.mariaB}`, '-uroot', 'shutdown'],
        { env: { ...process.env, MYSQL_PWD: env[`MARIADB_ROOT_${instance.toUpperCase()}`] }, stdio: 'ignore' })
      kill(`mariadb-${instance}`)
    }
  }
  spawnSync(join(bin.pg, exe('pg_ctl')), ['stop', '-w', '-D', join(state, 'pgdata'), '-m', 'fast'], { stdio: 'ignore' })
  console.log('Laboratório nativo parado.')
}

const [command, argument] = process.argv.slice(2)
try {
  if (command === 'init') await init()
  else if (command === 'up') await up(argument)
  else if (command === 'reset') { await reset(argument); await up(argument) }
  else if (command === 'down') await down()
  else if (command === 'migrate') await migrate(argument ?? 'prod')
  else if (command === 'bootstrap') await bootstrap(argument ?? 'prod')
  else if (command === 'stop' && servicePort[argument]) { kill(argument); await waitFor(`${argument} parado`, async () => !(await tcpReady(servicePort[argument]))) }
  else if (command === 'start' && services[argument]) { services[argument](readEnv()); await waitFor(argument, () => tcpReady(servicePort[argument])) }
  else if (command === 'panel-env') process.stdout.write(Object.entries(panelEnv(readEnv(), databases[argument ?? 'prod'])).map(([k, v]) => `${k}=${v}`).join('\n') + '\n')
  else { console.error('Uso: native-lab.mjs init|up [prod|demo]|down|migrate <db>|bootstrap <db>|stop <svc>|start <svc>'); process.exit(2) }
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
}

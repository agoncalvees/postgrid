import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
import { readFileSync } from 'node:fs'

const [action = 'up'] = process.argv.slice(2)
const file = '.local/lab/compose.env'
const config = ['--env-file', file, '-f', 'compose.yaml', '-f', 'compose.demo.yaml', '-f', 'compose.lab.yaml']
const runtimeHint =
  'Instale OrbStack ou Docker Desktop no macOS, ou Docker Engine com o plugin Compose v2 no Debian 13. ' +
  'Consulte docs/LABORATORIO.md para o procedimento completo.'

function run(command, args) {
  const result = spawnSync(command, args, { stdio: 'inherit' })
  if (result.error?.code === 'ENOENT') {
    throw new Error(`Comando "${command}" não encontrado. ${runtimeHint}`)
  }
  if (result.error) throw new Error(`Não foi possível iniciar "${command}": ${result.error.message}`)
  if (result.status !== 0) process.exit(result.status ?? 1)
}

function verifyLocalEngine() {
  const context = spawnSync('docker', ['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}'], { encoding: 'utf-8' })
  if (context.error?.code === 'ENOENT') {
    throw new Error(`Runtime de contêiner ausente: o comando "docker" não existe neste host. ${runtimeHint}`)
  }
  if (context.status !== 0) {
    throw new Error(`Docker Engine indisponível. Inicie o OrbStack ou o Docker Desktop e confirme com "docker info". ${runtimeHint}`)
  }
  const endpoint = process.env.DOCKER_CONTEXT ? context.stdout.trim() : process.env.DOCKER_HOST || context.stdout.trim()
  if (!endpoint.startsWith('unix:///') && !endpoint.startsWith('npipe:////./pipe/')) {
    throw new Error(`O laboratório exige um socket Docker local; o contexto atual aponta para ${endpoint}. ${runtimeHint}`)
  }
  const compose = spawnSync('docker', ['compose', 'version', '--short'], { encoding: 'utf-8' })
  if (compose.status !== 0) {
    throw new Error(`O plugin Docker Compose v2 não está disponível. Atualize o OrbStack/Docker Desktop ou instale docker-compose-plugin. ${runtimeHint}`)
  }
}

function compose(...args) { run('docker', ['compose', ...config, ...args]) }

try {
  switch (action) {
    case 'up':
      verifyLocalEngine()
      run(process.execPath, [resolve('infrastructure/local/preflight-lab.mjs')])
      run('docker', ['info', '--format', '{{.OSType}}'])
      run(process.execPath, [resolve('infrastructure/local/init.mjs'), '--lab'])
      compose('build')
      compose('run', '--rm', 'migrate')
      compose('run', '--rm', 'seed')
      compose('up', '-d', '--wait', '--wait-timeout', '180')
      run(process.execPath, [resolve('infrastructure/local/lab-smoke.mjs'), file])
      break
    case 'smoke':
      run(process.execPath, [resolve('infrastructure/local/lab-smoke.mjs'), file])
      break
    case 'test':
      verifyLocalEngine()
      run(process.execPath, [`--env-file=${file}`, 'node_modules/@playwright/test/cli.js', 'test', '-c', 'playwright.lab.config.ts'])
      break
    case 'down':
      verifyLocalEngine()
      readFileSync(file)
      compose('down')
      break
    default:
      throw new Error('Use up, smoke, test ou down.')
  }
} catch (error) {
  console.error(`\n${error.message}`)
  process.exit(1)
}

import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
import { readFileSync } from 'node:fs'

const [action = 'up'] = process.argv.slice(2)
const file = '.local/lab/compose.env'
const config = ['--env-file', file, '-f', 'compose.yaml', '-f', 'compose.demo.yaml', '-f', 'compose.lab.yaml']
function run(command, args) {
  const result = spawnSync(command, args, { stdio: 'inherit' })
  if (result.error) throw new Error(`Não foi possível iniciar ${command}.`)
  if (result.status !== 0) process.exit(result.status ?? 1)
}
function verifyLocalEngine() {
  const context = spawnSync('docker', ['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}'], { encoding: 'utf-8' })
  if (context.error || context.status !== 0) throw new Error('Docker Engine local indisponível.')
  const endpoint = process.env.DOCKER_CONTEXT ? context.stdout.trim() : process.env.DOCKER_HOST || context.stdout.trim()
  if (!endpoint.startsWith('unix:///') && !endpoint.startsWith('npipe:////./pipe/')) {
    throw new Error('O laboratório requer um socket Docker local.')
  }
}

function compose(...args) { run('docker', ['compose', ...config, ...args]) }

switch (action) {
  case 'up':
    verifyLocalEngine()
    run('docker', ['info', '--format', '{{.OSType}}'])
    run(process.execPath, ['infrastructure/local/init.mjs', '--lab'])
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

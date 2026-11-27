#!/usr/bin/env node
// Pré-requisitos do laboratório de e-mail. Não instala nada: apenas informa o
// que falta, em pt-BR, e sai com código 1 quando algum item é bloqueante.
// Uso: node infrastructure/local/preflight-lab.mjs
import { execFileSync, spawnSync } from 'node:child_process'
import { statfsSync } from 'node:fs'
import { createServer } from 'node:net'
import { fileURLToPath } from 'node:url'

const local = fileURLToPath(new URL('../../.local/', import.meta.url))
const ports = [
  ['painel', 3000],
  ['roundcube A', 8080],
  ['roundcube B', 8081],
  ['SMTP submission A', 1587],
  ['IMAPS A', 1993],
  ['SMTP submission B', 2587],
  ['IMAPS B', 2993],
]
let blocking = 0

function report(level, label, detail = '') {
  const prefix = level === 'OK' ? 'OK        ' : level === 'BLOQUEIO' ? 'BLOQUEIO  ' : 'REVISAR   '
  console.log(`${prefix}${label}${detail ? `: ${detail}` : ''}`)
  if (level === 'BLOQUEIO') blocking++
}

function output(command, args) {
  try {
    return execFileSync(command, args, { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  } catch {
    return ''
  }
}

const [major, minor] = process.versions.node.split('.').map(Number)
if (major > 24 || (major === 24 && minor >= 14)) report('OK', 'Node.js', process.versions.node)
else report('BLOQUEIO', 'Node.js 24.14 ou superior', `encontrado ${process.versions.node}`)

const pnpm = output('pnpm', ['--version'])
if (pnpm === '11.10.0') report('OK', 'pnpm', pnpm)
else report('BLOQUEIO', 'pnpm 11.10.0', pnpm ? `encontrado ${pnpm}; ative a versão do projeto` : 'não encontrado; use corepack pnpm@11.10.0')

if (output('docker', ['--version'])) report('OK', 'cliente Docker', output('docker', ['--version']))
else report('BLOQUEIO', 'cliente Docker', 'instale OrbStack (macOS) ou Docker Engine (Debian 13); veja docs/LABORATORIO.md')

const info = spawnSync('docker', ['info', '--format', '{{.OSType}} {{.ServerVersion}}'], { encoding: 'utf-8' })
if (info.status === 0) report('OK', 'Docker Engine', info.stdout.trim())
else report('BLOQUEIO', 'Docker Engine em execução', 'inicie o OrbStack/Docker Desktop e confirme com `docker info`')

if (info.status === 0 && !info.stdout.startsWith('linux')) {
  report('BLOQUEIO', 'Engine Linux', `encontrado ${info.stdout.trim()}; o laboratório exige contêineres Linux`)
}

const compose = output('docker', ['compose', 'version', '--short'])
if (/^v?2\./.test(compose)) report('OK', 'Docker Compose v2', compose)
else report('BLOQUEIO', 'Docker Compose v2', compose || 'plugin compose não encontrado')

const context = output('docker', ['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}'])
if (context) {
  const endpoint = process.env.DOCKER_CONTEXT ? context : process.env.DOCKER_HOST || context
  if (endpoint.startsWith('unix:///') || endpoint.startsWith('npipe:////./pipe/')) report('OK', 'socket Docker local', endpoint)
  else report('BLOQUEIO', 'socket Docker local', `o laboratório não aceita Engine remoto (${endpoint})`)
}

const curl = output('curl', ['--version'])
const protocols = curl.split('\n').find((line) => line.startsWith('Protocols:')) ?? ''
if (curl && /\bsmtp\b/.test(protocols) && /\bimaps\b/.test(protocols)) report('OK', 'cURL com SMTP e IMAPS')
else report('BLOQUEIO', 'cURL com SMTP e IMAPS', curl ? 'recompile o cURL com suporte aos protocolos' : 'cURL não encontrado')

const opensslBin = process.env.OPENSSL_BIN || 'openssl'
const openssl = output(opensslBin, ['version'])
if (/^OpenSSL 3\./.test(openssl)) report('OK', 'OpenSSL 3', openssl)
else report('BLOQUEIO', 'OpenSSL 3', openssl ? `${openssl}; defina OPENSSL_BIN para apontar ao OpenSSL 3` : 'não encontrado; configure OPENSSL_BIN para o OpenSSL 3')

try {
  const stats = statfsSync(local)
  const freeGb = (stats.bavail * stats.bsize) / 1024 ** 3
  if (freeGb >= 8) report('OK', 'espaço livre em .local', `${freeGb.toFixed(1)} GB`)
  else report('BLOQUEIO', 'espaço livre em .local', `${freeGb.toFixed(1)} GB; o laboratório precisa de pelo menos 8 GB`)
} catch {
  report('REVISAR', 'diretório .local', 'será criado por pnpm local:init/lab:up')
}

async function portFree(port) {
  return new Promise((resolve) => {
    const server = createServer()
    server.once('error', () => resolve(false))
    server.once('listening', () => server.close(() => resolve(true)))
    server.listen(port, '127.0.0.1')
  })
}

for (const [label, port] of ports) {
  if (await portFree(port)) report('OK', `porta ${port} livre`, label)
  else report('REVISAR', `porta ${port} ocupada`, `${label}; ajuste a variável correspondente ou encerre o processo`)
}

if (blocking > 0) {
  console.error(`\n${blocking} item(ns) bloqueante(s). Consulte docs/LABORATORIO.md antes de executar o laboratório.`)
  process.exit(1)
}
console.log('\nPré-requisitos do laboratório atendidos. Próximo passo: pnpm lab:up')

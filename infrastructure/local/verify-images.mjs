#!/usr/bin/env node
// Confere, sem Docker, os manifests publicados das imagens usadas pelo projeto.
// Uso: node infrastructure/local/verify-images.mjs [imagem[:tag] ...]
// Requer Node.js 24 (fetch nativo) e acesso HTTPS a registry-1.docker.io.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const root = new URL('../..', import.meta.url).pathname
const composeFiles = ['compose.yaml', 'compose.demo.yaml', 'compose.lab.yaml', 'compose.prod.yaml']
const dockerfiles = [
  'infrastructure/agent.Dockerfile',
  'infrastructure/web.Dockerfile',
  'infrastructure/local/mail/Dockerfile',
  'infrastructure/mariadb/lab.Dockerfile',
]
const localBuild = /^postgrid-/
const pinnedPatch = /^v?\d+\.\d+\.\d+([.-][0-9A-Za-z][0-9A-Za-z.-]*)?$/

function collect() {
  const refs = new Set()
  for (const file of composeFiles) {
    const text = readFileSync(join(root, file), 'utf-8')
    for (const match of text.matchAll(/^\s*image:\s*["']?([^"'\s#]+)["']?/gm)) {
      if (!match[1].includes('${')) refs.add(match[1])
    }
  }
  for (const file of dockerfiles) {
    const text = readFileSync(join(root, file), 'utf-8')
    for (const match of text.matchAll(/^FROM\s+(?:--platform=\S+\s+)?(\S+)/gm)) {
      if (!match[1].includes('$') && match[1] !== 'scratch') refs.add(match[1])
    }
  }
  for (const arg of process.argv.slice(2)) refs.add(arg)
  return [...refs].sort()
}

function parse(ref) {
  let name = ref
  let digest = ''
  const at = name.indexOf('@')
  if (at !== -1) {
    digest = name.slice(at + 1)
    name = name.slice(0, at)
  }
  const slash = name.lastIndexOf('/')
  const colon = name.lastIndexOf(':')
  let tag = ''
  if (colon > slash) {
    tag = name.slice(colon + 1)
    name = name.slice(0, colon)
  }
  if (!name.includes('/')) name = `library/${name}`
  return { name, tag, digest }
}

async function token(repository) {
  const response = await fetch(`https://auth.docker.io/token?service=registry.docker.io&scope=repository:${repository}:pull`)
  if (!response.ok) throw new Error(`token HTTP ${response.status}`)
  return (await response.json()).token
}

async function manifest(repository, reference) {
  const bearer = await token(repository)
  const accept = [
    'application/vnd.oci.image.index.v1+json',
    'application/vnd.docker.distribution.manifest.list.v2+json',
    'application/vnd.oci.image.manifest.v1+json',
    'application/vnd.docker.distribution.manifest.v2+json',
  ].join(', ')
  const response = await fetch(`https://registry-1.docker.io/v2/${repository}/manifests/${reference}`, {
    headers: { Authorization: `Bearer ${bearer}`, Accept: accept },
  })
  if (!response.ok) throw new Error(`manifest HTTP ${response.status}`)
  return {
    body: await response.json(),
    digest: response.headers.get('docker-content-digest') ?? '',
  }
}

function platforms(body) {
  if (!Array.isArray(body.manifests)) return null
  return [...new Set(body.manifests
    .filter((entry) => entry.platform && entry.platform.os !== 'unknown')
    .map((entry) => `${entry.platform.os}/${entry.platform.architecture}${entry.platform.variant ? `/${entry.platform.variant}` : ''}`))].sort()
}

let failures = 0
const refs = collect()
if (refs.length === 0) {
  console.error('Nenhuma imagem encontrada nos compose e Dockerfiles.')
  process.exit(1)
}

for (const ref of refs) {
  if (localBuild.test(ref)) {
    console.log(`IGNORADA   ${ref} (construída localmente)`)
    continue
  }
  const { name, tag, digest } = parse(ref)
  if (!name.startsWith('library/') && name.includes('.') && !name.startsWith('docker.io/')) {
    console.log(`IGNORADA   ${ref} (registry não suportado por este verificador)`)
    continue
  }
  const reference = digest || tag || 'latest'
  try {
    const { body, digest: resolved } = await manifest(name.replace(/^docker\.io\//, ''), reference)
    const list = platforms(body)
    const fixed = Boolean(digest) || pinnedPatch.test(tag)
    const amd64 = list?.includes('linux/amd64') ?? false
    const arm64 = list?.includes('linux/arm64') || list?.includes('linux/arm64/v8')
    const status = amd64 && arm64 && fixed ? 'OK' : 'FALHA'
    if (status === 'FALHA') failures++
    console.log(`${status.padEnd(10)} ${ref}`)
    console.log(`           digest ${digest || resolved || '(ausente)'}`)
    console.log(`           plataformas ${list ? list.join(', ') : 'manifest único (sem lista multi-arquitetura)'}`)
    if (!amd64) console.log('           falta linux/amd64')
    if (!arm64) console.log('           falta linux/arm64')
    if (!fixed) console.log('           versão não fixada: use tag de patch exato ou @sha256:<digest>')
  } catch (error) {
    failures++
    console.log(`ERRO       ${ref}: ${error.message}`)
  }
}

if (failures > 0) {
  console.error(`\n${failures} imagem(ns) sem paridade AMD64/ARM64 ou sem versão fixada.`)
  process.exit(1)
}
console.log('\nTodas as imagens têm manifest linux/amd64 e linux/arm64 e versão fixada.')

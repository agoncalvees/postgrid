import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

// RC1 is frozen; every later candidate must keep the same guarantees.
const candidates = ['release/papa1-readonly', 'release/papa1-readonly-rc2'].filter(path => existsSync(path))

for (const root of candidates) {
const read = (path: string) => readFileSync(join(root, path), 'utf8')
function files(directory: string): string[] {
  return readdirSync(directory).flatMap(name => {
    const path = join(directory, name)
    return statSync(path).isDirectory() ? files(path) : [relative(root, path).replaceAll('\\', '/')]
  })
}

describe(`pacote de homologação Papa1 somente leitura (${root})`, () => {
  it('contém os artefatos exigidos', () => {
    for (const path of [
      'README.md', 'instalar.sh', 'rollback.sh', 'validar.sh', 'config/agent.env', 'systemd/postgrid-agent.service',
      'sql/provisionar-leitor.sql', 'sql/verificar-leitor.sql', 'sql/revogar-leitor.sql', 'mariadb/provisionar-leitor.sh',
      'pki/gerar-certificados.sh', 'docs/CERTIFICADOS.md', 'docs/TUNEL-SSH.md', 'docs/ROLLBACK.md',
    ]) expect(existsSync(join(root, path)), path).toBe(true)
  })

  it('não contém credenciais, chaves ou certificados', () => {
    for (const path of files(root).filter(path => !path.startsWith('bin/') && !path.endsWith('.tar.gz'))) {
      const text = read(path)
      expect(text, path).not.toMatch(/-----BEGIN [A-Z ]*(PRIVATE KEY|CERTIFICATE)-----/)
      expect(text, path).not.toMatch(/postgrid_reader:[0-9a-f]{48}@/)
      expect(text, path).not.toMatch(/\*[0-9A-F]{40}/)
    }
    expect(files(root).filter(path => /\.(pem|key|pin|dsn|pw)$/.test(path))).toEqual([])
  })

  it(root === candidates.at(-1) ? 'mantém o preflight idêntico à fonte corrigida' : 'candidato anterior confere com o próprio manifesto', () => {
    if (root !== candidates.at(-1)) {
      // Frozen candidates are compared with their own SHA256SUMS, not with today's source.
      for (const line of read('SHA256SUMS').trim().split('\n')) {
        const [hash, path] = line.split(/\s+\*?/)
        expect(createHash('sha256').update(readFileSync(join(root, path))).digest('hex'), path).toBe(hash)
      }
      return
    }
    expect(read('preflight/preflight-agent.sh')).toBe(readFileSync('infrastructure/deploy/preflight-agent.sh', 'utf8'))
    expect(read('preflight/dovecot-passdb-scheme.awk')).toBe(readFileSync('infrastructure/deploy/dovecot-passdb-scheme.awk', 'utf8'))
  })

  it('configura somente leitura em loopback, sem coleta', () => {
    const env = read('config/agent.env').split('\n').filter(line => line && !line.startsWith('#'))
    expect(env).toContain('AGENT_LISTEN=127.0.0.1:8443')
    expect(env.join('\n')).not.toMatch(/MAIL_WRITE_ENABLED|MAIL_WRITE_DSN_FILE|AGENT_MAIL_ROOT/)
    const unit = read('systemd/postgrid-agent.service')
    for (const line of ['User=postgrid-agent', 'NoNewPrivileges=yes', 'CapabilityBoundingSet=', 'ProtectSystem=strict',
      'InaccessiblePaths=-/var/vmail', 'IPAddressDeny=any', 'IPAddressAllow=localhost', 'SocketBindDeny=any',
      'SocketBindAllow=tcp:8443', 'MemoryDenyWriteExecute=yes']) expect(unit.split('\n')).toContain(line)
    expect(unit).not.toMatch(/mail_write|MAIL_WRITE|AGENT_MAIL_ROOT/)
  })

  it('concede SELECT somente nas colunas necessárias e nunca em password', () => {
    const sql = read('sql/provisionar-leitor.sql').split('\n').filter(line => !line.startsWith('--')).join('\n')
    expect(sql).toContain("GRANT SELECT (id, name) ON mailserver.virtual_domains TO 'postgrid_reader'@'localhost';")
    expect(sql).toContain("GRANT SELECT (id, domain_id, email, active) ON mailserver.virtual_users TO 'postgrid_reader'@'localhost';")
    expect(sql).toContain("GRANT SELECT (id, domain_id, source, destination) ON mailserver.virtual_aliases TO 'postgrid_reader'@'localhost';")
    expect(sql).not.toMatch(/password|INSERT|UPDATE|DELETE|ALL PRIVILEGES|\*\.\*|postgrid_agent/i)
    expect(read('sql/verificar-leitor.sql')).not.toMatch(/^SHOW GRANTS/m)
  })

  it('o instalador exige a build somente leitura e não inicia o serviço', () => {
    const installer = read('instalar.sh')
    expect(installer).toContain("[[ $version == *'(read-only)' ]]")
    expect(installer).toContain('sha256sum --check --strict --quiet SHA256SUMS')
    expect(installer).not.toMatch(/systemctl (start|enable|restart)/)
    expect(installer).not.toMatch(/apt(-get)? install|docker|postgres/i)
  })
})
}

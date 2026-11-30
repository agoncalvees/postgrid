import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const parser = 'infrastructure/deploy/dovecot-passdb-scheme.awk'
const preflight = readFileSync('infrastructure/deploy/preflight-agent.sh', 'utf8')
const awk = spawnSync('awk', ['BEGIN { exit 0 }'], { encoding: 'utf8' }).status === 0

function schemes(doveconf: string) {
  const run = spawnSync('awk', ['-f', parser], { input: doveconf, encoding: 'utf8' })
  expect(run.status, run.stderr).toBe(0)
  return run.stdout.trim().split('\n').filter(Boolean)
}

// Fictitious `doveconf -n` excerpts; no real connection settings.
const papa1 = `
dovecot_config_version = 2.4.1
auth_cache_size = 0
sql_driver = mysql
mysql localhost {
  dbname = mailserver
  password = # hidden, use -P to show it
}
passdb sql {
  default_password_scheme = BLF-CRYPT
  query = SELECT email AS user, password FROM virtual_users WHERE email = '%{user}' AND active = 1
}
userdb sql {
  default_password_scheme = PLAIN
  query = SELECT email AS user FROM virtual_users WHERE email = '%{user}'
}
`

describe.runIf(awk)('esquema de senha do passdb Dovecot 2.4', () => {
  it('lê o esquema configurado dentro do bloco passdb sql', () => {
    expect(schemes(papa1)).toEqual(['sql BLF-CRYPT'])
  })

  it('herda o valor global ou o padrão PLAIN quando o bloco não define', () => {
    expect(schemes('passdb_default_password_scheme = BLF-CRYPT\npassdb sql {\n  query = SELECT 1\n}\n')).toEqual(['sql BLF-CRYPT'])
    expect(schemes('passdb sql {\n  query = SELECT 1\n}\n')).toEqual(['sql PLAIN'])
  })

  it('o bloco prevalece sobre o global e ignora passdb que não são SQL', () => {
    const config = `passdb_default_password_scheme = SHA512-CRYPT
passdb primary {
  driver = sql
  default_password_scheme = blf-crypt
  fields {
    nested = value
  }
}
passdb pam {
}
passdb legacy {
  driver = sql
}
`
    expect(schemes(config)).toEqual(['primary BLF-CRYPT', 'legacy SHA512-CRYPT'])
  })

  it('não expõe consultas nem senhas', () => {
    const output = schemes(papa1).join('\n')
    expect(output).not.toMatch(/SELECT|password|mailserver/i)
  })
})

describe('preflight do schema legado real', () => {
  it('exige IDs sem sinal, tamanhos 255/320 e unicidade composta dos aliases', () => {
    expect(preflight).toContain("(TABLE_NAME = 'virtual_domains' AND DATA_TYPE = 'int')")
    expect(preflight).toContain("(TABLE_NAME IN ('virtual_users', 'virtual_aliases') AND DATA_TYPE = 'bigint')")
    expect(preflight).toContain("COLUMN_NAME = 'domain_id' AND DATA_TYPE = 'int' AND COLUMN_TYPE LIKE '%unsigned%'")
    expect(preflight).toContain("COLUMN_NAME = 'email' AND DATA_TYPE = 'varchar' AND CHARACTER_MAXIMUM_LENGTH = 320")
    expect(preflight).toContain("SUM(SEQ_IN_INDEX = 2 AND COLUMN_NAME = 'destination') = 1")
    expect(preflight).not.toContain("COLUMN_TYPE NOT LIKE '%unsigned%'")
    expect(preflight).not.toContain('CHARACTER_MAXIMUM_LENGTH = 254')
  })

  it('verifica o esquema no contexto do passdb e não pelo valor global do doveconf -h', () => {
    expect(preflight).toContain('sql_passdbs_use BLF-CRYPT')
    expect(preflight).not.toContain('dovecot_value default_password_scheme')
    expect(preflight).toContain("check 'Dovecot cache de autenticação desabilitado' dovecot_value auth_cache_size 0")
  })
})

#!/usr/bin/env bash
# Builds the Papa1 read-only release package from this repository.
#
#   RC=rc2 bash infrastructure/release/build-papa1-readonly.sh build     binary, preflight, VERSAO.txt
#   RC=rc2 bash infrastructure/release/build-papa1-readonly.sh package   SHA256SUMS and the archive
#
# Run `build`, update RELATORIO-TESTES.md with the binary hash, then run `package`.
# RC selects the candidate (rc1 lives in release/papa1-readonly and is frozen).
# GO selects the Go 1.25 toolchain (default: go in PATH). PYTHON selects the archiver.
set -euo pipefail
export LC_ALL=C

rc=${RC:?Informe RC, por exemplo RC=rc2}
[[ $rc =~ ^rc[0-9]+$ ]] || { echo 'RC inválido.' >&2; exit 2; }
version=2026.11.30-papa1-readonly-$rc
root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd -P)
if [[ $rc == rc1 ]]; then package=$root/release/papa1-readonly; else package=$root/release/papa1-readonly-$rc; fi
# A published candidate is never rebuilt: its archive is the reference.
if [[ -e $root/release/postgrid-papa1-readonly-$version.tar.gz ]]; then
    echo "O candidato $version já foi publicado e não pode ser regerado." >&2; exit 1
fi
go=${GO:-go}
python=${PYTHON:-python3}
command -v "$python" >/dev/null || python=python
native() { if command -v cygpath >/dev/null; then cygpath -w "$1"; else printf '%s' "$1"; fi; }

build() {
    install -d "$package/bin" "$package/preflight"
    install -m 0755 "$root/infrastructure/deploy/preflight-agent.sh" "$package/preflight/preflight-agent.sh"
    install -m 0644 "$root/infrastructure/deploy/dovecot-passdb-scheme.awk" "$package/preflight/dovecot-passdb-scheme.awk"
    (cd "$root/agent" && CGO_ENABLED=0 GOOS=linux GOARCH=amd64 GOTOOLCHAIN=local "$go" build -tags readonly -trimpath -buildvcs=false \
        -ldflags "-s -w -buildid= -X main.version=$version" -o "$(native "$package/bin/postgrid-agent")" .)
    local source_digest go_version binary_hash
    source_digest=$(cd "$root/agent" && find . -maxdepth 1 -type f \( -name '*.go' -o -name 'go.mod' -o -name 'go.sum' \) ! -name '*_test.go' |
        sort | xargs sha256sum | sha256sum | cut -d ' ' -f 1)
    go_version=$(GOTOOLCHAIN=local "$go" env GOVERSION)
    binary_hash=$(sha256sum < "$package/bin/postgrid-agent" | cut -d ' ' -f 1)
    cat > "$package/VERSAO.txt" <<EOF
Postgrid agente · Papa1 · somente leitura
Versão: $version
Binário: bin/postgrid-agent (Linux AMD64, ELF estático, CGO_ENABLED=0)
SHA-256 do binário: $binary_hash
Build: $go_version, -tags readonly -trimpath -buildvcs=false -ldflags "-s -w -buildid= -X main.version=$version"
Digest das fontes do agente (sha256 de sha256sum dos .go não-teste, go.mod e go.sum, ordenados): $source_digest
Data de geração: $(date -u +%Y-%m-%dT%H:%M:%SZ)
Repositório: árvore local sem Git; cópia integral preservada junto ao pacote (postgrid-fonte-$version.tar.gz).
EOF
    printf 'Binário %s\nSHA-256 %s\n' "$version" "$binary_hash"
}

package() {
    [[ -s $package/bin/postgrid-agent && -s $package/VERSAO.txt && -s $package/RELATORIO-TESTES.md ]] ||
        { echo 'Execute build e escreva RELATORIO-TESTES.md antes de package.' >&2; exit 1; }
    if grep -rIl --exclude=RELATORIO-TESTES.md --exclude=README.md -E 'BEGIN [A-Z ]*PRIVATE KEY|postgrid_reader:[0-9a-f]{48}@' "$package"; then
        echo 'Material sensível encontrado no pacote.' >&2; exit 1
    fi
    (cd "$package" && find . -type f ! -name SHA256SUMS | sed 's#^\./##' | sort | xargs sha256sum | sed 's/ [*]/  /' > SHA256SUMS)
    local archive=$root/release/postgrid-papa1-readonly-$version.tar.gz
    "$python" - "$(native "$package")" "$(native "$archive")" "postgrid-papa1-readonly-$version" <<'PY'
import gzip, io, os, sys, tarfile
source, target, prefix = sys.argv[1:]
executable = {'bin/postgrid-agent', 'instalar.sh', 'rollback.sh', 'validar.sh', 'mariadb/provisionar-leitor.sh',
              'pki/gerar-certificados.sh', 'preflight/preflight-agent.sh'}
entries = []
for base, dirs, files in os.walk(source):
    dirs.sort()
    for name in sorted(files):
        path = os.path.join(base, name)
        entries.append(os.path.relpath(path, source).replace(os.sep, '/'))
buffer = io.BytesIO()
with tarfile.open(fileobj=buffer, mode='w', format=tarfile.PAX_FORMAT) as tar:
    directories = sorted({os.path.dirname(e) for e in entries if os.path.dirname(e)})
    for directory in [''] + directories:
        info = tarfile.TarInfo(prefix + ('/' + directory if directory else ''))
        info.type, info.mode, info.mtime, info.uid, info.gid, info.uname, info.gname = tarfile.DIRTYPE, 0o755, 1795996800, 0, 0, 'root', 'root'
        tar.addfile(info)
    for entry in entries:
        data = open(os.path.join(source, entry), 'rb').read()
        if entry.endswith(('.sh', '.awk', '.sql', '.md', '.txt', '.env', '.service')) or entry == 'SHA256SUMS':
            assert b'\r\n' not in data, f'CRLF em {entry}'
        info = tarfile.TarInfo(f'{prefix}/{entry}')
        info.size, info.mode, info.mtime, info.uid, info.gid, info.uname, info.gname = len(data), 0o755 if entry in executable else 0o644, 1795996800, 0, 0, 'root', 'root'
        tar.addfile(info, io.BytesIO(data))
with open(target, 'wb') as raw, gzip.GzipFile(filename='', fileobj=raw, mode='wb', mtime=0) as gz:
    gz.write(buffer.getvalue())
PY
    (cd "$root/release" && sha256sum "postgrid-papa1-readonly-$version.tar.gz" | sed 's/ [*]/  /' > "postgrid-papa1-readonly-$version.tar.gz.sha256")
    cat "$root/release/postgrid-papa1-readonly-$version.tar.gz.sha256"
}

case ${1:-} in
    build) build ;;
    package) package ;;
    *) echo 'Uso: build-papa1-readonly.sh build|package' >&2; exit 2 ;;
esac

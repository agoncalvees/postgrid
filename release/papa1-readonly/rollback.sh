#!/usr/bin/env bash
# Rollback of the read-only Postgrid agent on Papa1.
#
#   sudo bash rollback.sh --confirm-rollback            stop and remove the agent
#   sudo bash rollback.sh --confirm-rollback --previous restore the previous package
#
# Never touches mailserver, Postfix, Dovecot, Roundcube or the MariaDB service.
# Configuration and secrets in /etc/postgrid-agent are preserved for the record;
# README.md (Rollback) explains how to revoke the credential and erase them.
set -euo pipefail
export LC_ALL=C PATH=/usr/sbin:/usr/bin:/sbin:/bin

fail() { printf '%s\n' "$1" >&2; exit 1; }
[[ $EUID == 0 ]] || fail 'Execute com privilégios administrativos.'
[[ ${1:-} == --confirm-rollback ]] || fail 'Uso: sudo bash rollback.sh --confirm-rollback [--previous]'
mode=remove
if [[ $# == 2 && $2 == --previous ]]; then mode=previous; elif [[ $# != 1 ]]; then fail 'Argumentos inválidos.'; fi

binary=/usr/local/libexec/postgrid-agent
unit=/etc/systemd/system/postgrid-agent.service
rollback_dir=/var/lib/postgrid-agent/rollback

systemctl disable --now postgrid-agent.service 2>/dev/null || true
if systemctl is-active --quiet postgrid-agent.service; then fail 'O serviço continua ativo. Interrompa-o manualmente e repita.'; fi

if [[ $mode == previous ]]; then
    [[ -f $rollback_dir/postgrid-agent.previous && ! -L $rollback_dir/postgrid-agent.previous &&
       -f $rollback_dir/postgrid-agent.service.previous && ! -L $rollback_dir/postgrid-agent.service.previous ]] ||
        fail 'Não há pacote anterior completo em /var/lib/postgrid-agent/rollback.'
    install -o root -g root -m 0755 -- "$rollback_dir/postgrid-agent.previous" "$binary"
    install -o root -g root -m 0644 -- "$rollback_dir/postgrid-agent.service.previous" "$unit"
    systemctl daemon-reload
    printf '%s\n' 'Pacote anterior restaurado e mantido parado. Revise a configuração antes de iniciá-lo.'
else
    rm -f -- "$unit" "$binary"
    systemctl daemon-reload
    systemctl reset-failed postgrid-agent.service 2>/dev/null || true
    printf '%s\n' 'Agente parado, desabilitado e removido. Configuração e segredos preservados em /etc/postgrid-agent.'
fi
if ss -H -ltn 'sport = :8443' 2>/dev/null | grep -q .; then
    printf '%s\n' 'ATENÇÃO: ainda há um processo escutando na porta 8443. Verifique antes de encerrar a janela.'
fi
printf '%s\n' 'Confirme a continuidade de SMTP, IMAP e Roundcube conforme o README.'

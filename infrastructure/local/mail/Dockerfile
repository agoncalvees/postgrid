FROM debian:13-slim@sha256:8aa5a7bf5a1955bddbe7d74fcdd0b91ab30e74362a8b73af672b0481b35b44a0

RUN printf '#!/bin/sh\nexit 101\n' > /usr/sbin/policy-rc.d \
    && chmod 755 /usr/sbin/policy-rc.d \
    && apt-get update \
    && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
         acl postfix postfix-mysql dovecot-core dovecot-imapd dovecot-lmtpd dovecot-mysql \
    && rm -rf /var/lib/apt/lists/* /usr/sbin/policy-rc.d \
    && postfix_version="$(dpkg-query -W -f='${source:Upstream-Version}' postfix)" \
    && dovecot_version="$(dpkg-query -W -f='${source:Upstream-Version}' dovecot-core)" \
    && printf 'Postfix %s, Dovecot %s\n' "$postfix_version" "$dovecot_version" \
    && test "$postfix_version" = 3.10.13 \
    && test "${dovecot_version%%+*}" = 2.4.1 \
    && groupadd --gid 5000 vmail \
    && useradd --uid 5000 --gid vmail --home-dir /var/vmail --shell /usr/sbin/nologin vmail \
    && install -d -m 0700 -o vmail -g vmail /var/vmail

COPY infrastructure/local/mail/main.cf infrastructure/local/mail/master.cf /etc/postfix/
COPY infrastructure/local/mail/dovecot.conf /etc/dovecot/dovecot.conf
COPY --chmod=755 infrastructure/local/mail/start.sh /usr/local/bin/start-lab-mail

EXPOSE 25 587 993
ENTRYPOINT ["/usr/local/bin/start-lab-mail"]

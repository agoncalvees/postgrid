//go:build readonly

package main

import (
	"strings"
	"testing"
)

func TestReadOnlyReleaseFailsClosed(t *testing.T) {
	policy, err := releasePolicy(environment(nil))
	if err != nil || policy.listen != "127.0.0.1:8443" || policy.writes || policy.mailRoot != "" {
		t.Fatalf("default read-only policy %+v, %v", policy, err)
	}
	if policy, err = releasePolicy(environment(map[string]string{"AGENT_LISTEN": "127.0.0.1:8443", "MAIL_WRITE_ENABLED": "0"})); err != nil {
		t.Fatalf("explicit safe configuration rejected: %v", err)
	}
	for _, unsafe := range []map[string]string{
		{"MAIL_WRITE_ENABLED": "1"},
		{"MAIL_WRITE_ENABLED": "true"},
		{"MAIL_WRITE_DSN_FILE": "/etc/postgrid-agent/secrets/mail-write.dsn"},
		{"AGENT_MAIL_ROOT": "/var/vmail"},
		{"AGENT_LISTEN": ":8443"},
		{"AGENT_LISTEN": "0.0.0.0:8443"},
		{"AGENT_LISTEN": "[::1]:8443"},
		{"AGENT_LISTEN": "127.0.0.1:9443"},
		{"AGENT_LISTEN": "localhost:8443"},
	} {
		if _, err := releasePolicy(environment(unsafe)); err == nil {
			t.Fatalf("read-only release accepted %v", unsafe)
		}
	}
	if !strings.HasSuffix(versionLine(), "(read-only)") {
		t.Fatalf("version line %q", versionLine())
	}
}

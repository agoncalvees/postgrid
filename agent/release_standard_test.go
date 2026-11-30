//go:build !readonly

package main

import "testing"

func TestStandardPolicyKeepsExplicitOptIns(t *testing.T) {
	policy, err := releasePolicy(environment(nil))
	if err != nil || policy.listen != ":8443" || policy.writes || policy.mailRoot != "" {
		t.Fatalf("default policy %+v, %v", policy, err)
	}
	policy, _ = releasePolicy(environment(map[string]string{"MAIL_WRITE_ENABLED": "true"}))
	if policy.writes {
		t.Fatal("writes require the exact value 1")
	}
	policy, _ = releasePolicy(environment(map[string]string{"MAIL_WRITE_ENABLED": "1", "AGENT_LISTEN": "10.0.0.2:8443"}))
	if !policy.writes || policy.listen != "10.0.0.2:8443" {
		t.Fatalf("standard build ignored explicit opt-in: %+v", policy)
	}
}

package main

import "testing"

func TestAliasGraphStaysLocalAndRejectsCycles(t *testing.T) {
	domain := "aroeira.test"
	source := "novo@" + domain
	mailbox := "caixa@" + domain
	first := "primeiro@" + domain
	second := "segundo@" + domain
	aliasMap := map[string]string{first: second, second: mailbox}
	lookup := func(address string) (string, bool, error) { return aliasMap[address], address == mailbox, nil }
	if code, err := followAlias(source, first, domain, lookup); err != nil || code != "" {
		t.Fatal("valid chain was rejected")
	}
	aliasMap[second] = first
	if code, _ := followAlias(source, first, domain, lookup); code != "alias_cycle" {
		t.Fatal("indirect cycle was accepted")
	}
	if code, _ := followAlias(source, source, domain, lookup); code != "alias_cycle" {
		t.Fatal("direct cycle was accepted")
	}
	aliasMap[second] = "other@remote.test"
	if code, _ := followAlias(source, first, domain, lookup); code != "invalid_destination" {
		t.Fatal("destination outside the tenant and server boundary was accepted")
	}
}

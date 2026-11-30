package main

import (
	"bytes"
	"encoding/json"
	"strings"
	"testing"
)

// Fixtures follow the legacy MariaDB schema: virtual_domains.id is INT UNSIGNED
// and virtual_users.id / virtual_aliases.id are BIGINT UNSIGNED.
const (
	maxDomainID  = "4294967295"
	beyondInt32  = "4000000002"
	beyondJSSafe = "9007199254740993" // 2^53 + 1 is not representable as a float64.
	maxRowID     = "18446744073709551615"
)

func TestDomainIdentifierCoversIntUnsigned(t *testing.T) {
	for raw, want := range map[string]uint32{"1": 1, beyondInt32: 4000000002, maxDomainID: 4294967295} {
		got, err := domainID(raw)
		if err != nil || got != want {
			t.Fatalf("domainID(%q) = %d, %v", raw, got, err)
		}
	}
	for _, raw := range []string{"", "0", "01", "-1", "+1", "1.0", "4294967296", "99999999999", " 1"} {
		if _, err := domainID(raw); err == nil {
			t.Fatalf("domainID accepted %q", raw)
		}
	}
}

func TestRowIdentifierCoversBigintUnsigned(t *testing.T) {
	for raw, want := range map[string]uint64{"1": 1, beyondJSSafe: 9007199254740993, maxRowID: 18446744073709551615} {
		got, err := rowID(raw)
		if err != nil || got != want {
			t.Fatalf("rowID(%q) = %d, %v", raw, got, err)
		}
	}
	for _, raw := range []string{"", "0", "007", "-1", "18446744073709551616", "999999999999999999999", "1e3"} {
		if _, err := rowID(raw); err == nil {
			t.Fatalf("rowID accepted %q", raw)
		}
	}
}

func TestAllowlistAcceptsUnsignedDomainIdentifiers(t *testing.T) {
	scopes, err := allowedScopes("1:aroeira.test," + maxDomainID + ":oficinas.aroeira.test")
	if err != nil {
		t.Fatal(err)
	}
	if _, ok := scopes[domainScope{ID: 4294967295, Name: "oficinas.aroeira.test"}]; !ok {
		t.Fatal("maximum INT UNSIGNED scope missing")
	}
	if _, err := allowedScopes("4294967296:aroeira.test"); err == nil {
		t.Fatal("out-of-range domain identifier accepted")
	}
}

func TestPaginationCursorKeepsBigintPrecision(t *testing.T) {
	query, err := parseMailboxQuery(map[string][]string{
		"domainId": {beyondInt32}, "domainName": {"aroeira.test"}, "limit": {"100"}, "after": {beyondJSSafe},
	})
	if err != nil || query.after != 9007199254740993 || query.scope.ID != 4000000002 {
		t.Fatalf("cursor parsed as %d (scope %d): %v", query.after, query.scope.ID, err)
	}
	for _, limit := range []string{"0", "101", "0100", "1000"} {
		if _, err := parseMailboxQuery(map[string][]string{
			"domainId": {"1"}, "domainName": {"aroeira.test"}, "limit": {limit},
		}); err == nil {
			t.Fatalf("limit %q accepted", limit)
		}
	}
}

func TestRowIdentifiersSerializeAsDecimalStrings(t *testing.T) {
	next := uint64(18446744073709551615)
	page, err := json.Marshal(mailboxPage{Items: []mailbox{{ID: 9007199254740993, Email: "a@aroeira.test", Active: true}}, Next: &next})
	if err != nil {
		t.Fatal(err)
	}
	if string(page) != `{"items":[{"id":"9007199254740993","email":"a@aroeira.test","active":true}],"next":"18446744073709551615"}` {
		t.Fatalf("unexpected mailbox page %s", page)
	}
	empty, _ := json.Marshal(aliasPage{Items: []mailAlias{}})
	if string(empty) != `{"items":[],"next":null}` {
		t.Fatalf("unexpected empty alias page %s", empty)
	}
	receipt, _ := json.Marshal(writeReceipt{Operation: "x", Status: "applied", ResourceID: &next})
	if !bytes.Contains(receipt, []byte(`"resourceId":"18446744073709551615"`)) {
		t.Fatalf("receipt lost precision: %s", receipt)
	}
	rejectedReceipt, _ := json.Marshal(rejected("x", "stale_alias"))
	if !bytes.Contains(rejectedReceipt, []byte(`"resourceId":null`)) {
		t.Fatalf("rejected receipt must carry a null resource: %s", rejectedReceipt)
	}
	domains, _ := json.Marshal(agentDomain{ID: 4294967295, Name: "aroeira.test"})
	if string(domains) != `{"id":4294967295,"name":"aroeira.test"}` {
		t.Fatalf("domain identifiers stay numeric: %s", domains)
	}
}

func TestWriteRequestDecodesStringRowIdentifiers(t *testing.T) {
	decode := func(body string) (writeRequest, error) {
		reader := json.NewDecoder(strings.NewReader(body))
		reader.DisallowUnknownFields()
		var input writeRequest
		return input, reader.Decode(&input)
	}
	input, err := decode(`{"operation":"617f4247-693e-4564-94dc-cc6096d37158","domainId":4294967295,"domainName":"aroeira.test",` +
		`"action":"mailbox.suspend","mailboxId":"18446744073709551615"}`)
	if err != nil || input.MailboxID != 18446744073709551615 || input.DomainID != 4294967295 {
		t.Fatalf("decoded %+v: %v", input, err)
	}
	if target, err := input.target(); err != nil || target != maxRowID {
		t.Fatalf("target %q: %v", target, err)
	}
	for _, body := range []string{
		`{"mailboxId":9007199254740993}`,
		`{"mailboxId":"18446744073709551616"}`,
		`{"mailboxId":"-1"}`,
		`{"domainId":4294967296}`,
		`{"domainId":-1}`,
	} {
		if _, err := decode(body); err == nil {
			t.Fatalf("accepted %s", body)
		}
	}
}

func TestAliasTargetsAcceptLegacyLengthsAndWideIdentifiers(t *testing.T) {
	long := strings.Repeat("a", 300) + "@aroeira.test"
	input := writeRequest{Operation: "617f4247-693e-4564-94dc-cc6096d37158", DomainID: 4000000002, DomainName: "aroeira.test",
		Action: "alias.remove", AliasID: 18446744073709551615, PreviousSource: long, PreviousDestination: "contato@aroeira.test"}
	if target, err := input.target(); err != nil || target != maxRowID {
		t.Fatalf("legacy alias removal rejected: %q %v", target, err)
	}
	input.PreviousSource = strings.Repeat("a", 321)
	if _, err := input.target(); err == nil {
		t.Fatal("previous source longer than VARCHAR(320) accepted")
	}
}

func TestAliasChainsThroughMultipleDestinationsAreRejected(t *testing.T) {
	domain := "aroeira.test"
	lookup := func(address string) (string, bool, error) {
		switch address {
		case "lista@" + domain:
			return multipleDestinations, false, nil
		case "contato@" + domain:
			return "", true, nil
		}
		return "", false, nil
	}
	if code, err := followAlias("novo@"+domain, "lista@"+domain, domain, lookup); err != nil || code != "alias_multiple_destinations" {
		t.Fatalf("chain through a distribution list returned %q, %v", code, err)
	}
	if code, err := followAlias("novo@"+domain, "contato@"+domain, domain, lookup); err != nil || code != "" {
		t.Fatalf("direct mailbox destination returned %q, %v", code, err)
	}
	if _, ok := canonicalAddress(multipleDestinations); ok {
		t.Fatal("sentinel must never be a valid address")
	}
}

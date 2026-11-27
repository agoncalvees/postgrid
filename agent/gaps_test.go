package main

import (
	"net/http/httptest"
	"strings"
	"testing"
)

func TestWriteDisabledByDefaultRejectsBeforeReadingRequest(t *testing.T) {
	handler := writeHandler(nil, nil)
	request := httptest.NewRequest("POST", "/v1/operations", strings.NewReader("not-json"))
	response := httptest.NewRecorder()
	handler(response, request)
	if response.Code != 403 || response.Header().Get("Cache-Control") != "no-store" {
		t.Fatalf("read-only handler returned %d and cache policy %q", response.Code, response.Header().Get("Cache-Control"))
	}
}

func TestWriteTargetRejectsMalformedAndForeignAddresses(t *testing.T) {
	base := writeRequest{Operation: "617f4247-693e-4564-94dc-cc6096d37158", DomainID: 1,
		DomainName: "aroeira.test", Action: "mailbox.create", Password: "suitable-password"}
	for _, address := range []string{
		"Upper@aroeira.test", "two..dots@aroeira.test", "space here@aroeira.test",
		"a@sub.aroeira.test", "a@jatoba.test", "@aroeira.test", "a@@aroeira.test",
	} {
		input := base
		input.Email = address
		if _, err := input.target(); err == nil {
			t.Errorf("accepted invalid or out-of-scope address %q", address)
		}
	}
	for _, address := range []string{"a@aroeira.test", "a.b+c_d-e@aroeira.test"} {
		input := base
		input.Email = address
		if _, err := input.target(); err != nil {
			t.Errorf("rejected valid address %q: %v", address, err)
		}
	}
}

func TestAliasWriteRejectsCrossDomainTargets(t *testing.T) {
	input := writeRequest{Operation: "617f4247-693e-4564-94dc-cc6096d37158", DomainID: 1,
		DomainName: "aroeira.test", Action: "alias.create", Source: "novo@aroeira.test",
		Destination: "caixa@jatoba.test"}
	if _, err := input.target(); err == nil {
		t.Fatal("cross-domain alias destination accepted")
	}
}

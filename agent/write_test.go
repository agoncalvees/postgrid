package main

import (
	"strings"
	"testing"

	"golang.org/x/crypto/bcrypt"
)

func TestMailboxPasswordSchemeAndByteBounds(t *testing.T) {
	for _, password := range []string{
		strings.Repeat("x", 71),
		strings.Repeat("x", 72),
		strings.Repeat("é", 35) + "a",
		strings.Repeat("é", 35) + "!?",
	} {
		hash, err := hashMailboxPassword(password, bcrypt.MinCost)
		if err != nil || !strings.HasPrefix(hash, "{BLF-CRYPT}$2y$") {
			t.Fatal("password was not encoded with the explicit Dovecot scheme")
		}
		if bcrypt.CompareHashAndPassword([]byte(strings.TrimPrefix(hash, "{BLF-CRYPT}")), []byte(password)) != nil {
			t.Fatal("encoded password cannot be verified")
		}
	}
	for _, password := range []string{strings.Repeat("a", 73), strings.Repeat("é", 36) + "a", "x\x00y", "", string([]byte{0xff})} {
		if _, err := hashMailboxPassword(password, bcrypt.MinCost); err == nil {
			t.Fatal("invalid password accepted")
		}
	}
}

func TestValidateWriteScopeAndAction(t *testing.T) {
	input := writeRequest{Operation: "617f4247-693e-4564-94dc-cc6096d37158", DomainID: 1,
		DomainName: "aroeira.test", Action: "mailbox.create", Email: "admin@aroeira.test", Password: "Example-strong-1!"}
	if _, err := input.target(); err != nil {
		t.Fatal("valid request was rejected")
	}
	input.Email = "admin@jatoba.test"
	if _, err := input.target(); err == nil {
		t.Fatal("foreign address accepted")
	}
	input.Action, input.Email, input.MailboxID = "mailbox.delete", "", 1
	if _, err := input.target(); err == nil {
		t.Fatal("mailbox deletion accepted")
	}
}

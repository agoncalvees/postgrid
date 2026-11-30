package main

import (
	"net/http/httptest"
	"strings"
	"testing"
)

func environment(values map[string]string) func(string) string {
	return func(key string) string { return values[key] }
}

func TestWriteHandlerWithoutWriterAlwaysRefuses(t *testing.T) {
	scopes := map[domainScope]struct{}{{ID: 1, Name: "aroeira.test"}: {}}
	body := `{"operation":"617f4247-693e-4564-94dc-cc6096d37158","domainId":1,"domainName":"aroeira.test","action":"mailbox.suspend","mailboxId":"1"}`
	request := httptest.NewRequest("POST", "/v1/operations", strings.NewReader(body))
	request.Header.Set("Content-Type", "application/json")
	response := httptest.NewRecorder()
	writeHandler(nil, scopes)(response, request)
	if response.Code != 403 {
		t.Fatalf("valid operation without a writer returned %d", response.Code)
	}
}

func TestStorageWithoutMailRootIsUnavailable(t *testing.T) {
	scopes := map[domainScope]struct{}{{ID: 1, Name: "aroeira.test"}: {}}
	response := httptest.NewRecorder()
	storageHandler(nil, scopes, "", t.Context())(response,
		httptest.NewRequest("GET", "/v1/storage?domainId=1&domainName=aroeira.test", nil))
	if response.Code != 503 {
		t.Fatalf("storage without AGENT_MAIL_ROOT returned %d", response.Code)
	}
}

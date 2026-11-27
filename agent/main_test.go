package main

import (
	"net/url"
	"testing"
)

func TestParseMailboxQuery(t *testing.T) {
	valid := url.Values{"domainId": {"12"}, "domainName": {"umbra.test"}, "limit": {"25"}, "search": {"%_!"}}
	got, err := parseMailboxQuery(valid)
	if err != nil || got.scope.ID != 12 || got.limit != 25 || escapeLike(got.search) != "!%!_!!" {
		t.Fatal("valid query rejected or literal search mis-escaped")
	}

	for _, raw := range []string{
		"domainId=12&domainId=13&domainName=umbra.test&limit=25",
		"domainId=12&domainName=../umbra.test&limit=25",
		"domainId=12&domainName=umbra.test&limit=101",
		"domainId=12&domainName=umbra.test&limit=25&extra=1",
		"domainId=12&domainName=umbra.test&limit=25&search=%00",
	} {
		values, _ := url.ParseQuery(raw)
		if _, err := parseMailboxQuery(values); err == nil {
			t.Fatalf("accepted invalid query %q", raw)
		}
	}
}

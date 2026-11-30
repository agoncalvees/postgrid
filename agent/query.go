package main

import (
	"errors"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"unicode/utf8"
)

// The legacy schema uses INT UNSIGNED for virtual_domains.id and BIGINT
// UNSIGNED for mailbox and alias identifiers. Row identifiers travel as decimal
// strings in JSON because they can exceed the 2^53 integer range of JavaScript.
type domainScope struct {
	ID   uint32
	Name string
}
type mailboxQuery struct {
	scope  domainScope
	limit  int
	after  uint64
	search string
	active any
}
type mailbox struct {
	ID     uint64 `json:"id,string"`
	Email  string `json:"email"`
	Active bool   `json:"active"`
}
type mailboxPage struct {
	Items []mailbox `json:"items"`
	Next  *uint64   `json:"next,string"`
}

var domainPattern = regexp.MustCompile(`^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$`)
var domainIDPattern = regexp.MustCompile(`^[1-9][0-9]{0,9}$`)
var rowIDPattern = regexp.MustCompile(`^[1-9][0-9]{0,19}$`)
var invalidQuery = errors.New("invalid query")

// domainID accepts the canonical decimal form of a positive INT UNSIGNED.
func domainID(value string) (uint32, error) {
	if !domainIDPattern.MatchString(value) {
		return 0, invalidQuery
	}
	parsed, err := strconv.ParseUint(value, 10, 32)
	if err != nil {
		return 0, invalidQuery
	}
	return uint32(parsed), nil
}

// rowID accepts the canonical decimal form of a positive BIGINT UNSIGNED.
func rowID(value string) (uint64, error) {
	if !rowIDPattern.MatchString(value) {
		return 0, invalidQuery
	}
	parsed, err := strconv.ParseUint(value, 10, 64)
	if err != nil {
		return 0, invalidQuery
	}
	return parsed, nil
}

func smallPositive(value string, max int) (int, error) {
	if !domainIDPattern.MatchString(value) || len(value) > 3 {
		return 0, invalidQuery
	}
	parsed, err := strconv.Atoi(value)
	if err != nil || parsed > max {
		return 0, invalidQuery
	}
	return parsed, nil
}

func validDomain(name string) bool {
	return len(name) <= 253 && domainPattern.MatchString(name)
}

func parseMailboxQuery(params url.Values) (mailboxQuery, error) {
	var query mailboxQuery
	for key, values := range params {
		if len(values) != 1 {
			return query, invalidQuery
		}
		switch key {
		case "domainId", "domainName", "limit", "after", "search", "status":
		default:
			return query, invalidQuery
		}
	}
	id, err := domainID(params.Get("domainId"))
	name := params.Get("domainName")
	if err != nil || !validDomain(name) {
		return query, invalidQuery
	}
	limit, err := smallPositive(params.Get("limit"), 100)
	if err != nil {
		return query, invalidQuery
	}
	query.scope = domainScope{ID: id, Name: name}
	query.limit = limit
	if params.Has("after") {
		query.after, err = rowID(params.Get("after"))
		if err != nil {
			return query, invalidQuery
		}
	}
	if params.Has("status") {
		switch params.Get("status") {
		case "active":
			query.active = true
		case "suspended":
			query.active = false
		default:
			return query, invalidQuery
		}
	}
	query.search = params.Get("search")
	if !utf8.ValidString(query.search) || utf8.RuneCountInString(query.search) > 80 ||
		strings.ContainsFunc(query.search, func(r rune) bool { return r < 32 || r == 127 }) {
		return query, invalidQuery
	}
	return query, nil
}

var likeEscaper = strings.NewReplacer("!", "!!", "%", "!%", "_", "!_")

func escapeLike(value string) string { return likeEscaper.Replace(value) }

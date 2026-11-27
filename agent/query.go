package main

import (
	"errors"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"unicode/utf8"
)

type domainScope struct {
	ID   int32
	Name string
}
type mailboxQuery struct {
	scope  domainScope
	limit  int
	after  int32
	search string
	active any
}
type mailbox struct {
	ID     int32  `json:"id"`
	Email  string `json:"email"`
	Active bool   `json:"active"`
}
type mailboxPage struct {
	Items []mailbox `json:"items"`
	Next  *int32    `json:"next"`
}

var domainPattern = regexp.MustCompile(`^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$`)
var numberPattern = regexp.MustCompile(`^[1-9][0-9]{0,9}$`)
var invalidQuery = errors.New("invalid query")

func positiveID(value string) (int32, error) {
	if !numberPattern.MatchString(value) {
		return 0, invalidQuery
	}
	parsed, err := strconv.ParseInt(value, 10, 32)
	return int32(parsed), err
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
	id, err := positiveID(params.Get("domainId"))
	name := params.Get("domainName")
	if err != nil || !validDomain(name) {
		return query, invalidQuery
	}
	limit, err := positiveID(params.Get("limit"))
	if err != nil || limit > 100 {
		return query, invalidQuery
	}
	query.scope = domainScope{ID: id, Name: name}
	query.limit = int(limit)
	if params.Has("after") {
		query.after, err = positiveID(params.Get("after"))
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

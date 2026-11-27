package main

import (
	"context"
	"database/sql"
	"errors"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"
)

type mailAlias struct {
	ID          int32  `json:"id"`
	Source      string `json:"source"`
	Destination string `json:"destination"`
}
type aliasPage struct {
	Items []mailAlias `json:"items"`
	Next  *int32      `json:"next"`
}

func validPreviousAlias(value string) bool {
	return len(value) > 0 && utf8.ValidString(value) && utf8.RuneCountInString(value) <= 254 &&
		!strings.ContainsFunc(value, func(r rune) bool { return r < 32 || r == 127 })
}

func (input writeRequest) aliasTarget() (string, error) {
	if input.MailboxID != 0 || input.Email != "" || input.Password != "" {
		return "", errInvalidWrite
	}
	id := strconv.Itoa(int(input.AliasID))
	previous := validPreviousAlias(input.PreviousSource) && validPreviousAlias(input.PreviousDestination)
	if input.Action == "alias.remove" {
		if previous && input.AliasID > 0 && input.Source == "" && input.Destination == "" {
			return id, nil
		}
		return "", errInvalidWrite
	}
	sourceDomain, sourceOK := canonicalAddress(input.Source)
	destinationDomain, destinationOK := canonicalAddress(input.Destination)
	if !sourceOK || !destinationOK || sourceDomain != input.DomainName || destinationDomain != input.DomainName {
		return "", errInvalidWrite
	}
	if input.Action == "alias.create" && input.AliasID == 0 && input.PreviousSource == "" && input.PreviousDestination == "" {
		return input.Source + "|" + input.Destination, nil
	}
	if input.Action == "alias.update" && input.AliasID > 0 && previous {
		return id + "|" + input.Source + "|" + input.Destination, nil
	}
	return "", errInvalidWrite
}

type aliasLookup func(string) (destination string, mailbox bool, err error)

func followAlias(source, destination, domain string, lookup aliasLookup) (string, error) {
	seen := map[string]bool{source: true}
	for range 64 {
		addressDomain, ok := canonicalAddress(destination)
		if !ok || addressDomain != domain {
			return "invalid_destination", nil
		}
		if seen[destination] {
			return "alias_cycle", nil
		}
		seen[destination] = true
		next, mailbox, err := lookup(destination)
		if err != nil {
			return "", err
		}
		if next == "" {
			if mailbox {
				return "", nil
			}
			return "invalid_destination", nil
		}
		destination = next
	}
	return "graph_limit", nil
}

func traceDestination(ctx context.Context, tx *sql.Tx, input writeRequest, address string) (string, bool, error) {
	rows, err := tx.QueryContext(ctx, "SELECT destination FROM virtual_aliases WHERE source = ? AND domain_id = ? AND id <> ? LIMIT 2",
		address, input.DomainID, input.AliasID)
	if err != nil {
		return "", false, err
	}
	var next string
	if rows.Next() {
		err = rows.Scan(&next)
		if err == nil && rows.Next() {
			next = "ambiguous"
		}
		if err == nil {
			err = rows.Err()
		}
		closeErr := rows.Close()
		if err == nil {
			err = closeErr
		}
		if next == "" {
			next = "invalid"
		}
		return next, false, err
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		return "", false, err
	}
	var mailboxID int32
	err = tx.QueryRowContext(ctx, "SELECT id FROM virtual_users WHERE email = ? AND domain_id = ? AND active = 1",
		address, input.DomainID).Scan(&mailboxID)
	if errors.Is(err, sql.ErrNoRows) {
		return "", false, nil
	}
	return "", err == nil, err
}

func mutateAlias(ctx context.Context, tx *sql.Tx, input writeRequest) (writeReceipt, error) {
	if input.AliasID > 0 {
		var old mailAlias
		err := tx.QueryRowContext(ctx, "SELECT id, source, destination FROM virtual_aliases WHERE id = ? AND domain_id = ? FOR UPDATE",
			input.AliasID, input.DomainID).Scan(&old.ID, &old.Source, &old.Destination)
		if errors.Is(err, sql.ErrNoRows) {
			return rejected(input.Operation, "alias_missing"), nil
		}
		if err != nil {
			return writeReceipt{}, err
		}
		_, domain, hasDomain := strings.Cut(old.Source, "@")
		if !hasDomain || !strings.EqualFold(domain, input.DomainName) {
			return rejected(input.Operation, "alias_missing"), nil
		}
		if old.Source != input.PreviousSource || old.Destination != input.PreviousDestination {
			return rejected(input.Operation, "stale_alias"), nil
		}
		if input.Action == "alias.remove" {
			_, err := tx.ExecContext(ctx, "DELETE FROM virtual_aliases WHERE id = ? AND domain_id = ?", input.AliasID, input.DomainID)
			if err != nil {
				return writeReceipt{}, err
			}
			return writeReceipt{Operation: input.Operation, Status: "applied", ResourceID: &input.AliasID}, nil
		}
	}

	var conflict int32
	err := tx.QueryRowContext(ctx, "SELECT id FROM virtual_users WHERE email = ?", input.Source).Scan(&conflict)
	if errors.Is(err, sql.ErrNoRows) {
		err = tx.QueryRowContext(ctx, "SELECT id FROM virtual_aliases WHERE source = ? AND id <> ? LIMIT 1",
			input.Source, input.AliasID).Scan(&conflict)
	}
	if err == nil {
		return rejected(input.Operation, "address_conflict"), nil
	}
	if !errors.Is(err, sql.ErrNoRows) {
		return writeReceipt{}, err
	}

	code, err := followAlias(input.Source, input.Destination, input.DomainName, func(address string) (string, bool, error) {
		return traceDestination(ctx, tx, input, address)
	})
	if err != nil {
		return writeReceipt{}, err
	}
	if code != "" {
		return rejected(input.Operation, code), nil
	}

	id := input.AliasID
	if input.Action == "alias.create" {
		result, err := tx.ExecContext(ctx, "INSERT INTO virtual_aliases (domain_id, source, destination) VALUES (?, ?, ?)",
			input.DomainID, input.Source, input.Destination)
		if err != nil {
			return writeReceipt{}, err
		}
		newID, err := result.LastInsertId()
		if err != nil || newID < 1 || newID > 2147483647 {
			return writeReceipt{}, errors.New("invalid alias identity")
		}
		id = int32(newID)
	} else {
		_, err := tx.ExecContext(ctx, "UPDATE virtual_aliases SET source = ?, destination = ? WHERE id = ? AND domain_id = ?",
			input.Source, input.Destination, input.AliasID, input.DomainID)
		if err != nil {
			return writeReceipt{}, err
		}
	}
	return writeReceipt{Operation: input.Operation, Status: "applied", ResourceID: &id}, nil
}

func readAliases(ctx context.Context, db *sql.DB, query mailboxQuery) (aliasPage, error) {
	page := aliasPage{Items: []mailAlias{}}
	rows, err := db.QueryContext(ctx, `
		SELECT a.id, a.source, a.destination
		FROM virtual_domains d LEFT JOIN virtual_aliases a ON a.domain_id = d.id AND a.id > ?
			AND a.source LIKE ? ESCAPE '!'
		WHERE d.id = ? AND BINARY d.name = ? ORDER BY a.id LIMIT ?
	`, query.after, "%"+escapeLike(query.search)+"%", query.scope.ID, query.scope.Name, query.limit+1)
	if err != nil {
		return page, err
	}
	defer rows.Close()
	known := false
	for rows.Next() {
		known = true
		var id sql.NullInt32
		var source, destination sql.NullString
		if err := rows.Scan(&id, &source, &destination); err != nil {
			return page, err
		}
		if id.Valid {
			page.Items = append(page.Items, mailAlias{ID: id.Int32, Source: source.String, Destination: destination.String})
		}
	}
	if err := rows.Err(); err != nil {
		return page, err
	}
	if !known {
		return page, scopeMissing
	}
	if len(page.Items) > query.limit {
		page.Items = page.Items[:query.limit]
		last := page.Items[len(page.Items)-1].ID
		page.Next = &last
	}
	return page, nil
}

func aliasHandler(db *sql.DB, allowed map[domainScope]struct{}) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		params, parseErr := url.ParseQuery(r.URL.RawQuery)
		query, err := parseMailboxQuery(params)
		if parseErr != nil || err != nil || query.active != nil {
			http.Error(w, "invalid query", http.StatusBadRequest)
			return
		}
		if _, ok := allowed[query.scope]; !ok {
			http.Error(w, "unknown scope", http.StatusNotFound)
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
		defer cancel()
		page, err := readAliases(ctx, db, query)
		if errors.Is(err, scopeMissing) {
			http.Error(w, "unknown scope", http.StatusNotFound)
			return
		}
		if err != nil {
			http.Error(w, "inventory unavailable", http.StatusServiceUnavailable)
			return
		}
		sendJSON(w, page)
	}
}

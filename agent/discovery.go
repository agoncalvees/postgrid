package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"net/http"
	"net/url"
	"sort"
	"strings"
	"time"
)

func sendJSON(w http.ResponseWriter, value any) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	_ = json.NewEncoder(w).Encode(value)
}

func parseScope(r *http.Request, extra ...string) (domainScope, bool) {
	params, err := url.ParseQuery(r.URL.RawQuery)
	if err != nil || len(params) != 2+len(extra) || len(params["domainId"]) != 1 || len(params["domainName"]) != 1 {
		return domainScope{}, false
	}
	for _, key := range extra {
		if len(params[key]) != 1 {
			return domainScope{}, false
		}
	}
	id, err := domainID(params.Get("domainId"))
	name := params.Get("domainName")
	return domainScope{ID: id, Name: name}, err == nil && validDomain(name)
}

func healthHandler(reader, writer *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
		defer cancel()
		if err := reader.PingContext(ctx); err != nil {
			http.Error(w, "database unavailable", http.StatusServiceUnavailable)
			return
		}
		var guard int
		writes := writer != nil && writer.QueryRowContext(ctx,
			"SELECT id FROM postgrid_agent.operation_guard WHERE id = 1").Scan(&guard) == nil
		sendJSON(w, struct {
			Status string `json:"status"`
			Writes bool   `json:"writes"`
		}{Status: "ok", Writes: writes})
	}
}

type agentDomain struct {
	ID   uint32 `json:"id"`
	Name string `json:"name"`
}

func discoverDomains(ctx context.Context, db *sql.DB, scopes map[domainScope]struct{}) ([]agentDomain, error) {
	if len(scopes) == 0 {
		return []agentDomain{}, nil
	}
	args := make([]any, 0, len(scopes))
	for scope := range scopes {
		args = append(args, scope.ID)
	}
	placeholders := strings.TrimRight(strings.Repeat("?,", len(args)), ",")
	rows, err := db.QueryContext(ctx, "SELECT id, name FROM virtual_domains WHERE id IN ("+placeholders+")", args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	items := []agentDomain{}
	for rows.Next() {
		var item agentDomain
		if err := rows.Scan(&item.ID, &item.Name); err != nil {
			return nil, err
		}
		if _, ok := scopes[domainScope{ID: item.ID, Name: item.Name}]; ok {
			items = append(items, item)
		}
	}
	sort.Slice(items, func(i, j int) bool { return items[i].Name < items[j].Name })
	return items, rows.Err()
}

func discoveryHandler(db *sql.DB, scopes map[domainScope]struct{}) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
		defer cancel()
		items, err := discoverDomains(ctx, db, scopes)
		if err != nil {
			http.Error(w, "inventory unavailable", http.StatusServiceUnavailable)
			return
		}
		sendJSON(w, struct {
			Items []agentDomain `json:"items"`
		}{Items: items})
	}
}

func mailboxDetailHandler(db *sql.DB, scopes map[domainScope]struct{}) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		scope, ok := parseScope(r, "mailboxId")
		id, err := rowID(r.URL.Query().Get("mailboxId"))
		if !ok || err != nil {
			http.Error(w, "invalid query", http.StatusBadRequest)
			return
		}
		if _, ok := scopes[scope]; !ok {
			http.Error(w, "unknown scope", http.StatusNotFound)
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
		defer cancel()
		var item mailbox
		err = db.QueryRowContext(ctx, `
			SELECT u.id, u.email, IFNULL(u.active = 1, FALSE)
			FROM virtual_users u JOIN virtual_domains d ON u.domain_id = d.id
			WHERE d.id = ? AND BINARY d.name = ? AND u.id = ? AND u.email IS NOT NULL
		`, scope.ID, scope.Name, id).Scan(&item.ID, &item.Email, &item.Active)
		if errors.Is(err, sql.ErrNoRows) {
			http.Error(w, "unknown mailbox", http.StatusNotFound)
			return
		}
		if err != nil {
			http.Error(w, "inventory unavailable", http.StatusServiceUnavailable)
			return
		}
		sendJSON(w, item)
	}
}

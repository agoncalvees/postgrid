package main

import (
	"context"
	"database/sql"
	"net/http"
	"os"
	"sort"
	"sync"
	"time"
)

type usage struct {
	ID        uint64 `json:"id,string"`
	Email     string `json:"email"`
	Disk      int64  `json:"diskBytes"`
	Logical   int64  `json:"logicalBytes"`
	Available bool   `json:"available"`
}

type usageSnapshot struct {
	SampledAt time.Time `json:"sampledAt"`
	Complete  bool      `json:"complete"`
	Items     []usage   `json:"items"`
}

func collectUsage(ctx context.Context, db *sql.DB, scope domainScope, root string) (usageSnapshot, error) {
	result := usageSnapshot{SampledAt: time.Now().UTC(), Complete: true, Items: []usage{}}
	rows, err := db.QueryContext(ctx, `
		SELECT u.id, u.email FROM virtual_users u JOIN virtual_domains d ON d.id=u.domain_id
		WHERE d.id=? AND BINARY d.name=? AND u.email IS NOT NULL ORDER BY u.id LIMIT 501
	`, scope.ID, scope.Name)
	if err != nil {
		return result, err
	}
	for rows.Next() {
		var item usage
		if err := rows.Scan(&item.ID, &item.Email); err != nil {
			rows.Close()
			return result, err
		}
		result.Items = append(result.Items, item)
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		return result, err
	}
	if len(result.Items) > 500 {
		result.Items = result.Items[:500]
		result.Complete = false
	}
	for index := range result.Items {
		item := &result.Items[index]
		domain, ok := canonicalAddress(item.Email)
		if ok && domain == scope.Name && ctx.Err() == nil {
			deadline, cancel := context.WithTimeout(ctx, 2*time.Second)
			item.Disk, item.Logical, item.Available = measureMaildir(deadline, root, item.Email)
			cancel()
		}
		result.Complete = result.Complete && item.Available
	}
	return result, nil
}

func storageHandler(db *sql.DB, allowed map[domainScope]struct{}, root string, ctx context.Context) http.HandlerFunc {
	var lock sync.RWMutex
	snapshots := make(map[domainScope]usageSnapshot)
	if root != "" {
		scopes := make([]domainScope, 0, len(allowed))
		for scope := range allowed {
			scopes = append(scopes, scope)
		}
		sort.Slice(scopes, func(i, j int) bool { return scopes[i].ID < scopes[j].ID })
		interval, err := time.ParseDuration(os.Getenv("AGENT_STORAGE_INTERVAL"))
		if err != nil || interval < 10*time.Second || interval > time.Hour {
			interval = 5 * time.Minute
		}
		go func() {
			cursor := 0
			for {
				cycle, finish := context.WithTimeout(ctx, 40*time.Second)
				for count := 0; count < len(scopes) && cycle.Err() == nil; count++ {
					scope := scopes[cursor]
					cursor = (cursor + 1) % len(scopes)
					deadline, cancel := context.WithTimeout(cycle, 12*time.Second)
					next, err := collectUsage(deadline, db, scope, root)
					cancel()
					if err == nil {
						lock.Lock()
						snapshots[scope] = next
						lock.Unlock()
					}
				}
				finish()
				timer := time.NewTimer(interval)
				select {
				case <-ctx.Done():
					timer.Stop()
					return
				case <-timer.C:
				}
			}
		}()
	}
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		scope, ok := parseScope(r)
		if !ok {
			http.Error(w, "invalid query", 400)
			return
		}
		if _, ok := allowed[scope]; !ok {
			http.Error(w, "unknown scope", 404)
			return
		}
		lock.RLock()
		snapshot, ok := snapshots[scope]
		lock.RUnlock()
		if !ok {
			http.Error(w, "storage unavailable", 503)
			return
		}
		sendJSON(w, snapshot)
	}
}

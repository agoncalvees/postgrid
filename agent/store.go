package main

import (
	"context"
	"database/sql"
	"errors"
)

var scopeMissing = errors.New("scope does not match legacy domain")

func readMailboxes(ctx context.Context, db *sql.DB, query mailboxQuery) (mailboxPage, error) {
	page := mailboxPage{Items: []mailbox{}}
	// A LEFT JOIN in a single statement distinguishes an empty domain from a
	// stale binding and validates both identity fields in the same snapshot.
	// A NULL active flag is reported as suspended, matching the `active = 1`
	// filters used by Postfix and Dovecot.
	rows, err := db.QueryContext(ctx, `
		SELECT u.id, u.email, IFNULL(u.active = 1, FALSE)
		FROM virtual_domains d
		LEFT JOIN virtual_users u ON u.domain_id = d.id
		  AND u.id > ?
		  AND u.email LIKE ? ESCAPE '!'
		  AND (? IS NULL OR (u.active = 1) = ?)
		WHERE d.id = ? AND BINARY d.name = ?
		ORDER BY u.id LIMIT ?
	`, query.after, "%"+escapeLike(query.search)+"%", query.active, query.active, query.scope.ID, query.scope.Name, query.limit+1)
	if err != nil {
		return page, err
	}
	defer rows.Close()
	found := false
	for rows.Next() {
		found = true
		var id sql.Null[uint64]
		var email sql.NullString
		var active sql.NullBool
		if err := rows.Scan(&id, &email, &active); err != nil {
			return page, err
		}
		if id.Valid {
			if id.V < 1 || !email.Valid || !active.Valid {
				return page, errors.New("invalid mailbox data")
			}
			page.Items = append(page.Items, mailbox{ID: id.V, Email: email.String, Active: active.Bool})
		}
	}
	if err := rows.Err(); err != nil {
		return page, err
	}
	if !found {
		return page, scopeMissing
	}
	if len(page.Items) > query.limit {
		page.Items = page.Items[:query.limit]
		last := page.Items[len(page.Items)-1].ID
		page.Next = &last
	}
	return page, nil
}

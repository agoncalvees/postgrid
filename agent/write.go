package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/go-sql-driver/mysql"
	"golang.org/x/crypto/bcrypt"
)

const passwordCost = 12

var (
	errInvalidWrite      = errors.New("invalid operation")
	errOperationConflict = errors.New("operation identifier already used")
	uuidPattern          = regexp.MustCompile(`^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$`)
	localPattern         = regexp.MustCompile(`^[a-z0-9](?:[a-z0-9._+-]{0,62}[a-z0-9])?$`)
)

// MailboxID and AliasID are BIGINT UNSIGNED in the legacy schema and travel as
// decimal JSON strings. DomainID is INT UNSIGNED and fits a JSON number.
type writeRequest struct {
	Operation           string `json:"operation"`
	DomainID            uint32 `json:"domainId"`
	DomainName          string `json:"domainName"`
	Action              string `json:"action"`
	MailboxID           uint64 `json:"mailboxId,string"`
	Email               string `json:"email"`
	Password            string `json:"password"`
	AliasID             uint64 `json:"aliasId,string"`
	Source              string `json:"source"`
	Destination         string `json:"destination"`
	PreviousSource      string `json:"previousSource"`
	PreviousDestination string `json:"previousDestination"`
}
type writeReceipt struct {
	Operation  string  `json:"operation"`
	Status     string  `json:"status"`
	Code       *string `json:"code"`
	ResourceID *uint64 `json:"resourceId,string"`
}
type storedReceipt struct {
	writeReceipt
	domainID   uint32
	domainName string
	action     string
	target     string
}

func canonicalAddress(address string) (string, bool) {
	local, domain, ok := strings.Cut(address, "@")
	return domain, ok && len(address) <= 254 && validDomain(domain) &&
		localPattern.MatchString(local) && !strings.Contains(local, "..")
}

func (input writeRequest) scope() domainScope {
	return domainScope{ID: input.DomainID, Name: input.DomainName}
}

func (input writeRequest) target() (string, error) {
	if !uuidPattern.MatchString(input.Operation) || input.DomainID < 1 || !validDomain(input.DomainName) {
		return "", errInvalidWrite
	}
	if strings.HasPrefix(input.Action, "alias.") {
		return input.aliasTarget()
	}
	if input.AliasID != 0 || input.Source != "" || input.Destination != "" || input.PreviousSource != "" || input.PreviousDestination != "" {
		return "", errInvalidWrite
	}
	switch input.Action {
	case "mailbox.create":
		domain, ok := canonicalAddress(input.Email)
		if ok && domain == input.DomainName && input.MailboxID == 0 && len(input.Password) >= 12 {
			return input.Email, nil
		}
	case "mailbox.password":
		if input.MailboxID > 0 && input.Email == "" && len(input.Password) >= 12 {
			return strconv.FormatUint(input.MailboxID, 10), nil
		}
	case "mailbox.suspend", "mailbox.reactivate":
		if input.MailboxID > 0 && input.Email == "" && input.Password == "" {
			return strconv.FormatUint(input.MailboxID, 10), nil
		}
	}
	return "", errInvalidWrite
}

func hashMailboxPassword(password string, cost int) (string, error) {
	if len(password) < 1 || len(password) > 72 || !utf8.ValidString(password) || strings.IndexByte(password, 0) != -1 {
		return "", errInvalidWrite
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(password), cost)
	if err != nil {
		return "", err
	}
	// Dovecot and libxcrypt use the corrected bcrypt $2y$ variant.
	return "{BLF-CRYPT}$2y$" + string(hash[4:]), nil
}

func readReceipt(ctx context.Context, db interface {
	QueryRowContext(context.Context, string, ...any) *sql.Row
}, operation string) (storedReceipt, error) {
	var record storedReceipt
	record.Operation = operation
	err := db.QueryRowContext(ctx, `
		SELECT domain_id, domain_name, action, target, status, code, resource_id
		FROM postgrid_agent.operation_receipt WHERE operation = ?
	`, operation).Scan(&record.domainID, &record.domainName, &record.action,
		&record.target, &record.Status, &record.Code, &record.ResourceID)
	return record, err
}

func applyOperation(ctx context.Context, db *sql.DB, input writeRequest, target, hash string) (writeReceipt, error) {
	tx, err := db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelReadCommitted})
	if err != nil {
		return writeReceipt{}, err
	}
	defer tx.Rollback()

	// This row serializes the cooperating writers across agent processes. The
	// mailbox change and its durable receipt commit in the same transaction.
	var guard int
	if err := tx.QueryRowContext(ctx, "SELECT id FROM postgrid_agent.operation_guard WHERE id = 1 FOR UPDATE").Scan(&guard); err != nil {
		return writeReceipt{}, err
	}
	previous, err := readReceipt(ctx, tx, input.Operation)
	switch {
	case err == nil:
		if previous.domainID != input.DomainID || previous.domainName != input.DomainName ||
			previous.action != input.Action || previous.target != target {
			return writeReceipt{}, errOperationConflict
		}
		return previous.writeReceipt, nil
	case !errors.Is(err, sql.ErrNoRows):
		return writeReceipt{}, err
	}

	var name string
	err = tx.QueryRowContext(ctx, "SELECT name FROM virtual_domains WHERE id = ? AND BINARY name = ? FOR UPDATE",
		input.DomainID, input.DomainName).Scan(&name)
	receipt := writeReceipt{Operation: input.Operation, Status: "applied"}
	switch {
	case errors.Is(err, sql.ErrNoRows):
		receipt = rejected(input.Operation, "scope_missing")
	case err != nil:
		return writeReceipt{}, err
	default:
		if strings.HasPrefix(input.Action, "alias.") {
			receipt, err = mutateAlias(ctx, tx, input)
		} else {
			receipt, err = applyMailbox(ctx, tx, input, hash)
		}
		if err != nil {
			return writeReceipt{}, err
		}
	}

	_, err = tx.ExecContext(ctx, `
		INSERT INTO postgrid_agent.operation_receipt
		(operation, domain_id, domain_name, action, target, status, code, resource_id)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)
	`, input.Operation, input.DomainID, input.DomainName, input.Action, target,
		receipt.Status, receipt.Code, receipt.ResourceID)
	if err != nil {
		return writeReceipt{}, err
	}
	if err := tx.Commit(); err != nil {
		return writeReceipt{}, err
	}
	return receipt, nil
}

func rejected(operation, code string) writeReceipt {
	return writeReceipt{Operation: operation, Status: "rejected", Code: &code}
}

func applyMailbox(ctx context.Context, tx *sql.Tx, input writeRequest, hash string) (writeReceipt, error) {
	if input.Action == "mailbox.create" {
		return insertMailbox(ctx, tx, input, hash)
	}

	var address string
	err := tx.QueryRowContext(ctx, "SELECT email FROM virtual_users WHERE id = ? AND domain_id = ? FOR UPDATE",
		input.MailboxID, input.DomainID).Scan(&address)
	if errors.Is(err, sql.ErrNoRows) {
		return rejected(input.Operation, "mailbox_missing"), nil
	}
	if err != nil {
		return writeReceipt{}, err
	}
	_, addressDomain, hasDomain := strings.Cut(address, "@")
	if !hasDomain || !strings.EqualFold(addressDomain, input.DomainName) {
		return rejected(input.Operation, "mailbox_missing"), nil
	}

	if input.Action == "mailbox.password" {
		_, err = tx.ExecContext(ctx, "UPDATE virtual_users SET password = ? WHERE id = ? AND domain_id = ?",
			hash, input.MailboxID, input.DomainID)
	} else {
		active := input.Action == "mailbox.reactivate"
		_, err = tx.ExecContext(ctx, "UPDATE virtual_users SET active = ? WHERE id = ? AND domain_id = ?",
			active, input.MailboxID, input.DomainID)
	}
	if err != nil {
		return writeReceipt{}, err
	}
	return writeReceipt{Operation: input.Operation, Status: "applied", ResourceID: &input.MailboxID}, nil
}

func insertMailbox(ctx context.Context, tx *sql.Tx, input writeRequest, hash string) (writeReceipt, error) {
	var aliasID uint64
	err := tx.QueryRowContext(ctx, "SELECT id FROM virtual_aliases WHERE source = ? LIMIT 1", input.Email).Scan(&aliasID)
	if err == nil {
		return rejected(input.Operation, "address_conflict"), nil
	}
	if !errors.Is(err, sql.ErrNoRows) {
		return writeReceipt{}, err
	}

	_, err = tx.ExecContext(ctx, "INSERT INTO virtual_users (domain_id, email, password, active) VALUES (?, ?, ?, 1)",
		input.DomainID, input.Email, hash)
	if duplicateKey(err) {
		return rejected(input.Operation, "address_conflict"), nil
	}
	if err != nil {
		return writeReceipt{}, err
	}
	// database/sql exposes LastInsertId as a signed 64-bit value. The unique
	// email identifies the new row without truncating a BIGINT UNSIGNED key.
	var resourceID uint64
	err = tx.QueryRowContext(ctx, "SELECT id FROM virtual_users WHERE email = ? AND domain_id = ?",
		input.Email, input.DomainID).Scan(&resourceID)
	if err != nil || resourceID < 1 {
		return writeReceipt{}, errors.New("invalid inserted mailbox identity")
	}
	return writeReceipt{Operation: input.Operation, Status: "applied", ResourceID: &resourceID}, nil
}

func duplicateKey(err error) bool {
	var mysqlErr *mysql.MySQLError
	return errors.As(err, &mysqlErr) && mysqlErr.Number == 1062
}

func writeHandler(writer *sql.DB, allowed map[domainScope]struct{}) http.HandlerFunc {
	hashSlots := make(chan struct{}, 4)
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		if writer == nil {
			http.Error(w, "read only", http.StatusForbidden)
			return
		}
		media, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
		if err != nil || media != "application/json" || r.URL.RawQuery != "" {
			http.Error(w, "invalid request", http.StatusBadRequest)
			return
		}
		read := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096))
		read.DisallowUnknownFields()
		var input writeRequest
		if err := read.Decode(&input); err != nil || read.Decode(new(any)) != io.EOF {
			http.Error(w, "invalid request", http.StatusBadRequest)
			return
		}
		target, err := input.target()
		if err != nil {
			http.Error(w, "invalid operation", http.StatusBadRequest)
			return
		}
		if _, ok := allowed[input.scope()]; !ok {
			http.Error(w, "unknown scope", http.StatusNotFound)
			return
		}
		var hash string
		if input.Password != "" {
			select {
			case hashSlots <- struct{}{}:
			default:
				http.Error(w, "operation unavailable", http.StatusServiceUnavailable)
				return
			}
			hash, err = hashMailboxPassword(input.Password, passwordCost)
			input.Password = ""
			<-hashSlots
			if err != nil {
				http.Error(w, "invalid password", http.StatusBadRequest)
				return
			}
		}

		ctx, cancel := context.WithTimeout(r.Context(), 4*time.Second)
		defer cancel()
		receipt, err := applyOperation(ctx, writer, input, target, hash)
		if errors.Is(err, errOperationConflict) {
			http.Error(w, "operation conflict", http.StatusConflict)
			return
		}
		if err != nil {
			http.Error(w, "operation unavailable", http.StatusServiceUnavailable)
			return
		}
		sendJSON(w, receipt)
	}
}

func receiptHandler(db *sql.DB, allowed map[domainScope]struct{}) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		operation := r.URL.Query().Get("operation")
		scope, ok := parseScope(r, "operation")
		if !ok || !uuidPattern.MatchString(operation) {
			http.Error(w, "invalid query", http.StatusBadRequest)
			return
		}
		if _, ok := allowed[scope]; !ok {
			http.Error(w, "unknown scope", http.StatusNotFound)
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
		defer cancel()
		found, err := readReceipt(ctx, db, operation)
		if errors.Is(err, sql.ErrNoRows) || err == nil && (found.domainID != scope.ID || found.domainName != scope.Name) {
			http.Error(w, "receipt unavailable", http.StatusNotFound)
			return
		}
		if err != nil {
			http.Error(w, "receipt unavailable", http.StatusServiceUnavailable)
			return
		}
		sendJSON(w, found.writeReceipt)
	}
}

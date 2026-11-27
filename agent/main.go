package main

import (
	"context"
	"crypto/sha256"
	"crypto/subtle"
	"crypto/tls"
	"crypto/x509"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"net/url"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/go-sql-driver/mysql"
)

func main() {
	if err := run(); err != nil {
		log.Fatal(err)
	}
}

func run() error {
	dsn, err := os.ReadFile(os.Getenv("MAIL_DSN_FILE"))
	if err != nil {
		return errors.New("missing MariaDB credential file")
	}
	cfg, err := mysql.ParseDSN(strings.TrimSpace(string(dsn)))
	if err != nil || cfg.DBName != "mailserver" || cfg.User == "" || cfg.User == "root" || cfg.Passwd == "" ||
		cfg.TLSConfig == "skip-verify" || cfg.TLSConfig == "preferred" || cfg.AllowFallbackToPlaintext {
		return errors.New("invalid MariaDB credentials")
	}
	cfg.Timeout = 2 * time.Second
	cfg.ReadTimeout = 3 * time.Second
	cfg.WriteTimeout = 2 * time.Second
	cfg.MultiStatements = false
	cfg.InterpolateParams = false
	connector, err := mysql.NewConnector(cfg)
	if err != nil {
		return errors.New("invalid MariaDB connection configuration")
	}
	db := sql.OpenDB(connector)
	defer db.Close()
	db.SetMaxOpenConns(8)
	db.SetMaxIdleConns(4)
	db.SetConnMaxLifetime(time.Minute)

	scopes, err := allowedScopes(os.Getenv("MAIL_DOMAIN_SCOPES"))
	if err != nil {
		return err
	}
	config, err := serverTLS()
	if err != nil {
		return err
	}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /v1/mailboxes", mailboxHandler(db, scopes))
	addr := os.Getenv("AGENT_LISTEN")
	if addr == "" {
		addr = ":8443"
	}
	srv := &http.Server{Addr: addr, Handler: mux, TLSConfig: config, ReadHeaderTimeout: 3 * time.Second,
		ReadTimeout: 5 * time.Second, WriteTimeout: 6 * time.Second, IdleTimeout: 15 * time.Second, MaxHeaderBytes: 8192}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	go func() {
		<-ctx.Done()
		deadline, cancel := context.WithTimeout(context.Background(), 6*time.Second)
		defer cancel()
		_ = srv.Shutdown(deadline)
	}()
	log.Print("agent listening with mutual TLS")
	if err := srv.ListenAndServeTLS("", ""); err != nil && !errors.Is(err, http.ErrServerClosed) {
		return errors.New("agent listener failed")
	}
	return nil
}

func allowedScopes(raw string) (map[domainScope]struct{}, error) {
	scopes := make(map[domainScope]struct{})
	ids := make(map[int32]bool)
	names := make(map[string]bool)
	for _, value := range strings.Split(raw, ",") {
		id, name, ok := strings.Cut(value, ":")
		parsed, err := positiveID(id)
		if !ok || err != nil || !validDomain(name) || ids[parsed] || names[name] {
			return nil, errors.New("invalid agent domain allowlist")
		}
		ids[parsed], names[name] = true, true
		scopes[domainScope{ID: parsed, Name: name}] = struct{}{}
	}
	return scopes, nil
}

func serverTLS() (*tls.Config, error) {
	cert, err := tls.LoadX509KeyPair(os.Getenv("AGENT_TLS_CERT"), os.Getenv("AGENT_TLS_KEY"))
	if err != nil {
		return nil, errors.New("invalid agent TLS key pair")
	}
	ca, err := os.ReadFile(os.Getenv("AGENT_TLS_CA"))
	pool := x509.NewCertPool()
	if err != nil || !pool.AppendCertsFromPEM(ca) {
		return nil, errors.New("invalid client CA")
	}
	pin, err := hex.DecodeString(os.Getenv("AGENT_CLIENT_PIN"))
	if err != nil || len(pin) != sha256.Size {
		return nil, errors.New("invalid client identity pin")
	}
	return &tls.Config{
		Certificates: []tls.Certificate{cert}, ClientCAs: pool, ClientAuth: tls.RequireAndVerifyClientCert,
		MinVersion: tls.VersionTLS13, VerifyConnection: func(state tls.ConnectionState) error {
			if len(state.PeerCertificates) == 0 {
				return errors.New("missing client identity")
			}
			actual := sha256.Sum256(state.PeerCertificates[0].Raw)
			if subtle.ConstantTimeCompare(actual[:], pin) != 1 {
				return errors.New("invalid client identity")
			}
			return nil
		},
	}, nil
}

func mailboxHandler(db *sql.DB, allowed map[domainScope]struct{}) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		params, err := url.ParseQuery(r.URL.RawQuery)
		query, parseErr := parseMailboxQuery(params)
		if err != nil || parseErr != nil {
			http.Error(w, "invalid query", http.StatusBadRequest)
			return
		}
		if _, ok := allowed[query.scope]; !ok {
			http.Error(w, "unknown scope", http.StatusNotFound)
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
		defer cancel()
		page, err := readMailboxes(ctx, db, query)
		if errors.Is(err, scopeMissing) {
			http.Error(w, "unknown scope", http.StatusNotFound)
			return
		}
		if err != nil {
			http.Error(w, "inventory unavailable", http.StatusServiceUnavailable)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(page)
	}
}

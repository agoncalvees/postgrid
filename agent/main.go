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
	"fmt"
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

func openMailDB(file string) (*sql.DB, *mysql.Config, error) {
	dsn, err := os.ReadFile(file)
	if err != nil {
		return nil, nil, errors.New("missing MariaDB credential file")
	}
	cfg, err := mysql.ParseDSN(strings.TrimSpace(string(dsn)))
	if err != nil || cfg.DBName != "mailserver" || cfg.User == "" || cfg.User == "root" || cfg.Passwd == "" ||
		cfg.TLSConfig == "skip-verify" || cfg.TLSConfig == "preferred" || cfg.AllowFallbackToPlaintext ||
		cfg.AllowAllFiles || cfg.AllowCleartextPasswords {
		return nil, nil, errors.New("invalid MariaDB credentials")
	}
	cfg.Timeout, cfg.ReadTimeout, cfg.WriteTimeout = 2*time.Second, 4*time.Second, 2*time.Second
	cfg.MultiStatements, cfg.InterpolateParams = false, false
	connector, err := mysql.NewConnector(cfg)
	if err != nil {
		return nil, nil, errors.New("invalid MariaDB connection configuration")
	}
	db := sql.OpenDB(connector)
	db.SetMaxOpenConns(8)
	db.SetMaxIdleConns(4)
	db.SetConnMaxLifetime(time.Minute)
	return db, cfg, nil
}

func run() error {
	if len(os.Args) == 2 && os.Args[1] == "--version" {
		fmt.Println(versionLine())
		return nil
	}
	if len(os.Args) > 1 {
		return errors.New("usage: postgrid-agent [--version]")
	}
	policy, err := releasePolicy(os.Getenv)
	if err != nil {
		return err
	}
	reader, readConfig, err := openMailDB(os.Getenv("MAIL_DSN_FILE"))
	if err != nil {
		return err
	}
	defer reader.Close()
	var writer *sql.DB
	if policy.writes {
		var writeConfig *mysql.Config
		writer, writeConfig, err = openMailDB(os.Getenv("MAIL_WRITE_DSN_FILE"))
		if err != nil {
			return err
		}
		defer writer.Close()
		if readConfig.User == writeConfig.User || readConfig.Addr != writeConfig.Addr || readConfig.Net != writeConfig.Net {
			return errors.New("MariaDB writer must use a separate user on the same instance")
		}
	}

	scopes, err := allowedScopes(os.Getenv("MAIL_DOMAIN_SCOPES"))
	if err != nil {
		return err
	}
	config, err := serverTLS()
	if err != nil {
		return err
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	mux := http.NewServeMux()
	mux.HandleFunc("GET /v1/storage", storageHandler(reader, scopes, policy.mailRoot, ctx))
	mux.HandleFunc("GET /v1/health", healthHandler(reader, writer))
	mux.HandleFunc("GET /v1/domains", discoveryHandler(reader, scopes))
	mux.HandleFunc("GET /v1/mailboxes", mailboxHandler(reader, scopes))
	mux.HandleFunc("GET /v1/mailbox", mailboxDetailHandler(reader, scopes))
	mux.HandleFunc("GET /v1/aliases", aliasHandler(reader, scopes))
	mux.HandleFunc("POST /v1/operations", writeHandler(writer, scopes))
	mux.HandleFunc("GET /v1/operations", receiptHandler(reader, scopes))
	srv := &http.Server{Addr: policy.listen, Handler: mux, TLSConfig: config, ReadHeaderTimeout: 3 * time.Second,
		ReadTimeout: 5 * time.Second, WriteTimeout: 9 * time.Second, IdleTimeout: 15 * time.Second, MaxHeaderBytes: 8192}

	go func() {
		<-ctx.Done()
		deadline, cancel := context.WithTimeout(context.Background(), 6*time.Second)
		defer cancel()
		_ = srv.Shutdown(deadline)
	}()
	log.Printf("%s listening on %s with mutual TLS (writes %t, storage %t)", versionLine(), policy.listen, writer != nil, policy.mailRoot != "")
	if err := srv.ListenAndServeTLS("", ""); err != nil && !errors.Is(err, http.ErrServerClosed) {
		return errors.New("agent listener failed")
	}
	return nil
}

func allowedScopes(raw string) (map[domainScope]struct{}, error) {
	scopes := make(map[domainScope]struct{})
	ids := make(map[uint32]bool)
	names := make(map[string]bool)
	entries := strings.Split(raw, ",")
	if len(entries) > 512 {
		return nil, errors.New("agent domain allowlist exceeds 512 entries")
	}
	for _, value := range entries {
		id, name, ok := strings.Cut(value, ":")
		parsed, err := domainID(id)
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

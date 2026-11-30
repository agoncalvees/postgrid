package main

import (
	"errors"
	"fmt"
)

// version is set at build time with -ldflags "-X main.version=...".
var version = "dev"

// readOnlyListen is the only address a read-only release accepts. Remote access
// happens through an SSH tunnel that terminates on the mail host itself.
const readOnlyListen = "127.0.0.1:8443"

type runtimePolicy struct {
	listen   string
	mailRoot string
	writes   bool
}

var errReadOnlyRelease = errors.New("read-only release refuses write, storage or non-loopback configuration")

// releasePolicy derives listener, storage and write settings from the
// environment. Builds tagged `readonly` fail closed: any attempt to enable
// writes, Maildir collection or another listen address stops the process
// instead of being silently ignored, whatever the panel is allowed to do.
func releasePolicy(env func(string) string) (runtimePolicy, error) {
	if !readOnlyRelease {
		listen := env("AGENT_LISTEN")
		if listen == "" {
			listen = ":8443"
		}
		return runtimePolicy{listen: listen, mailRoot: env("AGENT_MAIL_ROOT"), writes: env("MAIL_WRITE_ENABLED") == "1"}, nil
	}
	if write := env("MAIL_WRITE_ENABLED"); write != "" && write != "0" {
		return runtimePolicy{}, errReadOnlyRelease
	}
	if env("MAIL_WRITE_DSN_FILE") != "" || env("AGENT_MAIL_ROOT") != "" {
		return runtimePolicy{}, errReadOnlyRelease
	}
	if listen := env("AGENT_LISTEN"); listen != "" && listen != readOnlyListen {
		return runtimePolicy{}, errReadOnlyRelease
	}
	return runtimePolicy{listen: readOnlyListen}, nil
}

func versionLine() string {
	mode := "standard"
	if readOnlyRelease {
		mode = "read-only"
	}
	return fmt.Sprintf("postgrid-agent %s (%s)", version, mode)
}

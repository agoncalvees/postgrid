//go:build !linux

package main

import "context"

func measureMaildir(_ context.Context, _, _ string) (int64, int64, bool) {
	return 0, 0, false
}

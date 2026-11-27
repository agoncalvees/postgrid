package main

import (
	"context"
	"os"
	"path/filepath"
	"testing"
)

func TestMeasureMaildirUsesMetadataAndRejectsSymlinkDirectories(t *testing.T) {
	root := t.TempDir()
	maildir := filepath.Join(root, "aroeira.test", "caixa", "Maildir")
	if err := os.MkdirAll(filepath.Join(maildir, "new"), 0700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(maildir, "new", "message"), []byte("test fixture"), 0000); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(maildir, "index"), []byte("index fixture"), 0000); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(t.TempDir(), filepath.Join(root, "aroeira.test", "escape")); err != nil {
		t.Fatal(err)
	}

	disk, logical, ok := measureMaildir(context.Background(), root, "caixa@aroeira.test")
	if !ok || disk < logical || logical != 12 {
		t.Fatal("incorrect Maildir metadata")
	}
	if _, _, ok := measureMaildir(context.Background(), root, "escape@aroeira.test"); ok {
		t.Fatal("symlink escape accepted")
	}
	if disk, logical, ok := measureMaildir(context.Background(), root, "empty@aroeira.test"); !ok || disk != 0 || logical != 0 {
		t.Fatal("Maildir pending first delivery is not empty")
	}
}

package main

import (
	"context"
	"errors"
	"io"
	"os"
	"strings"

	"golang.org/x/sys/unix"
)

type inode struct{ dev, id uint64 }
type measurement struct {
	disk, logical int64
	remaining     int
	seen          map[inode]bool
}

func openStorageDir(parent int, name string) (int, error) {
	return unix.Openat2(parent, name, &unix.OpenHow{
		Flags:   unix.O_RDONLY | unix.O_DIRECTORY | unix.O_CLOEXEC,
		Resolve: unix.RESOLVE_BENEATH | unix.RESOLVE_NO_SYMLINKS | unix.RESOLVE_NO_XDEV,
	})
}

func measureMaildir(ctx context.Context, root, email string) (int64, int64, bool) {
	domain, valid := canonicalAddress(email)
	if !valid {
		return 0, 0, false
	}
	local, _, _ := strings.Cut(email, "@")
	anchor, err := unix.Open(root, unix.O_PATH|unix.O_NOFOLLOW|unix.O_DIRECTORY|unix.O_CLOEXEC, 0)
	if err != nil {
		return 0, 0, false
	}
	defer unix.Close(anchor)
	fd, err := openStorageDir(anchor, domain+"/"+local+"/Maildir")
	if errors.Is(err, unix.ENOENT) {
		return 0, 0, true
	}
	if err != nil {
		return 0, 0, false
	}
	counts := measurement{remaining: 100000, seen: make(map[inode]bool)}
	if !counts.walk(ctx, fd, 0, false) {
		return 0, 0, false
	}
	return counts.disk, counts.logical, true
}

func (m *measurement) walk(ctx context.Context, fd, depth int, messages bool) bool {
	file := os.NewFile(uintptr(fd), "Maildir")
	defer file.Close()
	if depth > 20 {
		return false
	}
	for {
		if ctx.Err() != nil {
			return false
		}
		names, err := file.Readdirnames(128)
		for _, name := range names {
			if ctx.Err() != nil || m.remaining == 0 {
				return false
			}
			m.remaining--
			var stat unix.Stat_t
			if unix.Fstatat(fd, name, &stat, unix.AT_SYMLINK_NOFOLLOW) != nil {
				return false
			}
			switch stat.Mode & unix.S_IFMT {
			case unix.S_IFDIR:
				child, err := openStorageDir(fd, name)
				if err != nil || !m.walk(ctx, child, depth+1, messages || name == "cur" || name == "new") {
					return false
				}
			case unix.S_IFREG:
				entry, err := unix.Openat2(fd, name, &unix.OpenHow{
					Flags:   unix.O_PATH | unix.O_NOFOLLOW | unix.O_CLOEXEC,
					Resolve: unix.RESOLVE_BENEATH | unix.RESOLVE_NO_SYMLINKS | unix.RESOLVE_NO_XDEV,
				})
				if err != nil {
					return false
				}
				err = unix.Fstat(entry, &stat)
				unix.Close(entry)
				if err != nil || stat.Mode&unix.S_IFMT != unix.S_IFREG {
					return false
				}
				key := inode{uint64(stat.Dev), stat.Ino}
				if !m.seen[key] {
					m.disk += stat.Blocks * 512
					m.seen[key] = true
				}
				if messages {
					m.logical += stat.Size
				}
			}
		}
		if err != nil {
			return errors.Is(err, io.EOF)
		}
	}
}

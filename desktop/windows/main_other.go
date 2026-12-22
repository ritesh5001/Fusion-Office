//go:build !windows

// Development harness for building and testing the Windows app on a Mac or
// Linux machine: runs the same built-in server without the window.
//
//	go run . [files...]     serves ../build/site at http://127.0.0.1:47821
//
// Open the printed address in a browser; files given on the command line are
// queued for the page as if opened from Explorer (paste bridge.js into the
// console, or evaluate it, to pick them up).
package main

import (
	"fmt"
	"log"
	"net/url"
	"os"
	"path/filepath"
)

var version = "dev"

func main() {
	siteDir := filepath.Join("..", "build", "site")
	if v := os.Getenv("FO_SITE"); v != "" {
		siteDir = v
	}
	remote, _ := url.Parse("https://www.fusionoffice.online")
	if v := os.Getenv("FO_REMOTE"); v != "" {
		if u, err := url.Parse(v); err == nil {
			remote = u
		}
	}
	s, err := NewServer(siteDir, remote)
	if err != nil {
		log.Fatal(err)
	}
	ln, err := s.Listen(47821, true)
	if err != nil {
		log.Fatal(err)
	}
	start := "/"
	if len(os.Args) > 1 {
		if p := s.Open(os.Args[1:]); p != "" {
			start = p
		}
	}
	s.OnOpen = func(p string) { log.Printf("open → %s", p) }
	fmt.Printf("Fusion Office %s on %s%s (key %s)\n", version, s.Origin(), start, s.Key)
	log.Fatal(s.Serve(ln))
}

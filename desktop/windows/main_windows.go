//go:build windows

// Fusion Office for Windows: the website's tools in a native window, offline.
//
// The window uses the Microsoft Edge WebView2 engine that ships with Windows
// 10 and 11, so the app carries no browser of its own. The page is served by
// the built-in server in server.go from the site files installed next to the
// app; only /api/* (Office conversion, AI) goes to the internet.
package main

import (
	"bytes"
	_ "embed"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"time"
	"unsafe"

	"github.com/jchv/go-webview2"
	"github.com/jchv/go-webview2/pkg/edge"
	"golang.org/x/sys/windows"
)

// version is set at build time (scripts/build-windows.sh).
var version = "dev"

//go:embed bridge.js
var bridgeJS string

const (
	preferredPort = 47821
	website       = "https://www.fusionoffice.online"
	webview2URL   = "https://go.microsoft.com/fwlink/p/?LinkId=2124703"
)

var (
	user32           = windows.NewLazySystemDLL("user32.dll")
	procMessageBox   = user32.NewProc("MessageBoxW")
	procDpiForSystem = user32.NewProc("GetDpiForSystem")
	procSetFg        = user32.NewProc("SetForegroundWindow")
	procShowWindow   = user32.NewProc("ShowWindow")
	procIsIconic     = user32.NewProc("IsIconic")
)

type instance struct {
	Port int    `json:"port"`
	Key  string `json:"key"`
}

func main() {
	files := os.Args[1:]
	dataDir := filepath.Join(os.Getenv("LOCALAPPDATA"), "Fusion Office")
	_ = os.MkdirAll(dataDir, 0o700)
	instanceFile := filepath.Join(dataDir, "instance.json")

	// A second launch (opening a file from Explorer while the app runs) hands
	// its files to the running copy and quits.
	if handOff(instanceFile, files) {
		return
	}

	exe, _ := os.Executable()
	siteDir := filepath.Join(filepath.Dir(exe), "site")
	if v := os.Getenv("FO_SITE"); v != "" {
		siteDir = v
	}
	remote, _ := url.Parse(website)
	if v := os.Getenv("FO_REMOTE"); v != "" {
		if u, err := url.Parse(v); err == nil {
			remote = u
		}
	}

	server, err := NewServer(siteDir, remote)
	if err != nil {
		fatal(err.Error())
	}
	ln, err := server.Listen(preferredPort, true)
	if err != nil {
		fatal(err.Error())
	}
	go server.Serve(ln)
	if data, err := json.Marshal(instance{server.Port, server.Key}); err == nil {
		_ = os.WriteFile(instanceFile, data, 0o600)
	}
	defer os.Remove(instanceFile)

	start := "/"
	if len(files) > 0 {
		if p := server.Open(files); p != "" {
			start = p
		}
	}

	scale := uint(96)
	if r, _, _ := procDpiForSystem.Call(); r != 0 {
		scale = uint(r)
	}
	w := webview2.NewWithOptions(webview2.WebViewOptions{
		Debug:     os.Getenv("FO_DEBUG") == "1",
		AutoFocus: true,
		DataPath:  filepath.Join(dataDir, "WebView2"),
		WindowOptions: webview2.WindowOptions{
			Title:  "Fusion Office",
			Width:  1200 * scale / 96,
			Height: 820 * scale / 96,
			IconId: 1,
			Center: true,
		},
	})
	if w == nil {
		if ask("Fusion Office needs the Microsoft Edge WebView2 Runtime, which is missing on this PC.\n\nOpen the download page now? Install it, then start Fusion Office again.") {
			openExternal(webview2URL)
		}
		os.Exit(1)
	}
	defer w.Destroy()
	w.SetSize(900*int(scale)/96, 600*int(scale)/96, webview2.HintMin)
	configure(w)

	_ = w.Bind("foExternal", func(href string) error {
		openExternal(href)
		return nil
	})
	w.Init(bridgeJS)

	hwnd := uintptr(w.Window())
	server.OnOpen = func(path string) {
		w.Dispatch(func() {
			if path != "" {
				w.Navigate(server.Origin() + path)
			}
			if r, _, _ := procIsIconic.Call(hwnd); r != 0 {
				procShowWindow.Call(hwnd, 9) // SW_RESTORE
			}
			procSetFg.Call(hwnd)
		})
	}

	w.Navigate(server.Origin() + start)
	w.Run()
}

// configure turns on what the library switches off outside debug builds:
// the right-click menu (copy, paste, spelling) matters in an office app.
// Developer tools stay off unless FO_DEBUG=1.
func configure(w webview2.WebView) {
	c := chromiumOf(w)
	if c == nil {
		return
	}
	s, err := c.GetSettings()
	if err != nil {
		return
	}
	_ = s.PutAreDefaultContextMenusEnabled(true)
	_ = s.PutIsStatusBarEnabled(false)
	if ua, err := s.GetUserAgent(); err == nil && !strings.Contains(ua, "FusionOfficeWindows") {
		_ = s.PutUserAgent(ua + " FusionOfficeWindows/" + version)
	}
}

// chromiumOf reaches the library's WebView2 wrapper, which it doesn't export.
func chromiumOf(w webview2.WebView) (c *edge.Chromium) {
	defer func() {
		if recover() != nil {
			c = nil
		}
	}()
	v := reflect.ValueOf(w)
	if v.Kind() != reflect.Ptr {
		return nil
	}
	f := v.Elem().FieldByName("browser")
	if !f.IsValid() {
		return nil
	}
	f = reflect.NewAt(f.Type(), unsafe.Pointer(f.UnsafeAddr())).Elem()
	c, _ = f.Interface().(*edge.Chromium)
	return c
}

// handOff gives files to an already running copy. It returns false when no
// copy answers, so this one starts normally.
func handOff(instanceFile string, files []string) bool {
	data, err := os.ReadFile(instanceFile)
	if err != nil {
		return false
	}
	var inst instance
	if json.Unmarshal(data, &inst) != nil || inst.Port == 0 {
		return false
	}
	abs := make([]string, 0, len(files))
	for _, f := range files {
		if a, err := filepath.Abs(f); err == nil {
			abs = append(abs, a)
		}
	}
	body, _ := json.Marshal(map[string][]string{"files": abs})
	base := fmt.Sprintf("http://127.0.0.1:%d", inst.Port)
	req, err := http.NewRequest(http.MethodPost, base+"/__fo/open", bytes.NewReader(body))
	if err != nil {
		return false
	}
	req.Host = fmt.Sprintf("127.0.0.1:%d", inst.Port)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-FO-Key", inst.Key)
	res, err := (&http.Client{Timeout: 3 * time.Second}).Do(req)
	if err != nil {
		return false
	}
	res.Body.Close()
	return res.StatusCode == http.StatusNoContent
}

// openExternal opens a web or mail link in the user's default app.
func openExternal(href string) {
	u, err := url.Parse(href)
	if err != nil {
		return
	}
	switch strings.ToLower(u.Scheme) {
	case "http", "https", "mailto", "tel":
	default:
		return
	}
	verb, _ := windows.UTF16PtrFromString("open")
	target, _ := windows.UTF16PtrFromString(u.String())
	_ = windows.ShellExecute(0, verb, target, nil, nil, windows.SW_SHOWNORMAL)
}

func messageBox(text string, flags uintptr) uintptr {
	t, _ := windows.UTF16PtrFromString(text)
	c, _ := windows.UTF16PtrFromString("Fusion Office")
	r, _, _ := procMessageBox.Call(0, uintptr(unsafe.Pointer(t)), uintptr(unsafe.Pointer(c)), flags)
	return r
}

func ask(text string) bool { return messageBox(text, 0x4|0x30) == 6 } // MB_YESNO|MB_ICONWARNING → IDYES

func fatal(text string) {
	messageBox(text, 0x10) // MB_ICONERROR
	os.Exit(1)
}

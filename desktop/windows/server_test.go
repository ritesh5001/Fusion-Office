package main

import (
	"bytes"
	"compress/gzip"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func gz(t *testing.T, s string) []byte {
	t.Helper()
	var b bytes.Buffer
	w := gzip.NewWriter(&b)
	w.Write([]byte(s))
	w.Close()
	return b.Bytes()
}

// testSite builds a tiny packed site shaped like build-site.mjs output.
func testSite(t *testing.T) string {
	t.Helper()
	dir := t.TempDir()
	write := func(rel string, data []byte) {
		p := filepath.Join(dir, filepath.FromSlash(rel))
		os.MkdirAll(filepath.Dir(p), 0o755)
		if err := os.WriteFile(p, data, 0o644); err != nil {
			t.Fatal(err)
		}
	}
	write("index.html.gz", gz(t, "<h1>home</h1>"))
	write("index.rsc.gz", gz(t, "rsc-home"))
	write("tools/merge-pdf.html.gz", gz(t, "<h1>merge</h1>"))
	write("_not-found.html.gz", gz(t, "<h1>404</h1>"))
	write("_next/static/app.js.gz", gz(t, "console.log(1)"))
	write("logo.png", []byte("PNG"))
	write("headers.json", []byte(`{"rules":[
		{"regex":"^(?:/((?!api/|tools/video-player$).*))(?:/)?$","headers":{"Content-Security-Policy":"default-src 'self'"}},
		{"regex":"^/tools/video-player(?:/)?$","headers":{"Content-Security-Policy":"media-src *"}}],
		"types":{}}`))
	write("routes.json", []byte(`{"editors":{"/write":["docx"],"/sheets":["xlsx"],"/slides":["pptx"]},"media":["mp4"]}`))
	return dir
}

func newTestServer(t *testing.T, remote string) *Server {
	t.Helper()
	u, _ := url.Parse(remote)
	s, err := NewServer(testSite(t), u)
	if err != nil {
		t.Fatal(err)
	}
	s.Port = 47821
	return s
}

func get(s *Server, target string, h map[string]string) *httptest.ResponseRecorder {
	r := httptest.NewRequest(http.MethodGet, target, nil)
	r.Host = "127.0.0.1:47821"
	for k, v := range h {
		r.Header.Set(k, v)
	}
	w := httptest.NewRecorder()
	s.ServeHTTP(w, r)
	return w
}

func gunzip(t *testing.T, b []byte) string {
	t.Helper()
	r, err := gzip.NewReader(bytes.NewReader(b))
	if err != nil {
		t.Fatal(err)
	}
	out, _ := io.ReadAll(r)
	return string(out)
}

func TestServesPagesAndPayloads(t *testing.T) {
	s := newTestServer(t, "https://example.invalid")
	w := get(s, "/", nil)
	if w.Code != 200 || w.Header().Get("Content-Encoding") != "gzip" || gunzip(t, w.Body.Bytes()) != "<h1>home</h1>" {
		t.Fatalf("home: %d %q", w.Code, w.Header())
	}
	if w.Header().Get("Content-Security-Policy") != "default-src 'self'" {
		t.Fatalf("CSP not applied: %q", w.Header().Get("Content-Security-Policy"))
	}
	if w := get(s, "/tools/merge-pdf/", nil); w.Code != 200 || gunzip(t, w.Body.Bytes()) != "<h1>merge</h1>" {
		t.Fatalf("trailing slash page: %d", w.Code)
	}
	if w := get(s, "/", map[string]string{"RSC": "1"}); w.Header().Get("Content-Type") != "text/x-component" || gunzip(t, w.Body.Bytes()) != "rsc-home" {
		t.Fatalf("rsc: %q", w.Header().Get("Content-Type"))
	}
	if w := get(s, "/?_rsc=abc", nil); gunzip(t, w.Body.Bytes()) != "rsc-home" {
		t.Fatal("rsc by query")
	}
	w = get(s, "/_next/static/app.js", nil)
	if !strings.Contains(w.Header().Get("Cache-Control"), "immutable") || !strings.HasPrefix(w.Header().Get("Content-Type"), "application/javascript") {
		t.Fatalf("static: %q", w.Header())
	}
	if w := get(s, "/logo.png", nil); w.Body.String() != "PNG" || w.Header().Get("Content-Encoding") != "" || w.Header().Get("Content-Type") != "image/png" {
		t.Fatal("plain file")
	}
}

func TestPerPageHeadersUseLookahead(t *testing.T) {
	s := newTestServer(t, "https://example.invalid")
	w := get(s, "/tools/video-player", nil)
	if w.Code != 404 { // the page isn't in this tiny site, but its headers still apply
		t.Fatalf("code %d", w.Code)
	}
	if got := w.Header().Get("Content-Security-Policy"); got != "media-src *" {
		t.Fatalf("video player CSP = %q", got)
	}
}

func TestNotFoundAndBadPaths(t *testing.T) {
	s := newTestServer(t, "https://example.invalid")
	if w := get(s, "/nope", nil); w.Code != 404 || gunzip(t, w.Body.Bytes()) != "<h1>404</h1>" {
		t.Fatalf("404: %d", w.Code)
	}
	for _, p := range []string{"/..%2f..%2fetc/passwd", "/a%5c..%5cb", "/c:%5cwindows"} {
		if w := get(s, p, nil); w.Code != 400 {
			t.Fatalf("%s: %d", p, w.Code)
		}
	}
}

func TestRejectsOtherHosts(t *testing.T) {
	s := newTestServer(t, "https://example.invalid")
	r := httptest.NewRequest(http.MethodGet, "/", nil)
	r.Host = "evil.example:47821"
	w := httptest.NewRecorder()
	s.ServeHTTP(w, r)
	if w.Code != 403 {
		t.Fatalf("code %d", w.Code)
	}
}

func TestOpenedFilesReachThePageOnce(t *testing.T) {
	s := newTestServer(t, "https://example.invalid")
	dir := t.TempDir()
	doc := filepath.Join(dir, "Report.DOCX")
	os.WriteFile(doc, []byte("0123456789"), 0o644)
	if p := s.Open([]string{doc, filepath.Join(dir, "missing.pdf"), dir}); p != "/write" {
		t.Fatalf("route %q", p)
	}
	w := get(s, "/__fo/pending", nil)
	var items []Pending
	json.Unmarshal(w.Body.Bytes(), &items)
	if len(items) != 1 || items[0].Name != "Report.DOCX" || !strings.Contains(items[0].Type, "wordprocessingml") {
		t.Fatalf("pending %s", w.Body.String())
	}
	if w := get(s, "/__fo/pending", nil); strings.TrimSpace(w.Body.String()) != "[]" {
		t.Fatalf("pending not cleared: %s", w.Body.String())
	}
	if w := get(s, items[0].URL, map[string]string{"Range": "bytes=2-4"}); w.Code != 206 || w.Body.String() != "234" {
		t.Fatalf("range: %d %q", w.Code, w.Body.String())
	}
	if w := get(s, "/__fo/file/nottoken", nil); w.Code != 404 {
		t.Fatal("unknown token served")
	}
}

func TestSecondLaunchNeedsTheKey(t *testing.T) {
	s := newTestServer(t, "https://example.invalid")
	var got string
	s.OnOpen = func(p string) { got = p }
	f := filepath.Join(t.TempDir(), "clip.mp4")
	os.WriteFile(f, []byte("x"), 0o644)
	body := `{"files":["` + strings.ReplaceAll(f, `\`, `\\`) + `"]}`
	post := func(key string) int {
		r := httptest.NewRequest(http.MethodPost, "/__fo/open", strings.NewReader(body))
		r.Host = "127.0.0.1:47821"
		r.Header.Set("X-FO-Key", key)
		w := httptest.NewRecorder()
		s.ServeHTTP(w, r)
		return w.Code
	}
	if post("wrong") != 403 || got != "" {
		t.Fatal("opened without the key")
	}
	if post(s.Key) != 204 || got != "/tools/video-player" {
		t.Fatalf("open with key: %q", got)
	}
}

func TestOfflineApiAnswer(t *testing.T) {
	s := newTestServer(t, "http://127.0.0.1:1") // nothing listens there
	w := get(s, "/api/config", nil)
	if w.Code != 503 || !strings.Contains(w.Body.String(), `"code":"offline"`) {
		t.Fatalf("%d %s", w.Code, w.Body.String())
	}
}

func TestProxyRewritesOriginAndKeepsCookies(t *testing.T) {
	var seen *http.Request
	remote := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		seen = r
		http.SetCookie(w, &http.Cookie{Name: "sid", Value: "abc", Path: "/"})
		w.Header().Set("Strict-Transport-Security", "max-age=1")
		io.WriteString(w, `{"ok":true}`)
	}))
	defer remote.Close()
	s := newTestServer(t, remote.URL)
	w := get(s, "/api/config?x=1", map[string]string{"Origin": "http://127.0.0.1:47821", "Cookie": "local=1"})
	if w.Code != 200 || w.Body.String() != `{"ok":true}` {
		t.Fatalf("%d %s", w.Code, w.Body.String())
	}
	if seen.URL.Path != "/api/config" || seen.URL.RawQuery != "x=1" || seen.Header.Get("Origin") != remote.URL || seen.Header.Get("Cookie") != "" {
		t.Fatalf("forwarded %s %q %q", seen.URL, seen.Header.Get("Origin"), seen.Header.Get("Cookie"))
	}
	if w.Header().Get("Set-Cookie") != "" || w.Header().Get("Strict-Transport-Security") != "" {
		t.Fatal("remote-only headers leaked to the page")
	}
	get(s, "/api/me", nil)
	if c, _ := seen.Cookie("sid"); c == nil || c.Value != "abc" {
		t.Fatal("cookie from the server not sent back")
	}
}

func TestRoutes(t *testing.T) {
	r := defaultRoutes()
	cases := map[string]string{
		"a.docx": "/write", "B.XLSX": "/sheets", "c.pptx": "/slides", "d.mkv": "/tools/video-player",
		"e.pdf": "/viewer?v=pdf-viewer", "f.png": "/viewer", "noext": "/viewer", `C:\x\y.odt`: "/write",
	}
	for name, want := range cases {
		if got := r.PathFor(name); got != want {
			t.Errorf("%s → %s, want %s", name, got, want)
		}
	}
}

// The real packed site, when it has been built: every page path the Mac app
// serves must resolve here too.
func TestRealSite(t *testing.T) {
	dir := filepath.Join("..", "build", "site")
	if _, err := os.Stat(filepath.Join(dir, "index.html.gz")); err != nil {
		t.Skip("no build/site; run node ../scripts/build-site.mjs")
	}
	u, _ := url.Parse("https://example.invalid")
	s, err := NewServer(dir, u)
	if err != nil {
		t.Fatal(err)
	}
	s.Port = 47821
	if len(s.rules) == 0 {
		t.Fatal("no header rules compiled")
	}
	for _, p := range []string{"/", "/tools", "/tools/merge-pdf", "/write", "/viewer", "/tools/video-player"} {
		w := get(s, p, nil)
		if w.Code != 200 || w.Header().Get("Content-Security-Policy") == "" {
			t.Errorf("%s: %d csp=%q", p, w.Code, w.Header().Get("Content-Security-Policy"))
		}
	}
	if csp := get(s, "/tools/video-player", nil).Header().Get("Content-Security-Policy"); !strings.Contains(csp, "https:") {
		t.Errorf("video player keeps the strict policy: %s", csp)
	}
}

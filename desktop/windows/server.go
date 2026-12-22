package main

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/http/cookiejar"
	"net/http/httputil"
	"net/url"
	"os"
	"path"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/dlclark/regexp2"
)

// Server is the app's built-in web server, on 127.0.0.1 only.
//
// It serves the copy of the website packed next to the app (so every tool that
// runs on the device works offline), files the user opened in Explorer, and
// forwards /api/* to the live server for the few features that need it
// (Office conversion, AI, server-side video conversion). It is the Windows
// counterpart of the Mac app's LocalServer.swift.
type Server struct {
	SiteDir string
	Remote  *url.URL
	Port    int
	// Key guards /__fo/open, which a second copy of the app uses to hand its
	// files to the running one. It is written to a file only this user can read.
	Key string
	// OnOpen is called with the site path to show after files arrive.
	OnOpen func(sitePath string)

	routes  Routes
	rules   []headerRule
	types   map[string]string
	proxy   *httputil.ReverseProxy
	mu      sync.Mutex
	opened  map[string]string
	pending []Pending
}

type headerRule struct {
	re      *regexp2.Regexp
	headers map[string]string
}

// Pending is a file waiting for the page, in the shape the website's
// handoff (client/src/lib/tools/handoff.ts) is given on the Mac.
type Pending struct {
	URL          string `json:"url"`
	Name         string `json:"name"`
	Type         string `json:"type"`
	LastModified int64  `json:"lastModified"`
}

const offlineBody = `{"error":"You're offline. This feature needs the internet; every other tool keeps working.","code":"offline"}`

// NewServer loads the packed site's header rules and routes.
func NewServer(siteDir string, remote *url.URL) (*Server, error) {
	if _, err := os.Stat(filepath.Join(siteDir, "index.html.gz")); err != nil {
		return nil, fmt.Errorf("the app's files are missing (%s): reinstall Fusion Office", siteDir)
	}
	s := &Server{SiteDir: siteDir, Remote: remote, opened: map[string]string{}, Key: randomHex(16)}
	s.routes = LoadRoutes(filepath.Join(siteDir, "routes.json"))
	s.loadHeaderRules()
	s.proxy = s.newProxy()
	return s, nil
}

// Origin is the page origin; it stays the same from launch to launch so saved
// settings and signatures (localStorage) persist.
func (s *Server) Origin() string { return fmt.Sprintf("http://127.0.0.1:%d", s.Port) }

// ErrPortTaken means the preferred port is in use, probably by a running copy.
var ErrPortTaken = errors.New("port taken")

// Listen binds to the preferred port, or the next free one if allowFallback.
func (s *Server) Listen(preferred int, allowFallback bool) (net.Listener, error) {
	last := preferred
	if allowFallback {
		last = preferred + 19
	}
	for p := preferred; p <= last; p++ {
		ln, err := net.Listen("tcp", fmt.Sprintf("127.0.0.1:%d", p))
		if err == nil {
			s.Port = p
			return ln, nil
		}
	}
	if !allowFallback {
		return nil, ErrPortTaken
	}
	return nil, errors.New("no free local port for the built-in server")
}

// Serve runs the server on ln until it is closed.
func (s *Server) Serve(ln net.Listener) error {
	srv := &http.Server{Handler: s, ReadHeaderTimeout: 30 * time.Second}
	return srv.Serve(ln)
}

func (s *Server) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	// Only this app's own page may talk to the server (blocks DNS rebinding).
	if r.Host != fmt.Sprintf("127.0.0.1:%d", s.Port) {
		http.Error(w, "Forbidden", http.StatusForbidden)
		return
	}
	p := r.URL.Path
	switch {
	case strings.HasPrefix(p, "/api/"):
		s.proxy.ServeHTTP(w, r)
	case p == "/__fo/ping":
		w.Header().Set("Cache-Control", "no-store")
		io.WriteString(w, "fusionoffice")
	case p == "/__fo/pending":
		s.servePending(w)
	case p == "/__fo/open":
		s.serveOpen(w, r)
	case strings.HasPrefix(p, "/__fo/file/"):
		s.serveOpened(w, r, strings.TrimPrefix(p, "/__fo/file/"))
	default:
		s.serveSite(w, r)
	}
}

// MARK: files opened in Explorer

// Open makes files fetchable by the page and queues them for it. It returns
// the site path they open in, or "" if none of them is a readable file.
func (s *Server) Open(paths []string) string {
	var items []Pending
	first := ""
	for _, p := range paths {
		abs, err := filepath.Abs(p)
		if err != nil {
			continue
		}
		info, err := os.Stat(abs)
		if err != nil || !info.Mode().IsRegular() {
			continue
		}
		if first == "" {
			first = abs
		}
		token := randomHex(16)
		s.mu.Lock()
		s.opened[token] = abs
		s.mu.Unlock()
		typ := Mime(abs)
		if typ == "application/octet-stream" {
			typ = ""
		}
		items = append(items, Pending{URL: "/__fo/file/" + token, Name: filepath.Base(abs), Type: typ, LastModified: info.ModTime().UnixMilli()})
	}
	if first == "" {
		return ""
	}
	s.mu.Lock()
	s.pending = items
	s.mu.Unlock()
	return s.routes.PathFor(filepath.Base(first))
}

// servePending hands queued files to the first page that asks, once.
func (s *Server) servePending(w http.ResponseWriter) {
	s.mu.Lock()
	items := s.pending
	s.pending = nil
	s.mu.Unlock()
	if items == nil {
		items = []Pending{}
	}
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	json.NewEncoder(w).Encode(items)
}

// serveOpen takes files from a second copy of the app (opened from Explorer
// while this one runs).
func (s *Server) serveOpen(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost || r.Header.Get("X-FO-Key") != s.Key {
		http.Error(w, "Forbidden", http.StatusForbidden)
		return
	}
	var body struct {
		Files []string `json:"files"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&body); err != nil {
		http.Error(w, "Bad Request", http.StatusBadRequest)
		return
	}
	route := s.Open(body.Files)
	if s.OnOpen != nil {
		s.OnOpen(route) // "" just brings the window forward
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) serveOpened(w http.ResponseWriter, r *http.Request, token string) {
	s.mu.Lock()
	file, ok := s.opened[token]
	s.mu.Unlock()
	if !ok {
		http.NotFound(w, r)
		return
	}
	f, err := os.Open(file)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	defer f.Close()
	info, err := f.Stat()
	if err != nil {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Content-Type", Mime(file))
	w.Header().Set("Cache-Control", "no-store")
	// ServeContent answers range requests, so long videos seek without loading whole.
	http.ServeContent(w, r, "", info.ModTime(), f)
}

// MARK: the packed website

func (s *Server) loadHeaderRules() {
	data, err := os.ReadFile(filepath.Join(s.SiteDir, "headers.json"))
	if err != nil {
		return
	}
	var j struct {
		Rules []struct {
			Regex   string            `json:"regex"`
			Headers map[string]string `json:"headers"`
		} `json:"rules"`
		Types map[string]string `json:"types"`
	}
	if json.Unmarshal(data, &j) != nil {
		return
	}
	for _, rule := range j.Rules {
		// The patterns come from Next.js and use lookahead, which Go's regexp lacks.
		re, err := regexp2.Compile(rule.Regex, regexp2.ECMAScript)
		if err == nil {
			s.rules = append(s.rules, headerRule{re, rule.Headers})
		}
	}
	s.types = j.Types
}

func (s *Server) applyHeaders(h http.Header, p string) {
	for _, rule := range s.rules {
		if ok, _ := rule.re.MatchString(p); ok {
			for k, v := range rule.headers {
				h.Set(k, v)
			}
		}
	}
}

type packed struct {
	body []byte
	gzip bool
}

func (s *Server) readPacked(rel string) *packed {
	plain := filepath.Join(s.SiteDir, filepath.FromSlash(strings.TrimPrefix(rel, "/")))
	if data, err := os.ReadFile(plain + ".gz"); err == nil {
		return &packed{data, true}
	}
	if info, err := os.Stat(plain); err == nil && info.Mode().IsRegular() {
		if data, err := os.ReadFile(plain); err == nil {
			return &packed{data, false}
		}
	}
	return nil
}

func (s *Server) serveSite(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		http.Error(w, "Method Not Allowed", http.StatusMethodNotAllowed)
		return
	}
	p := r.URL.Path
	if strings.Contains(p, "..") || strings.ContainsAny(p, "\x00\\:") {
		http.Error(w, "Bad Request", http.StatusBadRequest)
		return
	}
	if len(p) > 1 && strings.HasSuffix(p, "/") {
		p = strings.TrimSuffix(p, "/")
	}
	// Client-side navigation asks for the page's React payload instead of its HTML.
	wantsRSC := r.Header.Get("RSC") == "1" || strings.Contains(r.URL.RawQuery, "_rsc=")
	page := p
	if p == "/" {
		page = "/index"
	}

	type candidate struct{ file, typ string }
	var candidates []candidate
	if wantsRSC {
		candidates = append(candidates, candidate{page + ".rsc", "text/x-component"})
	} else {
		typ := s.types[p]
		if typ == "" {
			typ = Mime(p)
		}
		candidates = append(candidates, candidate{p, typ}, candidate{page + ".html", "text/html; charset=utf-8"})
	}
	for _, c := range candidates {
		if c.file == "/" {
			continue
		}
		if pk := s.readPacked(c.file); pk != nil {
			h := w.Header()
			s.applyHeaders(h, p)
			if strings.HasPrefix(p, "/_next/static/") {
				h.Set("Cache-Control", "public, max-age=31536000, immutable")
			} else {
				h.Set("Cache-Control", "no-cache")
			}
			if wantsRSC {
				h.Set("Vary", "rsc, next-router-state-tree, next-router-prefetch")
			}
			s.write(w, r, http.StatusOK, c.typ, pk)
			return
		}
	}
	missing, typ := "/_not-found.html", "text/html; charset=utf-8"
	if wantsRSC {
		missing, typ = "/_not-found.rsc", "text/x-component"
	}
	s.applyHeaders(w.Header(), p)
	pk := s.readPacked(missing)
	if pk == nil {
		pk = &packed{[]byte("Not Found"), false}
		typ = "text/plain; charset=utf-8"
	}
	s.write(w, r, http.StatusNotFound, typ, pk)
}

func (s *Server) write(w http.ResponseWriter, r *http.Request, status int, typ string, pk *packed) {
	h := w.Header()
	h.Set("Content-Type", typ)
	if pk.gzip {
		h.Set("Content-Encoding", "gzip")
		h.Set("Vary", strings.TrimPrefix(h.Get("Vary")+", Accept-Encoding", ", "))
	}
	h.Set("Content-Length", fmt.Sprint(len(pk.body)))
	w.WriteHeader(status)
	if r.Method != http.MethodHead {
		w.Write(pk.body)
	}
}

// MARK: online features

var dropResponse = []string{"Set-Cookie", "Strict-Transport-Security", "Alt-Svc", "Report-To", "Nel"}

// newProxy sends /api/* to the live server. Its cookies (sign-in) stay in the
// app's own jar rather than on the local origin.
func (s *Server) newProxy() *httputil.ReverseProxy {
	jar, _ := cookiejar.New(nil)
	remote := s.Remote
	origin := remote.Scheme + "://" + remote.Host
	return &httputil.ReverseProxy{
		Rewrite: func(pr *httputil.ProxyRequest) {
			pr.SetURL(remote)
			pr.Out.Host = remote.Host
			pr.Out.Header.Set("Origin", origin)
			pr.Out.Header.Set("Referer", origin+"/")
			pr.Out.Header.Del("Cookie")
			for _, c := range jar.Cookies(pr.Out.URL) {
				pr.Out.AddCookie(c)
			}
		},
		ModifyResponse: func(resp *http.Response) error {
			if cookies := resp.Cookies(); len(cookies) > 0 {
				jar.SetCookies(resp.Request.URL, cookies)
			}
			for _, k := range dropResponse {
				resp.Header.Del(k)
			}
			return nil
		},
		ErrorHandler: func(w http.ResponseWriter, r *http.Request, err error) {
			w.Header().Set("Content-Type", "application/json")
			w.Header().Set("Cache-Control", "no-store")
			w.WriteHeader(http.StatusServiceUnavailable)
			io.WriteString(w, offlineBody)
		},
	}
}

// MARK: helpers

func randomHex(n int) string {
	b := make([]byte, n)
	if _, err := rand.Read(b); err != nil {
		panic(err)
	}
	return hex.EncodeToString(b)
}

var mimeTypes = map[string]string{
	"html": "text/html; charset=utf-8", "htm": "text/html; charset=utf-8",
	"js": "application/javascript; charset=utf-8", "mjs": "application/javascript; charset=utf-8",
	"css": "text/css; charset=utf-8", "json": "application/json", "geojson": "application/json",
	"webmanifest": "application/manifest+json", "svg": "image/svg+xml", "png": "image/png",
	"jpg": "image/jpeg", "jpeg": "image/jpeg", "gif": "image/gif", "webp": "image/webp",
	"avif": "image/avif", "ico": "image/x-icon", "heic": "image/heic", "heif": "image/heif",
	"tif": "image/tiff", "tiff": "image/tiff", "bmp": "image/bmp",
	"woff2": "font/woff2", "woff": "font/woff", "ttf": "font/ttf", "otf": "font/otf",
	"wasm": "application/wasm", "txt": "text/plain; charset=utf-8", "log": "text/plain; charset=utf-8",
	"md": "text/markdown; charset=utf-8", "markdown": "text/markdown; charset=utf-8",
	"csv": "text/csv", "xml": "application/xml", "pdf": "application/pdf", "zip": "application/zip",
	"epub": "application/epub+zip",
	"docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
	"xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
	"pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
	"doc": "application/msword", "xls": "application/vnd.ms-excel", "ppt": "application/vnd.ms-powerpoint",
	"mp4": "video/mp4", "m4v": "video/mp4", "mov": "video/quicktime", "webm": "video/webm",
	"mkv": "video/x-matroska", "mp3": "audio/mpeg", "m4a": "audio/mp4", "wav": "audio/wav",
	"flac": "audio/flac", "ogg": "audio/ogg", "opus": "audio/ogg", "aac": "audio/aac",
}

// Mime is the content type for a file name. A fixed table, not the Windows
// registry, so every PC serves the site the same way.
func Mime(name string) string {
	ext := strings.ToLower(strings.TrimPrefix(path.Ext(strings.ReplaceAll(name, "\\", "/")), "."))
	if t, ok := mimeTypes[ext]; ok {
		return t
	}
	return "application/octet-stream"
}

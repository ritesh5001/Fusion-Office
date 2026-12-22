package main

import (
	"encoding/json"
	"os"
	"path"
	"sort"
	"strings"
)

// Routes decides which screen a file opened in Explorer goes to. The table
// comes from desktop/scripts/routes.cjs, written to site/routes.json at build
// time and shared with the Mac app.
type Routes struct {
	Editors map[string][]string `json:"editors"`
	Media   []string            `json:"media"`
}

func defaultRoutes() Routes {
	return Routes{
		Editors: map[string][]string{
			"/write":  {"docx", "doc", "odt", "rtf"},
			"/sheets": {"xlsx", "xlsm", "xls", "ods"},
			"/slides": {"pptx", "ppt", "odp"},
		},
		Media: []string{"mp4", "m4v", "mov", "webm", "mkv", "ogv", "mp3", "m4a", "wav", "flac", "ogg", "aac", "opus"},
	}
}

// LoadRoutes reads routes.json, falling back to the built-in table.
func LoadRoutes(file string) Routes {
	r := defaultRoutes()
	if data, err := os.ReadFile(file); err == nil {
		var j Routes
		if json.Unmarshal(data, &j) == nil {
			if len(j.Editors) > 0 {
				r.Editors = j.Editors
			}
			if len(j.Media) > 0 {
				r.Media = j.Media
			}
		}
	}
	return r
}

// PathFor is the site path a file opens in: Office files in their editor,
// video and audio in the player, PDFs in the PDF viewer, the rest in the viewer.
func (r Routes) PathFor(name string) string {
	ext := strings.ToLower(strings.TrimPrefix(path.Ext(strings.ReplaceAll(name, "\\", "/")), "."))
	keys := make([]string, 0, len(r.Editors))
	for k := range r.Editors {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	for _, p := range keys {
		for _, e := range r.Editors[p] {
			if e == ext {
				return p
			}
		}
	}
	for _, e := range r.Media {
		if e == ext {
			return "/tools/video-player"
		}
	}
	if ext == "pdf" {
		return "/viewer?v=pdf-viewer"
	}
	return "/viewer"
}

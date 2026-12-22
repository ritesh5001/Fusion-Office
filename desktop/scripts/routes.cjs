/**
 * Which screen of the website a file opened on the Mac goes to.
 *
 * Office files open in their editor, video and audio in the player, and
 * everything else in the viewer, which shows the file and suggests tools for
 * it. Every one of these pages picks up handed files (see the website's
 * lib/tools/handoff.ts), so the file lands in the right place without a click.
 */
"use strict";

const EDITORS = {
  "/write": ["docx", "doc", "odt", "rtf"],
  "/sheets": ["xlsx", "xlsm", "xls", "ods"],
  "/slides": ["pptx", "ppt", "odp"],
};

const MEDIA = ["mp4", "m4v", "mov", "webm", "mkv", "ogv", "mp3", "m4a", "wav", "flac", "ogg", "aac", "opus"];

/** Formats the viewer can show (a copy of the website's viewer list). */
const VIEWER = [
  "pdf",
  "jpg", "jpeg", "png", "webp", "gif", "bmp", "svg", "avif", "ico", "heic", "heif", "tif", "tiff",
  "csv", "tsv", "md", "markdown", "json", "geojson", "eml", "msg", "zip", "epub",
  "txt", "log", "xml", "yaml", "yml", "ini", "html", "htm", "srt", "vtt",
];

const extOf = (name) => {
  const m = /\.([a-z0-9]+)$/i.exec(name || "");
  return m ? m[1].toLowerCase() : "";
};

/** The site path a file opens in. Several files open where the first one goes. */
function routeFor(name) {
  const ext = extOf(name);
  for (const [path, exts] of Object.entries(EDITORS)) if (exts.includes(ext)) return path;
  if (MEDIA.includes(ext)) return "/tools/video-player";
  if (ext === "pdf") return "/viewer?v=pdf-viewer";
  return "/viewer";
}

/** Extensions listed in Finder's "Open With" menu for the app. */
const OPEN_WITH = [...new Set([...Object.values(EDITORS).flat(), ...MEDIA, ...VIEWER])];

module.exports = { routeFor, extOf, OPEN_WITH, EDITORS, MEDIA, VIEWER };

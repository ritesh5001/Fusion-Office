/**
 * File analysis on raw bytes: type detection from the first bytes ("magic
 * numbers"), hex dumps, entropy, byte-by-byte comparison, and grouping of
 * duplicate files by size and hash. Pure functions; the widgets read files.
 */

export type FileFamily = "image" | "video" | "audio" | "document" | "archive" | "code" | "font" | "executable" | "data" | "text" | "other";

export interface FileType {
  label: string;
  mime: string;
  /** Usual extensions, first is the preferred one. */
  ext: string[];
  family: FileFamily;
}

interface Sig extends FileType {
  test: (b: Uint8Array) => boolean;
}

const at = (b: Uint8Array, off: number, ...bytes: number[]) => bytes.every((v, i) => b[off + i] === v);
const ascii = (b: Uint8Array, off: number, s: string) => [...s].every((c, i) => b[off + i] === c.charCodeAt(0));

const SIGS: Sig[] = [
  { label: "PNG image", mime: "image/png", ext: ["png"], family: "image", test: (b) => at(b, 0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a) },
  { label: "JPEG image", mime: "image/jpeg", ext: ["jpg", "jpeg"], family: "image", test: (b) => at(b, 0, 0xff, 0xd8, 0xff) },
  { label: "GIF image", mime: "image/gif", ext: ["gif"], family: "image", test: (b) => ascii(b, 0, "GIF87a") || ascii(b, 0, "GIF89a") },
  { label: "WebP image", mime: "image/webp", ext: ["webp"], family: "image", test: (b) => ascii(b, 0, "RIFF") && ascii(b, 8, "WEBP") },
  { label: "AVIF image", mime: "image/avif", ext: ["avif"], family: "image", test: (b) => ascii(b, 4, "ftyp") && (ascii(b, 8, "avif") || ascii(b, 8, "avis")) },
  { label: "HEIC image", mime: "image/heic", ext: ["heic", "heif"], family: "image", test: (b) => ascii(b, 4, "ftyp") && ["heic", "heix", "hevc", "mif1", "msf1"].some((t) => ascii(b, 8, t)) },
  { label: "BMP image", mime: "image/bmp", ext: ["bmp"], family: "image", test: (b) => ascii(b, 0, "BM") && b.length > 26 && b[14] >= 12 && b[15] === 0 },
  { label: "TIFF image", mime: "image/tiff", ext: ["tif", "tiff"], family: "image", test: (b) => at(b, 0, 0x49, 0x49, 0x2a, 0x00) || at(b, 0, 0x4d, 0x4d, 0x00, 0x2a) },
  { label: "Icon", mime: "image/x-icon", ext: ["ico"], family: "image", test: (b) => at(b, 0, 0, 0, 1, 0) && b[4] > 0 && b[5] === 0 },
  { label: "Photoshop document", mime: "image/vnd.adobe.photoshop", ext: ["psd"], family: "image", test: (b) => ascii(b, 0, "8BPS") },
  { label: "PDF document", mime: "application/pdf", ext: ["pdf"], family: "document", test: (b) => ascii(b, 0, "%PDF-") },
  { label: "Rich Text document", mime: "application/rtf", ext: ["rtf"], family: "document", test: (b) => ascii(b, 0, "{\\rtf") },
  { label: "Old Office document (Word, Excel or PowerPoint 97–2003)", mime: "application/x-ole-storage", ext: ["doc", "xls", "ppt", "msg"], family: "document", test: (b) => at(b, 0, 0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1) },
  { label: "SQLite database", mime: "application/vnd.sqlite3", ext: ["sqlite", "db"], family: "data", test: (b) => ascii(b, 0, "SQLite format 3\u0000") },
  { label: "MP4 video", mime: "video/mp4", ext: ["mp4", "m4v"], family: "video", test: (b) => ascii(b, 4, "ftyp") && ["isom", "iso2", "mp41", "mp42", "avc1", "dash", "M4V "].some((t) => ascii(b, 8, t)) },
  { label: "QuickTime video", mime: "video/quicktime", ext: ["mov"], family: "video", test: (b) => ascii(b, 4, "ftypqt") || ascii(b, 4, "moov") || ascii(b, 4, "mdat") },
  { label: "M4A audio", mime: "audio/mp4", ext: ["m4a"], family: "audio", test: (b) => ascii(b, 4, "ftyp") && ascii(b, 8, "M4A ") },
  { label: "3GP video", mime: "video/3gpp", ext: ["3gp"], family: "video", test: (b) => ascii(b, 4, "ftyp3g") },
  { label: "WebM or Matroska video", mime: "video/webm", ext: ["webm", "mkv"], family: "video", test: (b) => at(b, 0, 0x1a, 0x45, 0xdf, 0xa3) },
  { label: "AVI video", mime: "video/x-msvideo", ext: ["avi"], family: "video", test: (b) => ascii(b, 0, "RIFF") && ascii(b, 8, "AVI ") },
  { label: "WAV audio", mime: "audio/wav", ext: ["wav"], family: "audio", test: (b) => ascii(b, 0, "RIFF") && ascii(b, 8, "WAVE") },
  { label: "MP3 audio", mime: "audio/mpeg", ext: ["mp3"], family: "audio", test: (b) => ascii(b, 0, "ID3") || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0 && (b[1] & 0x06) !== 0) },
  { label: "FLAC audio", mime: "audio/flac", ext: ["flac"], family: "audio", test: (b) => ascii(b, 0, "fLaC") },
  { label: "Ogg audio or video", mime: "audio/ogg", ext: ["ogg", "oga", "opus", "ogv"], family: "audio", test: (b) => ascii(b, 0, "OggS") },
  { label: "MIDI music", mime: "audio/midi", ext: ["mid", "midi"], family: "audio", test: (b) => ascii(b, 0, "MThd") },
  { label: "ZIP archive", mime: "application/zip", ext: ["zip"], family: "archive", test: (b) => at(b, 0, 0x50, 0x4b, 0x03, 0x04) || at(b, 0, 0x50, 0x4b, 0x05, 0x06) },
  { label: "RAR archive", mime: "application/vnd.rar", ext: ["rar"], family: "archive", test: (b) => ascii(b, 0, "Rar!\u001a\u0007") },
  { label: "7-Zip archive", mime: "application/x-7z-compressed", ext: ["7z"], family: "archive", test: (b) => at(b, 0, 0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c) },
  { label: "Gzip archive", mime: "application/gzip", ext: ["gz", "tgz"], family: "archive", test: (b) => at(b, 0, 0x1f, 0x8b) },
  { label: "Bzip2 archive", mime: "application/x-bzip2", ext: ["bz2"], family: "archive", test: (b) => ascii(b, 0, "BZh") },
  { label: "XZ archive", mime: "application/x-xz", ext: ["xz"], family: "archive", test: (b) => at(b, 0, 0xfd, 0x37, 0x7a, 0x58, 0x5a, 0x00) },
  { label: "Zstandard archive", mime: "application/zstd", ext: ["zst"], family: "archive", test: (b) => at(b, 0, 0x28, 0xb5, 0x2f, 0xfd) },
  { label: "TAR archive", mime: "application/x-tar", ext: ["tar"], family: "archive", test: (b) => b.length > 262 && ascii(b, 257, "ustar") },
  { label: "Disk image (ISO)", mime: "application/x-iso9660-image", ext: ["iso"], family: "archive", test: (b) => b.length > 32774 && ascii(b, 32769, "CD001") },
  { label: "WOFF font", mime: "font/woff", ext: ["woff"], family: "font", test: (b) => ascii(b, 0, "wOFF") },
  { label: "WOFF2 font", mime: "font/woff2", ext: ["woff2"], family: "font", test: (b) => ascii(b, 0, "wOF2") },
  { label: "OpenType font", mime: "font/otf", ext: ["otf"], family: "font", test: (b) => ascii(b, 0, "OTTO") },
  { label: "TrueType font", mime: "font/ttf", ext: ["ttf"], family: "font", test: (b) => at(b, 0, 0x00, 0x01, 0x00, 0x00, 0x00) || ascii(b, 0, "true") },
  { label: "Windows program", mime: "application/vnd.microsoft.portable-executable", ext: ["exe", "dll"], family: "executable", test: (b) => ascii(b, 0, "MZ") },
  { label: "Linux program (ELF)", mime: "application/x-elf", ext: ["elf", "so"], family: "executable", test: (b) => at(b, 0, 0x7f, 0x45, 0x4c, 0x46) },
  { label: "Java class", mime: "application/java-vm", ext: ["class"], family: "executable", test: (b) => at(b, 0, 0xca, 0xfe, 0xba, 0xbe) && b[7] > 40 },
  { label: "macOS program (Mach-O)", mime: "application/x-mach-binary", ext: ["dylib"], family: "executable", test: (b) => [[0xcf, 0xfa, 0xed, 0xfe], [0xce, 0xfa, 0xed, 0xfe], [0xca, 0xfe, 0xba, 0xbe]].some((s) => at(b, 0, ...s)) && !(b[0] === 0xca && b[7] > 40) },
  { label: "WebAssembly module", mime: "application/wasm", ext: ["wasm"], family: "executable", test: (b) => at(b, 0, 0x00, 0x61, 0x73, 0x6d) },
  { label: "Encrypted with Fusion Office", mime: "application/octet-stream", ext: ["fov"], family: "data", test: (b) => ascii(b, 0, "FOV1") },
];

// ZIP-based formats: told apart by a file inside the archive.
const ZIP_KINDS: [string, FileType][] = [
  ["word/", { label: "Word document", mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", ext: ["docx"], family: "document" }],
  ["xl/", { label: "Excel spreadsheet", mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ext: ["xlsx"], family: "document" }],
  ["ppt/", { label: "PowerPoint presentation", mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation", ext: ["pptx"], family: "document" }],
  ["META-INF/MANIFEST.MF", { label: "Java archive", mime: "application/java-archive", ext: ["jar"], family: "executable" }],
  ["AndroidManifest.xml", { label: "Android app", mime: "application/vnd.android.package-archive", ext: ["apk"], family: "executable" }],
];
const ODF: Record<string, FileType> = {
  "application/epub+zip": { label: "EPUB eBook", mime: "application/epub+zip", ext: ["epub"], family: "document" },
  "application/vnd.oasis.opendocument.text": { label: "OpenDocument text", mime: "application/vnd.oasis.opendocument.text", ext: ["odt"], family: "document" },
  "application/vnd.oasis.opendocument.spreadsheet": { label: "OpenDocument spreadsheet", mime: "application/vnd.oasis.opendocument.spreadsheet", ext: ["ods"], family: "document" },
  "application/vnd.oasis.opendocument.presentation": { label: "OpenDocument presentation", mime: "application/vnd.oasis.opendocument.presentation", ext: ["odp"], family: "document" },
};

function zipFlavour(b: Uint8Array): FileType | null {
  // The first entry's name and, for ODF and EPUB, its stored "mimetype" content.
  const nameLen = b[26] | (b[27] << 8);
  const extraLen = b[28] | (b[29] << 8);
  const first = new TextDecoder().decode(b.subarray(30, 30 + nameLen));
  if (first === "mimetype") {
    const m = new TextDecoder().decode(b.subarray(30 + nameLen + extraLen, 30 + nameLen + extraLen + 64)).replace(/[^\x20-\x7e].*$/s, "");
    if (ODF[m]) return ODF[m];
  }
  // Office files list their parts early; look in the first 64 KB of names.
  const head = new TextDecoder("latin1").decode(b.subarray(0, Math.min(b.length, 65536)));
  for (const [marker, type] of ZIP_KINDS) if (head.includes(marker)) return type;
  return null;
}

/** Share of bytes that look like text (printable ASCII, whitespace or valid UTF-8). */
export function textRatio(b: Uint8Array, limit = 8192): number {
  const n = Math.min(b.length, limit);
  if (!n) return 1;
  let good = 0;
  for (let i = 0; i < n; i++) {
    const c = b[i];
    if (c === 9 || c === 10 || c === 13 || (c >= 32 && c < 127) || c >= 128) good++;
    else if (c === 0) return 0;
  }
  return good / n;
}

function textType(b: Uint8Array): FileType {
  const s = new TextDecoder().decode(b.subarray(0, 4096)).replace(/^﻿/, "").trimStart();
  const t = (label: string, mime: string, ext: string[], family: FileFamily = "code"): FileType => ({ label, mime, ext, family });
  if (/^<\?xml[^>]*\?>\s*<svg|^<svg[\s>]/i.test(s)) return t("SVG image", "image/svg+xml", ["svg"], "image");
  if (/^<!doctype html|^<html[\s>]/i.test(s)) return t("HTML page", "text/html", ["html", "htm"]);
  if (/^<\?xml/i.test(s)) return t("XML document", "application/xml", ["xml"]);
  if (/^[{[]/.test(s)) {
    try {
      JSON.parse(new TextDecoder().decode(b));
      return t("JSON data", "application/json", ["json"], "data");
    } catch {
      /* not JSON */
    }
  }
  if (/^#!/.test(s)) return t("Script", "text/x-shellscript", ["sh"]);
  if (/^BEGIN:VCARD/.test(s)) return t("Contact card (vCard)", "text/vcard", ["vcf"], "data");
  if (/^BEGIN:VCALENDAR/.test(s)) return t("Calendar (iCalendar)", "text/calendar", ["ics"], "data");
  if (/^-----BEGIN [A-Z ]+-----/.test(s)) return t("PEM key or certificate", "application/x-pem-file", ["pem", "crt", "key"], "data");
  if (/^%!PS/.test(s)) return t("PostScript", "application/postscript", ["ps", "eps"], "document");
  if (/^(From|Received|Return-Path|MIME-Version|Date): /m.test(s.slice(0, 400))) return t("Email message", "message/rfc822", ["eml"], "document");
  const lines = s.split(/\r?\n/).slice(0, 6).filter(Boolean);
  if (lines.length > 1 && [",", "\t", ";"].some((d) => lines.every((l) => l.split(d).length === lines[0].split(d).length && l.includes(d)))) return t("CSV or TSV table", "text/csv", ["csv", "tsv"], "data");
  if (/^#{1,6} |\n#{1,6} |\n\* |\n- \[[ x]\]/.test(s)) return t("Markdown text", "text/markdown", ["md"], "text");
  return t("Plain text", "text/plain", ["txt"], "text");
}

export interface Detection {
  type: FileType;
  /** How it was recognised. */
  by: "signature" | "text" | "unknown";
  /** The name's extension, lower case ("" if none). */
  ext: string;
  /** The extension doesn't match the content. */
  mismatch: boolean;
}

export const extOf = (name: string) => (/\.([^./\\]+)$/.exec(name)?.[1] ?? "").toLowerCase();

/** What a file really is, from its first bytes (give at least 64 KB for Office and ISO files). */
export function detectType(bytes: Uint8Array, name = ""): Detection {
  const ext = extOf(name);
  const sig = SIGS.find((s) => s.test(bytes));
  let type: FileType | null = sig ? { label: sig.label, mime: sig.mime, ext: sig.ext, family: sig.family } : null;
  if (type?.mime === "application/zip") type = zipFlavour(bytes) ?? type;
  let by: Detection["by"] = "signature";
  if (!type) {
    if (bytes.length && textRatio(bytes) > 0.95) {
      type = textType(bytes);
      by = "text";
    } else {
      type = { label: bytes.length ? "Unknown binary data" : "Empty file", mime: "application/octet-stream", ext: [], family: "other" };
      by = "unknown";
    }
  }
  // Text formats overlap a lot (a .js file reads as plain text), so only flag clear binary mismatches.
  const mismatch = by === "signature" && !!ext && !type.ext.includes(ext) && !(ext === "jpe" && type.ext.includes("jpg"));
  return { type, by, ext, mismatch };
}

// ── Hex view ────────────────────────────────────────────────────────────

export interface HexRow {
  offset: number;
  bytes: number[];
  hex: string;
  text: string;
}

export const hexOffset = (n: number, width = 8) => n.toString(16).toUpperCase().padStart(width, "0");

/** Rows of a classic hex dump, starting at `start`. */
export function hexRows(bytes: Uint8Array, start: number, count: number, width = 16): HexRow[] {
  const rows: HexRow[] = [];
  for (let r = 0; r < count; r++) {
    const offset = start + r * width;
    if (offset >= bytes.length) break;
    const slice = [...bytes.subarray(offset, Math.min(offset + width, bytes.length))];
    rows.push({
      offset,
      bytes: slice,
      hex: slice.map((b) => b.toString(16).toUpperCase().padStart(2, "0")).join(" "),
      text: slice.map((b) => (b >= 32 && b < 127 ? String.fromCharCode(b) : ".")).join(""),
    });
  }
  return rows;
}

/** Offsets where a byte sequence (hex like "FF D8" or text) occurs. */
export function findBytes(bytes: Uint8Array, query: string, mode: "hex" | "text", limit = 1000): number[] {
  let needle: number[];
  if (mode === "hex") {
    const clean = query.replace(/0x/gi, "").replace(/[^0-9a-f]/gi, "");
    if (!clean || clean.length % 2) return [];
    needle = clean.match(/../g)!.map((h) => parseInt(h, 16));
  } else needle = [...new TextEncoder().encode(query)];
  if (!needle.length) return [];
  const hits: number[] = [];
  outer: for (let i = 0; i <= bytes.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) if (bytes[i + j] !== needle[j]) continue outer;
    hits.push(i);
    if (hits.length >= limit) break;
  }
  return hits;
}

// ── Statistics ──────────────────────────────────────────────────────────

/** Shannon entropy in bits per byte (0 = all the same, 8 = random or compressed). */
export function entropy(bytes: Uint8Array): number {
  if (!bytes.length) return 0;
  const counts = new Uint32Array(256);
  for (const b of bytes) counts[b]++;
  let h = 0;
  for (const c of counts) {
    if (!c) continue;
    const p = c / bytes.length;
    h -= p * Math.log2(p);
  }
  return h;
}

export function entropyLabel(h: number): string {
  if (h < 1) return "Very repetitive";
  if (h < 5) return "Text-like or structured";
  if (h < 7.5) return "Mixed binary";
  return "Compressed or encrypted";
}

/** Line endings and encoding hints for text files. */
export function textFacts(bytes: Uint8Array) {
  const bom = at(bytes, 0, 0xef, 0xbb, 0xbf) ? "UTF-8 with BOM" : at(bytes, 0, 0xff, 0xfe) ? "UTF-16 LE" : at(bytes, 0, 0xfe, 0xff) ? "UTF-16 BE" : null;
  let crlf = 0, lf = 0, cr = 0;
  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] === 13) {
      if (bytes[i + 1] === 10) {
        crlf++;
        i++;
      } else cr++;
    } else if (bytes[i] === 10) lf++;
  }
  let utf8 = true;
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    utf8 = false;
  }
  const endings = [crlf && `Windows (CRLF) ×${crlf}`, lf && `Unix (LF) ×${lf}`, cr && `Old Mac (CR) ×${cr}`].filter(Boolean).join(", ") || "None (one line)";
  return { encoding: bom ?? (utf8 ? "UTF-8" : "Not valid UTF-8 (maybe Windows-1252 or Latin-1)"), endings, lines: crlf + lf + cr + (bytes.length ? 1 : 0) };
}

// ── Compare ─────────────────────────────────────────────────────────────

export interface Comparison {
  identical: boolean;
  sizeA: number;
  sizeB: number;
  /** First byte offset that differs, or -1. */
  firstDiff: number;
  /** Bytes that differ within the shorter length. */
  differing: number;
  /** Runs of differing bytes: [start, end) offsets, first `maxRanges`. */
  ranges: [number, number][];
  moreRanges: boolean;
}

export function compareBytes(a: Uint8Array, b: Uint8Array, maxRanges = 200): Comparison {
  const n = Math.min(a.length, b.length);
  let firstDiff = -1, differing = 0, runStart = -1;
  const ranges: [number, number][] = [];
  let moreRanges = false;
  for (let i = 0; i < n; i++) {
    if (a[i] !== b[i]) {
      differing++;
      if (firstDiff < 0) firstDiff = i;
      if (runStart < 0) runStart = i;
    } else if (runStart >= 0) {
      if (ranges.length < maxRanges) ranges.push([runStart, i]);
      else moreRanges = true;
      runStart = -1;
    }
  }
  if (runStart >= 0) {
    if (ranges.length < maxRanges) ranges.push([runStart, n]);
    else moreRanges = true;
  }
  if (firstDiff < 0 && a.length !== b.length) firstDiff = n;
  return { identical: a.length === b.length && differing === 0, sizeA: a.length, sizeB: b.length, firstDiff, differing, ranges, moreRanges };
}

// ── Duplicates and folders ──────────────────────────────────────────────

export interface FileEntry {
  path: string;
  size: number;
  /** Hex hash; only needed for files that share a size with another. */
  hash?: string;
  modified?: number;
}

/** Files that could be duplicates: same size, more than one of them (hash these). */
export function sizeCandidates(files: FileEntry[]): FileEntry[] {
  const bySize = new Map<number, FileEntry[]>();
  for (const f of files) bySize.set(f.size, [...(bySize.get(f.size) ?? []), f]);
  return [...bySize.values()].filter((g) => g.length > 1).flat();
}

export interface DuplicateGroup {
  hash: string;
  size: number;
  files: FileEntry[];
  /** Space freed by keeping one copy. */
  wasted: number;
}

/** Groups of identical files (same size and hash), biggest waste first. */
export function duplicateGroups(files: FileEntry[]): DuplicateGroup[] {
  const byKey = new Map<string, FileEntry[]>();
  for (const f of files) {
    if (!f.hash) continue;
    const key = `${f.size}:${f.hash}`;
    byKey.set(key, [...(byKey.get(key) ?? []), f]);
  }
  return [...byKey.values()]
    .filter((g) => g.length > 1)
    .map((g) => ({ hash: g[0].hash!, size: g[0].size, files: [...g].sort((x, y) => x.path.length - y.path.length || x.path.localeCompare(y.path)), wasted: g[0].size * (g.length - 1) }))
    .sort((x, y) => y.wasted - x.wasted);
}

export interface Bucket {
  key: string;
  count: number;
  bytes: number;
}

const bucketsOf = (files: FileEntry[], keyOf: (f: FileEntry) => string): Bucket[] => {
  const m = new Map<string, Bucket>();
  for (const f of files) {
    const key = keyOf(f);
    const b = m.get(key) ?? { key, count: 0, bytes: 0 };
    b.count++;
    b.bytes += f.size;
    m.set(key, b);
  }
  return [...m.values()].sort((a, b) => b.bytes - a.bytes || b.count - a.count);
};

export const SIZE_BANDS: [string, number][] = [
  ["Empty", 0],
  ["Under 10 KB", 10 * 1024],
  ["10 KB – 1 MB", 1024 * 1024],
  ["1 – 10 MB", 10 * 1024 * 1024],
  ["10 – 100 MB", 100 * 1024 * 1024],
  ["100 MB – 1 GB", 1024 * 1024 * 1024],
  ["Over 1 GB", Infinity],
];

export const sizeBand = (n: number) => (n === 0 ? "Empty" : SIZE_BANDS.find(([, max]) => n < max)?.[0] ?? "Over 1 GB");

/** Totals for a set of files: by extension, by size band and by top folder. */
export function summarize(files: FileEntry[]) {
  const total = files.reduce((s, f) => s + f.size, 0);
  const byExt = bucketsOf(files, (f) => extOf(f.path) || "(none)");
  const byBand = SIZE_BANDS.map(([label]) => bucketsOf(files, (f) => sizeBand(f.size)).find((b) => b.key === label) ?? { key: label, count: 0, bytes: 0 });
  const byFolder = bucketsOf(files, (f) => {
    const parts = f.path.split("/");
    return parts.length > 2 ? parts.slice(0, 2).join("/") : parts.length === 2 ? parts[0] : "(top level)";
  });
  const largest = [...files].sort((a, b) => b.size - a.size).slice(0, 20);
  const depth = files.reduce((d, f) => Math.max(d, f.path.split("/").length - 1), 0);
  const folders = new Set(files.flatMap((f) => f.path.split("/").slice(0, -1).map((_p, i, arr) => arr.slice(0, i + 1).join("/")))).size;
  const empty = files.filter((f) => f.size === 0).length;
  const dates = files.map((f) => f.modified).filter((d): d is number => !!d);
  return { total, count: files.length, byExt, byBand, byFolder, largest, depth, folders, empty, oldest: dates.length ? Math.min(...dates) : null, newest: dates.length ? Math.max(...dates) : null };
}

export const toHex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

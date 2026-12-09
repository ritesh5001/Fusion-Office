/**
 * Encoders and decoders: JSON strings, Base64, Base32, URL, HTML entities,
 * hex / binary / octal / decimal bytes, Unicode escapes and code points,
 * ROT13, Morse, regex escaping and number bases. Text is UTF-8 throughout.
 */

/** A problem with the input, at a character offset when there is one. */
export class DecodeError extends Error {
  constructor(
    message: string,
    public offset?: number,
  ) {
    super(message);
  }
}

const enc = new TextEncoder();
export const utf8 = (s: string) => enc.encode(s);

/** Bytes → text, refusing bytes that aren't valid UTF-8 (so binary data isn't shown as garbage). */
export function utf8Text(bytes: Uint8Array): string | null {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

// ── JSON strings ─────────────────────────────────────────────────────────

export function jsonEscape(text: string, { quotes = true, asciiOnly = false } = {}): string {
  let s = JSON.stringify(text);
  if (asciiOnly) s = s.replace(/[\u007f-￿]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);
  return quotes ? s : s.slice(1, -1);
}

export function jsonUnescape(text: string): string {
  const t = text.trim();
  const quoted = t.length >= 2 && t.startsWith('"') && t.endsWith('"');
  const body = quoted ? t.slice(1, -1) : t;
  // Inside a JSON string a bare " or a raw line break isn't allowed; say where.
  for (let i = 0; i < body.length; i++) {
    if (body[i] === "\\") {
      i++;
      continue;
    }
    if (body[i] === '"') throw new DecodeError('An unescaped " ends the string early. Inside a JSON string it must be written \\".', i + (quoted ? 1 : 0) + (text.length - text.trimStart().length));
  }
  try {
    return JSON.parse(`"${body.replace(/\r?\n/g, "\\n").replace(/\t/g, "\\t")}"`) as string;
  } catch {
    const bad = body.search(/\\(?![\\/"bfnrt]|u[0-9a-fA-F]{4})/);
    throw new DecodeError(bad >= 0 ? `“${body.slice(bad, bad + 2)}” isn't a JSON escape. Valid ones are \\n \\t \\" \\\\ \\/ \\b \\f \\r and \\uXXXX.` : "This isn't a valid JSON string.", bad >= 0 ? bad : undefined);
  }
}

// ── Base64 ───────────────────────────────────────────────────────────────

export function base64Encode(bytes: Uint8Array, { urlSafe = false, wrap = 0 } = {}): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  let s = btoa(bin);
  if (urlSafe) s = s.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  if (wrap > 0) s = s.replace(new RegExp(`(.{${wrap}})(?=.)`, "g"), "$1\n");
  return s;
}

/** Decodes standard or URL-safe Base64, with or without padding, line breaks or a data: URL prefix. */
export function base64Decode(text: string): { bytes: Uint8Array; mime?: string } {
  let s = text.trim();
  let mime: string | undefined;
  const data = /^data:([^;,]*)(?:;[^,]*)?,/i.exec(s);
  if (data) {
    mime = data[1] || undefined;
    s = s.slice(data[0].length);
  }
  s = s.replace(/\s+/g, "");
  const bad = s.search(/[^A-Za-z0-9+/=_-]/);
  if (bad >= 0) throw new DecodeError(`“${s[bad]}” can't appear in Base64. It uses only A–Z, a–z, 0–9, + and / (or - and _), and = at the end.`);
  s = s.replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, "");
  if (s.length % 4 === 1) throw new DecodeError("The Base64 text is one character too long or short: part of it may be missing.");
  s += "=".repeat((4 - (s.length % 4)) % 4);
  const bin = atob(s);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { bytes, mime };
}

/** Guesses a file type from its first bytes (for decoded Base64 that isn't text). */
export function sniffType(b: Uint8Array): { mime: string; ext: string } {
  const starts = (...sig: number[]) => sig.every((v, i) => b[i] === v);
  if (starts(0x89, 0x50, 0x4e, 0x47)) return { mime: "image/png", ext: "png" };
  if (starts(0xff, 0xd8, 0xff)) return { mime: "image/jpeg", ext: "jpg" };
  if (starts(0x47, 0x49, 0x46, 0x38)) return { mime: "image/gif", ext: "gif" };
  if (starts(0x52, 0x49, 0x46, 0x46) && b[8] === 0x57 && b[9] === 0x45) return { mime: "image/webp", ext: "webp" };
  if (starts(0x25, 0x50, 0x44, 0x46)) return { mime: "application/pdf", ext: "pdf" };
  if (starts(0x50, 0x4b, 0x03, 0x04)) return { mime: "application/zip", ext: "zip" };
  if (starts(0x1f, 0x8b)) return { mime: "application/gzip", ext: "gz" };
  if (starts(0x3c, 0x73, 0x76, 0x67) || starts(0x3c, 0x3f, 0x78, 0x6d)) return { mime: "image/svg+xml", ext: "svg" };
  return { mime: "application/octet-stream", ext: "bin" };
}

// ── Base32 (RFC 4648) ────────────────────────────────────────────────────

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(bytes: Uint8Array, padding = true): string {
  let out = "";
  let bits = 0;
  let value = 0;
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  if (padding) out += "=".repeat((8 - (out.length % 8)) % 8);
  return out;
}

export function base32Decode(text: string): Uint8Array {
  const s = text.toUpperCase().replace(/[\s-]/g, "").replace(/=+$/, "");
  const out: number[] = [];
  let bits = 0;
  let value = 0;
  for (let i = 0; i < s.length; i++) {
    const v = B32.indexOf(s[i]);
    if (v < 0) throw new DecodeError(`“${s[i]}” isn't a Base32 character (A–Z and 2–7).`);
    value = (value << 5) | v;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

// ── URLs ─────────────────────────────────────────────────────────────────

export type UrlMode = "component" | "uri" | "form";

export function urlEncode(text: string, mode: UrlMode = "component"): string {
  if (mode === "uri") return encodeURI(text);
  const s = encodeURIComponent(text).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return mode === "form" ? s.replace(/%20/g, "+") : s;
}

/** Decodes %XX sequences; a broken sequence is reported, not silently dropped. */
export function urlDecode(text: string, plusAsSpace = false): string {
  const s = plusAsSpace ? text.replace(/\+/g, " ") : text;
  try {
    return decodeURIComponent(s);
  } catch {
    const bad = /%(?![0-9a-fA-F]{2})/.exec(s);
    if (bad) throw new DecodeError(`“${s.slice(bad.index, bad.index + 3)}” isn't a valid percent code: % must be followed by two hex digits.`, bad.index);
    throw new DecodeError("These percent codes don't form valid UTF-8 text. The URL may have been encoded in another character set.");
  }
}

/** The query parameters of a URL or query string, in order (repeats kept). */
export function queryParams(text: string): [string, string][] {
  const t = text.trim();
  const q = t.includes("?") ? t.slice(t.indexOf("?") + 1) : t.includes("=") ? t : "";
  return [...new URLSearchParams(q.split("#")[0])];
}

// ── HTML entities ────────────────────────────────────────────────────────

export function htmlEncode(text: string, { nonAscii = false, quotes = true } = {}): string {
  let s = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  if (quotes) s = s.replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  if (nonAscii) s = s.replace(/[^\x00-\x7f]/gu, (c) => `&#x${c.codePointAt(0)!.toString(16).toUpperCase()};`);
  return s;
}

/** Common named entities; the browser version resolves all 2,231 through the DOM. */
export const NAMED_ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", copy: "©", reg: "®", trade: "™", hellip: "…", mdash: "—", ndash: "–",
  lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", laquo: "«", raquo: "»", bull: "•", middot: "·", deg: "°", plusmn: "±", times: "×", divide: "÷",
  euro: "€", pound: "£", yen: "¥", cent: "¢", sect: "§", para: "¶", frac12: "½", frac14: "¼", frac34: "¾", sup2: "²", sup3: "³", micro: "µ",
  larr: "←", rarr: "→", uarr: "↑", darr: "↓", harr: "↔", rArr: "⇒", hearts: "♥", check: "✓", infin: "∞", ne: "≠", le: "≤", ge: "≥", asymp: "≈",
  shy: "­", zwj: "‍", zwnj: "‌", ensp: " ", emsp: " ", thinsp: " ", iexcl: "¡", iquest: "¿", dagger: "†", prime: "′",
  eacute: "é", egrave: "è", ecirc: "ê", aacute: "á", agrave: "à", acirc: "â", auml: "ä", ouml: "ö", uuml: "ü", szlig: "ß", ntilde: "ñ", ccedil: "ç",
  Eacute: "É", Auml: "Ä", Ouml: "Ö", Uuml: "Ü", oslash: "ø", aring: "å", aelig: "æ", alpha: "α", beta: "β", gamma: "γ", delta: "δ", pi: "π", sigma: "σ", mu: "μ", Omega: "Ω",
};

export function htmlDecode(text: string, named: (name: string) => string | undefined = (n) => NAMED_ENTITIES[n]): string {
  return text.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z][a-z0-9]*);?/gi, (m, body: string) => {
    if (body[0] === "#") {
      const cp = body[1] === "x" || body[1] === "X" ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      return cp > 0 && cp <= 0x10ffff && !(cp >= 0xd800 && cp <= 0xdfff) ? String.fromCodePoint(cp) : "�";
    }
    // A named entity needs its semicolon unless it's one of the old ones browsers accept without.
    if (!m.endsWith(";") && !["amp", "lt", "gt", "quot", "nbsp", "copy", "reg"].includes(body)) return m;
    return named(body) ?? m;
  });
}

// ── Bytes and code points as numbers (hex, binary, octal, decimal) ───────

export type NumberUnit = "bytes" | "codepoints";

export interface NumberFormat {
  base: 2 | 8 | 10 | 16;
  unit: NumberUnit;
  separator: string;
  /** Pad each value to a fixed width (8 bits, 2 hex digits…). */
  pad: boolean;
  uppercase: boolean;
  /** Written before each value: "0x", "\\x", "0b". */
  prefix: string;
}

const WIDTH: Record<NumberUnit, Record<number, number>> = {
  bytes: { 2: 8, 8: 3, 10: 0, 16: 2 },
  codepoints: { 2: 0, 8: 0, 10: 0, 16: 4 },
};

export function toNumbers(text: string, f: NumberFormat): string {
  const values = f.unit === "bytes" ? [...utf8(text)] : [...text].map((c) => c.codePointAt(0)!);
  const w = f.pad ? WIDTH[f.unit][f.base] : 0;
  return values
    .map((v) => {
      const s = v.toString(f.base).padStart(w, "0");
      return f.prefix + (f.uppercase ? s.toUpperCase() : s);
    })
    .join(f.separator);
}

const DIGITS: Record<number, RegExp> = { 2: /^[01]+$/, 8: /^[0-7]+$/, 10: /^\d+$/, 16: /^[0-9a-f]+$/i };

/** Reads numbers back into text. Separators can be spaces, commas or nothing (fixed-width hex and binary). */
export function fromNumbers(text: string, base: 2 | 8 | 10 | 16, unit: NumberUnit): string {
  let s = text.trim().replace(/\b0x|\\x|\b0b|\b0o|U\+/gi, " ");
  let tokens = s.split(/[\s,;:]+/).filter(Boolean);
  // "48656c6c6f" or "0100100001101001": no separators, fixed width.
  const width = unit === "bytes" ? WIDTH.bytes[base] : 0;
  if (tokens.length === 1 && width && tokens[0].length > width) {
    if (tokens[0].length % width) throw new DecodeError(`The digits don't divide into groups of ${width}: one may be missing.`);
    tokens = tokens[0].match(new RegExp(`.{${width}}`, "g"))!;
  }
  let at = 0;
  const values = tokens.map((t) => {
    at = text.indexOf(t, at);
    if (!DIGITS[base].test(t)) throw new DecodeError(`“${t}” isn't a base-${base} number.`, at < 0 ? undefined : at);
    const v = parseInt(t, base);
    if (unit === "bytes" && v > 255) throw new DecodeError(`${t} is too big for one byte (the largest is ${(255).toString(base)}).`, at < 0 ? undefined : at);
    if (unit === "codepoints" && v > 0x10ffff) throw new DecodeError(`${t} is past the last Unicode code point.`, at < 0 ? undefined : at);
    at += t.length;
    return v;
  });
  if (unit === "codepoints") return String.fromCodePoint(...values);
  const out = utf8Text(new Uint8Array(values));
  if (out == null) throw new DecodeError("These bytes aren't valid UTF-8 text. They may be binary data or text in another encoding.");
  return out;
}

// ── Unicode escapes and code points ──────────────────────────────────────

export type EscapeStyle = "js" | "es6" | "python" | "css" | "html";

export function unicodeEscape(text: string, style: EscapeStyle, onlyNonAscii = true): string {
  let out = "";
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (onlyNonAscii && cp < 128) {
      out += ch;
      continue;
    }
    const hex = cp.toString(16).toUpperCase();
    switch (style) {
      case "js":
        out += [...ch.split("")].map((u) => `\\u${u.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0")}`).join("");
        break;
      case "es6":
        out += `\\u{${hex}}`;
        break;
      case "python":
        out += cp > 0xffff ? `\\U${hex.padStart(8, "0")}` : `\\u${hex.padStart(4, "0")}`;
        break;
      case "css":
        out += `\\${hex} `;
        break;
      case "html":
        out += `&#x${hex};`;
        break;
    }
  }
  return out;
}

/** Turns every kind of escape back into characters: \\uXXXX (with surrogate pairs), \\u{…}, \\UXXXXXXXX, \\xXX, &#…;, U+XXXX. */
export function unicodeUnescape(text: string): string {
  return text
    .replace(/\\u\{([0-9a-f]{1,6})\}|\\U([0-9a-f]{8})|&#x([0-9a-f]+);|&#(\d+);|U\+([0-9a-f]{4,6})|\\x([0-9a-f]{2})/gi, (m, a, b, c, d, e, f) => {
      const cp = parseInt(a ?? b ?? c ?? e ?? f ?? d, a || b || c || e || f ? 16 : 10);
      return cp <= 0x10ffff ? String.fromCodePoint(cp) : m;
    })
    .replace(/(?:\\u[0-9a-f]{4})+/gi, (m) => String.fromCharCode(...m.split("\\u").slice(1).map((h) => parseInt(h, 16))));
}

export type CodePointStyle = "U+" | "0x" | "decimal";

export function toCodePoints(text: string, style: CodePointStyle = "U+", separator = " "): string {
  return [...text]
    .map((c) => {
      const cp = c.codePointAt(0)!;
      return style === "decimal" ? String(cp) : `${style}${cp.toString(16).toUpperCase().padStart(4, "0")}`;
    })
    .join(separator);
}

export function fromCodePoints(text: string): string {
  const tokens = text.match(/(?:U\+|0x)?[0-9a-f]+/gi) ?? [];
  const hexy = /U\+|0x|[a-f]/i.test(text);
  return String.fromCodePoint(
    ...tokens.map((t) => {
      const v = parseInt(t.replace(/^(U\+|0x)/i, ""), hexy ? 16 : 10);
      if (!(v <= 0x10ffff)) throw new DecodeError(`${t} is past the last Unicode code point (U+10FFFF).`);
      return v;
    }),
  );
}

/** Invisible and look-alike characters worth pointing out, with their names. */
export const INVISIBLE: Record<string, string> = {
  " ": "No-break space",
  "­": "Soft hyphen",
  "͏": "Combining grapheme joiner",
  "؜": "Arabic letter mark",
  "ᅟ": "Hangul choseong filler",
  "ᅠ": "Hangul jungseong filler",
  "᠎": "Mongolian vowel separator",
  " ": "En quad",
  " ": "Em quad",
  " ": "En space",
  " ": "Em space",
  " ": "Three-per-em space",
  " ": "Four-per-em space",
  " ": "Six-per-em space",
  " ": "Figure space",
  " ": "Punctuation space",
  " ": "Thin space",
  " ": "Hair space",
  "​": "Zero-width space",
  "‌": "Zero-width non-joiner",
  "‍": "Zero-width joiner",
  "‎": "Left-to-right mark",
  "‏": "Right-to-left mark",
  " ": "Line separator",
  " ": "Paragraph separator",
  "‪": "Left-to-right embedding",
  "‫": "Right-to-left embedding",
  "‬": "Pop directional formatting",
  "‭": "Left-to-right override",
  "‮": "Right-to-left override",
  " ": "Narrow no-break space",
  " ": "Medium mathematical space",
  "⁠": "Word joiner",
  "⁡": "Function application",
  "⁢": "Invisible times",
  "⁣": "Invisible separator",
  "⁤": "Invisible plus",
  "⁦": "Left-to-right isolate",
  "⁧": "Right-to-left isolate",
  "⁨": "First strong isolate",
  "⁩": "Pop directional isolate",
  "　": "Ideographic space",
  "ㅤ": "Hangul filler",
  "﻿": "Byte order mark (zero-width no-break space)",
  "️": "Variation selector-16 (emoji style)",
  "︎": "Variation selector-15 (text style)",
  "\t": "Tab",
  "\r": "Carriage return",
};

/** Unicode "tag" characters (U+E0000–E007F) can hide text inside other text. */
export const isTagChar = (cp: number) => cp >= 0xe0000 && cp <= 0xe007f;

const CATEGORIES: [RegExp, string][] = [
  [/\p{Lu}/u, "Uppercase letter"],
  [/\p{Ll}/u, "Lowercase letter"],
  [/\p{Lt}/u, "Titlecase letter"],
  [/\p{Lm}/u, "Modifier letter"],
  [/\p{Lo}/u, "Letter"],
  [/\p{Mn}/u, "Combining mark"],
  [/\p{Mc}/u, "Spacing mark"],
  [/\p{Me}/u, "Enclosing mark"],
  [/\p{Nd}/u, "Digit"],
  [/\p{Nl}/u, "Letter number"],
  [/\p{No}/u, "Number"],
  [/\p{Pc}/u, "Connector punctuation"],
  [/\p{Pd}/u, "Dash"],
  [/\p{Ps}/u, "Opening punctuation"],
  [/\p{Pe}/u, "Closing punctuation"],
  [/\p{Pi}/u, "Opening quote"],
  [/\p{Pf}/u, "Closing quote"],
  [/\p{Po}/u, "Punctuation"],
  [/\p{Sm}/u, "Math symbol"],
  [/\p{Sc}/u, "Currency symbol"],
  [/\p{Sk}/u, "Modifier symbol"],
  [/\p{So}/u, "Symbol"],
  [/\p{Zs}/u, "Space"],
  [/\p{Zl}/u, "Line separator"],
  [/\p{Zp}/u, "Paragraph separator"],
  [/\p{Cc}/u, "Control character"],
  [/\p{Cf}/u, "Format character (invisible)"],
  [/\p{Co}/u, "Private use"],
  [/\p{Cn}/u, "Unassigned"],
];

const SCRIPTS = ["Latin", "Devanagari", "Bengali", "Gurmukhi", "Gujarati", "Oriya", "Tamil", "Telugu", "Kannada", "Malayalam", "Arabic", "Hebrew", "Greek", "Cyrillic", "Han", "Hiragana", "Katakana", "Hangul", "Thai", "Common", "Inherited"].map(
  (s) => [s, new RegExp(`\\p{Script=${s}}`, "u")] as const,
);

export interface CharInfo {
  char: string;
  codePoints: string;
  category: string;
  script: string;
  utf8: string;
  utf16: string;
  name?: string;
  /** Can't be seen, or could be mistaken for something else. */
  hidden: boolean;
}

export function inspectChars(text: string): CharInfo[] {
  const g = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  return [...g.segment(text)].map(({ segment: ch }) => {
    const first = String.fromCodePoint(ch.codePointAt(0)!);
    const cps = [...ch].map((c) => c.codePointAt(0)!);
    const name = ch === " " ? "Space" : ch === "\n" ? "Line feed" : INVISIBLE[ch] ?? (cps.some(isTagChar) ? "Tag character (hidden text)" : undefined);
    return {
      char: ch,
      codePoints: cps.map((c) => `U+${c.toString(16).toUpperCase().padStart(4, "0")}`).join(" "),
      category: CATEGORIES.find(([re]) => re.test(first))?.[1] ?? "Other",
      script: SCRIPTS.find(([, re]) => re.test(first))?.[0] ?? "Other",
      utf8: [...utf8(ch)].map((b) => b.toString(16).toUpperCase().padStart(2, "0")).join(" "),
      utf16: ch
        .split("")
        .map((u) => u.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0"))
        .join(" "),
      name,
      hidden: !!name && ch !== " " && ch !== "\n",
    };
  });
}

// ── Ciphers ──────────────────────────────────────────────────────────────

/** Caesar shift of the 26 letters (ROT13 is a shift of 13 and undoes itself). */
export function rotate(text: string, shift = 13): string {
  const n = ((shift % 26) + 26) % 26;
  return text.replace(/[a-z]/gi, (c) => {
    const base = c <= "Z" ? 65 : 97;
    return String.fromCharCode(((c.charCodeAt(0) - base + n) % 26) + base);
  });
}

/** ROT47: rotates every printable ASCII character, so digits and symbols change too. */
export const rot47 = (text: string) => text.replace(/[!-~]/g, (c) => String.fromCharCode(33 + ((c.charCodeAt(0) - 33 + 47) % 94)));

// ── Morse (ITU) ──────────────────────────────────────────────────────────

export const MORSE: Record<string, string> = {
  A: ".-", B: "-...", C: "-.-.", D: "-..", E: ".", F: "..-.", G: "--.", H: "....", I: "..", J: ".---", K: "-.-", L: ".-..", M: "--",
  N: "-.", O: "---", P: ".--.", Q: "--.-", R: ".-.", S: "...", T: "-", U: "..-", V: "...-", W: ".--", X: "-..-", Y: "-.--", Z: "--..",
  "0": "-----", "1": ".----", "2": "..---", "3": "...--", "4": "....-", "5": ".....", "6": "-....", "7": "--...", "8": "---..", "9": "----.",
  ".": ".-.-.-", ",": "--..--", "?": "..--..", "'": ".----.", "!": "-.-.--", "/": "-..-.", "(": "-.--.", ")": "-.--.-", "&": ".-...",
  ":": "---...", ";": "-.-.-.", "=": "-...-", "+": ".-.-.", "-": "-....-", _: "..--.-", '"': ".-..-.", $: "...-..-", "@": ".--.-.",
};
const FROM_MORSE = Object.fromEntries(Object.entries(MORSE).map(([k, v]) => [v, k]));

export function toMorse(text: string): { output: string; skipped: string[] } {
  const skipped = new Set<string>();
  const output = text
    .toUpperCase()
    .split("\n")
    .map((line) =>
      line
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map((word) =>
          [...word]
            .map((c) => {
              if (MORSE[c]) return MORSE[c];
              skipped.add(c);
              return "";
            })
            .filter(Boolean)
            .join(" "),
        )
        .join(" / "),
    )
    .join("\n");
  return { output, skipped: [...skipped] };
}

export function fromMorse(text: string): { output: string; unknown: string[] } {
  const unknown = new Set<string>();
  const norm = text.replace(/[·•∙]/g, ".").replace(/[−–—_]/g, "-");
  const output = norm
    .split("\n")
    .map((line) =>
      line
        .trim()
        .split(/\s*[/|]\s*|\s{3,}/)
        .map((word) =>
          word
            .split(/\s+/)
            .filter(Boolean)
            .map((code) => {
              if (FROM_MORSE[code]) return FROM_MORSE[code];
              unknown.add(code);
              return "?";
            })
            .join(""),
        )
        .join(" "),
    )
    .join("\n");
  return { output, unknown: [...unknown] };
}

// ── Regex escaping ───────────────────────────────────────────────────────

export const regexEscape = (text: string) => text.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");

/**
 * Each non-empty line escaped, joined as alternatives: (?:a|b|c), matching
 * any of them literally. Longer lines go first: a regex takes the first alternative that matches, so "a.b|a.bc" would never
 * match all of "a.bc".
 */
export function regexAlternation(text: string): string {
  const lines = [...new Set(text.split(/\r?\n/).filter((l) => l.length))];
  const parts = lines.sort((a, b) => b.length - a.length).map(regexEscape);
  return parts.length ? `(?:${parts.join("|")})` : "";
}

// ── Number bases ─────────────────────────────────────────────────────────

/** Parses an integer of any size in base 2–36 ("auto" reads 0x, 0b and 0o prefixes). Spaces and _ are ignored. */
export function parseBigInt(text: string, base: number | "auto"): bigint {
  let s = text.trim().replace(/[\s_,]/g, "");
  let negative = false;
  if (s.startsWith("-")) {
    negative = true;
    s = s.slice(1);
  }
  let b = base === "auto" ? 10 : base;
  if (base === "auto" || base === 16 || base === 2 || base === 8) {
    const p = /^0([xbo])/i.exec(s);
    if (p) {
      b = { x: 16, b: 2, o: 8 }[p[1].toLowerCase() as "x" | "b" | "o"];
      s = s.slice(2);
    }
  }
  if (!s) throw new DecodeError("Enter a number.");
  const digits = "0123456789abcdefghijklmnopqrstuvwxyz".slice(0, b);
  let v = 0n;
  const B = BigInt(b);
  for (const ch of s.toLowerCase()) {
    const d = digits.indexOf(ch);
    if (d < 0) throw new DecodeError(`“${ch}” isn't a digit in base ${b}${b <= 10 ? ` (only 0–${b - 1})` : ` (0–9 and a–${digits[b - 1]})`}.`);
    v = v * B + BigInt(d);
  }
  return negative ? -v : v;
}

export function formatBigInt(v: bigint, base: number, group = 0): string {
  const neg = v < 0n;
  let s = (neg ? -v : v).toString(base);
  if (group > 0) s = s.replace(new RegExp(`\\B(?=(.{${group}})+$)`, "g"), " ");
  return (neg ? "-" : "") + s;
}

/**
 * Line and whitespace tools: sort, de-duplicate, reverse, shuffle, number,
 * trim, find & replace, strip HTML, straighten quotes, and clean up text
 * pasted from documents, PDFs and AI chats. Line endings are kept as found
 * (CRLF stays CRLF).
 */
import { INVISIBLE, isTagChar } from "./encode";

/** The text's line ending, so tools write lines back the way they came. */
export const eolOf = (text: string) => (text.includes("\r\n") ? "\r\n" : "\n");
export const splitLines = (text: string) => text.split(/\r\n|\n|\r/);

/** Applies `fn` to the lines and joins them with the original line ending, keeping a final newline. */
export function mapLines(text: string, fn: (lines: string[]) => string[]): string {
  const eol = eolOf(text);
  const trailing = /(\r\n|\n|\r)$/.test(text);
  const ls = splitLines(trailing ? text.replace(/(\r\n|\n|\r)$/, "") : text);
  return fn(ls).join(eol) + (trailing ? eol : "");
}

// ── Sorting ──────────────────────────────────────────────────────────────

export type SortBy = "alpha" | "natural" | "length" | "number" | "random";

export interface SortOptions {
  by: SortBy;
  descending: boolean;
  caseSensitive: boolean;
  /** Ignore spaces at the start of lines when comparing. */
  ignoreLeading: boolean;
  removeEmpty: boolean;
}

/** The first number on a line, for "sort by number" (lines without one go last). */
const leadingNumber = (s: string) => {
  const m = /-?\d+(?:[.,]\d+)*(?:\.\d+)?/.exec(s);
  return m ? Number(m[0].replace(/,/g, "")) : Number.POSITIVE_INFINITY;
};

export function sortLines(text: string, o: SortOptions, rand: () => number = Math.random): string {
  return mapLines(text, (ls) => {
    let lines = o.removeEmpty ? ls.filter((l) => l.trim()) : ls;
    if (o.by === "random") return shuffle(lines, rand);
    const key = (l: string) => (o.ignoreLeading ? l.trimStart() : l);
    const collator = new Intl.Collator(undefined, { numeric: o.by === "natural", sensitivity: o.caseSensitive ? "variant" : "accent" });
    const cmp: Record<Exclude<SortBy, "random">, (a: string, b: string) => number> = {
      alpha: (a, b) => collator.compare(key(a), key(b)),
      natural: (a, b) => collator.compare(key(a), key(b)),
      length: (a, b) => key(a).length - key(b).length || collator.compare(key(a), key(b)),
      number: (a, b) => leadingNumber(a) - leadingNumber(b) || collator.compare(key(a), key(b)),
    };
    // Stable sort, then reverse for descending so equal lines keep their order.
    lines = [...lines].sort(cmp[o.by]);
    return o.descending ? lines.reverse() : lines;
  });
}

/** Fisher–Yates with the given random source. */
export function shuffle<T>(items: T[], rand: () => number = Math.random): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const shuffleLines = (text: string, rand?: () => number) => mapLines(text, (ls) => shuffle(ls, rand));
export const reverseLines = (text: string) => mapLines(text, (ls) => [...ls].reverse());

// ── Duplicates and blanks ────────────────────────────────────────────────

export interface DedupeOptions {
  caseSensitive: boolean;
  /** Treat "a " and " a" as the same line. */
  trim: boolean;
  /** Keep blank lines (only text lines are de-duplicated). */
  keepBlank: boolean;
  /** Remove every copy of a repeated line, not just the extra ones. */
  removeAll: boolean;
}

export function dedupeLines(text: string, o: DedupeOptions): { output: string; removed: number } {
  let removed = 0;
  const output = mapLines(text, (ls) => {
    const k = (l: string) => {
      const t = o.trim ? l.trim() : l;
      return o.caseSensitive ? t : t.toLowerCase();
    };
    const counts = new Map<string, number>();
    for (const l of ls) counts.set(k(l), (counts.get(k(l)) ?? 0) + 1);
    const seen = new Set<string>();
    const out = ls.filter((l) => {
      if (o.keepBlank && !l.trim()) return true;
      const key = k(l);
      if (o.removeAll ? counts.get(key)! > 1 : seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    removed = ls.length - out.length;
    return out;
  });
  return { output, removed };
}

export function removeEmptyLines(text: string, { whitespaceOnly = true, collapse = false } = {}): string {
  return mapLines(text, (ls) => {
    const blank = (l: string) => (whitespaceOnly ? !l.trim() : l === "");
    // "Collapse" keeps one blank line between paragraphs instead of removing them all.
    if (collapse) return ls.filter((l, i) => !blank(l) || (i > 0 && !blank(ls[i - 1])));
    return ls.filter((l) => !blank(l));
  });
}

// ── Spaces ───────────────────────────────────────────────────────────────

export const trimLines = (text: string, where: "both" | "start" | "end" = "both") =>
  mapLines(text, (ls) => ls.map((l) => (where === "start" ? l.trimStart() : where === "end" ? l.trimEnd() : l.trim())));

/** Collapses runs of spaces and tabs inside lines into one space. Indentation can be kept. */
export const collapseSpaces = (text: string, keepIndent = true) =>
  mapLines(text, (ls) =>
    ls.map((l) => {
      const indent = keepIndent ? /^[ \t]*/.exec(l)![0] : "";
      return indent + l.slice(indent.length).replace(/[ \t ]{2,}/g, " ").replace(keepIndent ? /$^/ : /^[ \t]+/, "");
    }),
  );

// ── Line numbers ─────────────────────────────────────────────────────────

export interface NumberOptions {
  start: number;
  /** "{n}. ", "{n}: ", "{n}) ", "{n}\t" */
  format: string;
  /** Pad numbers to the same width (" 9", "10"). */
  pad: boolean;
  skipEmpty: boolean;
}

export function addLineNumbers(text: string, o: NumberOptions): string {
  return mapLines(text, (ls) => {
    const count = o.skipEmpty ? ls.filter((l) => l.trim()).length : ls.length;
    const width = String(o.start + count - 1).length;
    let n = o.start;
    return ls.map((l) => {
      if (o.skipEmpty && !l.trim()) return l;
      const num = o.pad ? String(n).padStart(width, " ") : String(n);
      n++;
      return o.format.replace("{n}", num) + l;
    });
  });
}

/** Removes numbers at the start of lines: "1. ", "12) ", "3: ", "  4\t", "[5] ". */
export const removeLineNumbers = (text: string) => mapLines(text, (ls) => ls.map((l) => l.replace(/^\s*(?:\[\d+\][ \t]*|\(?\d+[.):\]](?:[ \t]+|$)|\d+\t)/, "")));

// ── Find and replace ─────────────────────────────────────────────────────

export interface ReplaceOptions {
  find: string;
  replace: string;
  regex: boolean;
  caseSensitive: boolean;
  wholeWord: boolean;
  /** In regex mode, ^ and $ match at every line. */
  multiline: boolean;
}

export function findReplace(text: string, o: ReplaceOptions): { output: string; count: number } {
  if (!o.find) return { output: text, count: 0 };
  let source = o.regex ? o.find : o.find.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (o.wholeWord) source = `(?<![\\p{L}\\p{N}_])(?:${source})(?![\\p{L}\\p{N}_])`;
  let re: RegExp;
  try {
    re = new RegExp(source, `g${o.caseSensitive ? "" : "i"}${o.multiline ? "m" : ""}u`);
  } catch (e) {
    throw new Error(`The search pattern isn't valid: ${e instanceof Error ? e.message.replace(/^Invalid regular expression: \/.*\/[a-z]*: /, "") : ""}.`);
  }
  let count = 0;
  // In plain mode "$" in the replacement is literal; in regex mode $1 and $<name> refer to groups.
  const output = text.replace(re, (...args) => {
    count++;
    if (!o.regex) return o.replace;
    const m = args[0] as string;
    const named = typeof args[args.length - 1] === "object" ? (args[args.length - 1] as Record<string, string>) : undefined;
    const groups = args.slice(1, named ? -3 : -2) as (string | undefined)[];
    return o.replace.replace(/\$(\$|&|\d{1,2}|<([^>]+)>)/g, (tok, what: string, name?: string) => {
      if (what === "$") return "$";
      if (what === "&") return m;
      if (name) return named?.[name] ?? "";
      const i = Number(what);
      return i >= 1 && i <= groups.length ? (groups[i - 1] ?? "") : tok;
    });
  });
  return { output, count };
}

// ── HTML to plain text ───────────────────────────────────────────────────

const ENTITY: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", copy: "©", reg: "®", hellip: "…", mdash: "—", ndash: "–", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", bull: "•", middot: "·" };

/**
 * Plain text from HTML without running or loading anything: scripts, styles
 * and comments are dropped, block elements become line breaks, list items
 * get a bullet, and entities are decoded.
 */
export function stripHtml(html: string, { keepLinks = false, bullets = true } = {}): string {
  let s = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style|noscript|template|head|svg|iframe)\b[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n");
  if (keepLinks) s = s.replace(/<a\b[^>]*?href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_, href: string, inner: string) => `${inner} (${href})`);
  s = s.replace(/<li\b[^>]*>/gi, bullets ? "\n• " : "\n").replace(/<\/li\s*>/gi, "");
  s = s
    .replace(/<\/?(p|div|section|article|header|footer|main|aside|nav|h[1-6]|ul|ol|tr|table|thead|tbody|blockquote|pre|figure|figcaption|dl|dt|dd|hr|form|fieldset|address)\b[^>]*>/gi, "\n")
    .replace(/<\/t[dh]>\s*<t[dh]\b[^>]*>/gi, "\t")
    .replace(/<[^>]+>/g, "")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, b: string) => {
      if (b[0] === "#") {
        const cp = b[1].toLowerCase() === "x" ? parseInt(b.slice(2), 16) : parseInt(b.slice(1), 10);
        return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : m;
      }
      return ENTITY[b] ?? m;
    });
  return s
    .split("\n")
    .map((l) => l.replace(/[ \t ]+/g, (w) => (w.includes("\t") ? "\t" : " ")).trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// ── Quotes ───────────────────────────────────────────────────────────────

/** Curly quotes, primes and similar marks → plain ASCII quotes; optionally dashes and ellipses too. */
export function straightenQuotes(text: string, { dashes = false, ellipsis = false } = {}): { output: string; count: number } {
  let count = 0;
  const swap = (re: RegExp, to: string) => (s: string) =>
    s.replace(re, () => {
      count++;
      return to;
    });
  let out = swap(/[‘’‚‛′‹›`´]/g, "'")(text);
  out = swap(/[“”„‟″«»]/g, '"')(out);
  if (dashes) out = swap(/[–—―]/g, "-")(out);
  if (ellipsis) out = swap(/…/g, "...")(out);
  return { output: out, count };
}

/** Straight quotes → typographic ones (opening after a space or bracket, closing elsewhere). */
export function curlyQuotes(text: string): string {
  return text
    .replace(/(^|[\s(\[{“‘—–-])"/gm, "$1“")
    .replace(/"/g, "”")
    .replace(/(^|[\s(\[{“‘—–-])'/gm, "$1‘")
    .replace(/'/g, "’");
}

// ── Invisible characters ─────────────────────────────────────────────────

export interface HiddenChar {
  char: string;
  name: string;
  count: number;
}

/** Counts the invisible and unusual spacing characters in a text. */
export function hiddenChars(text: string): HiddenChar[] {
  const counts = new Map<string, number>();
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (INVISIBLE[ch] || isTagChar(cp) || (cp < 32 && ch !== "\n" && ch !== "\t" && ch !== "\r")) counts.set(ch, (counts.get(ch) ?? 0) + 1);
  }
  return [...counts]
    .map(([char, count]) => {
      const cp = char.codePointAt(0)!;
      return { char, count, name: INVISIBLE[char] ?? (isTagChar(cp) ? "Tag character (hidden text)" : `Control character U+${cp.toString(16).toUpperCase().padStart(4, "0")}`) };
    })
    .sort((a, b) => b.count - a.count);
}

/** Text with whitespace drawn as visible marks: · space, → tab, ¶ line end, ⍽ no-break space, ⟦ZWSP⟧ for zero-width. */
export function visualizeWhitespace(text: string, { spaces = true } = {}): string {
  let out = "";
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (ch === " ") out += spaces ? "·" : " ";
    else if (ch === "\t") out += "→\t";
    else if (ch === "\n") out += "¶\n";
    else if (ch === "\r") out += "␍";
    else if (ch === " " || ch === " ") out += "⍽";
    else if (isTagChar(cp)) out += `⟦TAG ${cp > 0xe001f && cp < 0xe007f ? String.fromCharCode(cp - 0xe0000) : "?"}⟧`;
    else if (INVISIBLE[ch]) out += `⟦U+${cp.toString(16).toUpperCase().padStart(4, "0")}⟧`;
    else if (cp < 32) out += `⟦U+${cp.toString(16).toUpperCase().padStart(4, "0")}⟧`;
    else out += ch;
  }
  return out;
}

// ── Clean-up ─────────────────────────────────────────────────────────────

export interface CleanOptions {
  /** Zero-width, bidirectional, tag and other invisible characters. */
  invisible: boolean;
  /** No-break and other unusual spaces → plain spaces. */
  normalizeSpaces: boolean;
  trimLines: boolean;
  collapseSpaces: boolean;
  /** At most one blank line in a row. */
  collapseBlankLines: boolean;
  removeBlankLines: boolean;
  straightQuotes: boolean;
  /** Joins lines broken in the middle of sentences (text copied from PDFs). */
  joinBrokenLines: boolean;
  dedupe: boolean;
  sort: boolean;
}

const INVISIBLE_RE = /[­͏؜ᅟᅠ᠎​-‏‪-‮⁠-⁤⁦-⁩ㅤ﻿]|[\u{e0000}-\u{e007f}]/gu;
const ODD_SPACE_RE = /[  -   　]/g;

export function cleanText(text: string, o: CleanOptions): { output: string; changes: string[] } {
  const changes: string[] = [];
  const note = (before: string, after: string, label: string) => {
    if (before !== after) changes.push(label);
    return after;
  };
  let s = text.replace(/\r\n?/g, "\n");
  if (o.invisible) s = note(s, s.replace(INVISIBLE_RE, ""), "removed invisible characters");
  if (o.normalizeSpaces) s = note(s, s.replace(ODD_SPACE_RE, " "), "replaced unusual spaces");
  if (o.straightQuotes) s = note(s, straightenQuotes(s).output, "straightened quotes");
  if (o.joinBrokenLines) s = note(s, s.replace(/([^\n.!?:;])\n(?=[a-z\p{Ll}])/gu, "$1 ").replace(/(\p{L})-\n(\p{Ll})/gu, "$1$2"), "joined broken lines");
  if (o.collapseSpaces) s = note(s, collapseSpaces(s, false), "collapsed repeated spaces");
  if (o.trimLines) s = note(s, trimLines(s), "trimmed lines");
  if (o.removeBlankLines) s = note(s, removeEmptyLines(s), "removed blank lines");
  else if (o.collapseBlankLines) s = note(s, s.replace(/\n[ \t]*\n(?:[ \t]*\n)+/g, "\n\n"), "collapsed blank lines");
  if (o.dedupe) s = note(s, dedupeLines(s, { caseSensitive: true, trim: true, keepBlank: true, removeAll: false }).output, "removed duplicate lines");
  if (o.sort) s = note(s, sortLines(s, { by: "natural", descending: false, caseSensitive: false, ignoreLeading: true, removeEmpty: false }), "sorted lines");
  return { output: s.replace(/^\n+|\n+$/g, ""), changes };
}

/**
 * Tidies a prompt before sending it to an AI model: hidden Unicode (which can
 * carry instructions you can't see) is removed and reported, spacing and
 * quotes are normalised, and blank lines are collapsed.
 */
export function cleanPrompt(text: string, { quotes = true, markdown = false } = {}): { output: string; hidden: HiddenChar[] } {
  const hidden = hiddenChars(text).filter((h) => h.char !== "\t" && h.char !== "\r");
  let s = cleanText(text, {
    invisible: true,
    normalizeSpaces: true,
    trimLines: true,
    collapseSpaces: false,
    collapseBlankLines: true,
    removeBlankLines: false,
    straightQuotes: quotes,
    joinBrokenLines: false,
    dedupe: false,
    sort: false,
  }).output;
  s = s.replace(/[ \t]{2,}/g, " ");
  if (markdown) s = s.replace(/\*\*([^*\n]+)\*\*/g, "$1").replace(/__([^_\n]+)__/g, "$1").replace(/^#{1,6}\s+/gm, "").replace(/`([^`\n]+)`/g, "$1");
  return { output: s, hidden };
}

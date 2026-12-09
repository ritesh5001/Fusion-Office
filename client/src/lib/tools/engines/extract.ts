/**
 * Pulls things out of text: URLs, email addresses, phone numbers (India
 * aware), numbers, hashtags, mentions, Markdown links and regex matches.
 */

export interface Found {
  value: string;
  index: number;
}

export interface ListOptions {
  unique: boolean;
  sort: boolean;
}

/** Applies "unique" (case-insensitive, first spelling kept) and "sort" to found values. */
export function finish(values: string[], o: ListOptions, key: (v: string) => string = (v) => v.toLowerCase()): string[] {
  let out = values;
  if (o.unique) {
    const seen = new Set<string>();
    out = out.filter((v) => {
      const k = key(v);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }
  if (o.sort) out = [...out].sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }));
  return out;
}

const all = (text: string, re: RegExp, pick: (m: RegExpExecArray) => string | null = (m) => m[0]): Found[] => {
  const out: Found[] = [];
  for (const m of text.matchAll(re)) {
    const v = pick(m as RegExpExecArray);
    if (v) out.push({ value: v, index: m.index! });
  }
  return out;
};

// ── URLs ─────────────────────────────────────────────────────────────────

/** Strips punctuation that ends a sentence, and a ) that closes a bracket opened before the link. */
export function trimUrl(url: string): string {
  let u = url.replace(/[.,;:!?'"’”]+$/, "");
  while (u.endsWith(")") && (u.match(/\(/g)?.length ?? 0) < (u.match(/\)/g)?.length ?? 0)) u = u.slice(0, -1).replace(/[.,;:!?'"]+$/, "");
  return u;
}

export function extractUrls(text: string): Found[] {
  return all(text, /\b(?:https?:\/\/|ftp:\/\/|www\.)[^\s<>"'`{}|\\^\[\]]+/gi, (m) => trimUrl(m[0]));
}

// ── Email addresses ──────────────────────────────────────────────────────

export function extractEmails(text: string): Found[] {
  return all(text, /(?<![\w.+-])[A-Za-z0-9](?:[A-Za-z0-9._%+-]{0,62}[A-Za-z0-9_%+-])?@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,24}\b/g, (m) => m[0].replace(/\.+$/, ""));
}

// ── Phone numbers ────────────────────────────────────────────────────────

export interface Phone {
  value: string;
  index: number;
  /** +91XXXXXXXXXX style, when the country is known. */
  e164: string | null;
  kind: "India mobile" | "India landline" | "International";
}

const digitsOf = (s: string) => s.replace(/\D/g, "");

/**
 * Indian mobiles (+91 / 0 / none, then 10 digits starting 6–9), Indian
 * landlines with an STD code (0XX-XXXXXXXX) and international numbers written
 * with a + and country code. Digit runs that are part of longer numbers
 * (order IDs, card numbers) are skipped.
 */
export function extractPhones(text: string): Phone[] {
  const out: Phone[] = [];
  const re = /(?<![\w+])(?:\+|00)?\d[\d\s().-]{6,18}\d(?!\w)/g;
  for (const m of text.matchAll(re)) {
    const raw = m[0].trim();
    // A phone number's digits are separated by single spaces, dashes or dots, not by runs of other text.
    if (/\s{2,}|[.-]{2,}/.test(raw)) continue;
    let d = digitsOf(raw);
    const plus = raw.startsWith("+") || raw.startsWith("00");
    if (raw.startsWith("00")) d = d.slice(2);
    let phone: Phone | null = null;
    if ((plus && d.startsWith("91") && d.length === 12 && /^[6-9]/.test(d.slice(2))) || (!plus && d.length === 12 && d.startsWith("91") && /^[6-9]/.test(d.slice(2)))) {
      phone = { value: raw, index: m.index!, e164: `+${d}`, kind: "India mobile" };
    } else if (!plus && d.length === 11 && d.startsWith("0") && /^[6-9]/.test(d.slice(1))) {
      phone = { value: raw, index: m.index!, e164: `+91${d.slice(1)}`, kind: "India mobile" };
    } else if (!plus && d.length === 10 && /^[6-9]/.test(d)) {
      phone = { value: raw, index: m.index!, e164: `+91${d}`, kind: "India mobile" };
    } else if (!plus && d.length === 11 && d.startsWith("0") && /[\s-]/.test(raw)) {
      phone = { value: raw, index: m.index!, e164: `+91${d.slice(1)}`, kind: "India landline" };
    } else if (plus && d.length >= 8 && d.length <= 15) {
      phone = { value: raw, index: m.index!, e164: `+${d}`, kind: "International" };
    }
    if (phone) out.push(phone);
  }
  return out;
}

// ── Numbers ──────────────────────────────────────────────────────────────

export interface NumberFound extends Found {
  number: number;
}

/**
 * Numbers with optional sign, decimals and thousands separators in Indian
 * (1,00,000) or international (100,000) grouping. Digits inside words
 * ("COVID19", "A4") aren't numbers.
 */
export function extractNumbers(text: string, { integersOnly = false } = {}): NumberFound[] {
  const re = /(?<![\p{L}\d.,])[-−+]?(?:\d{1,3}(?:,\d{2})*,\d{3}|\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?![\p{L}\d]|[.,]\d)/gu;
  const out: NumberFound[] = [];
  for (const m of text.matchAll(re)) {
    const v = m[0];
    if (integersOnly && v.includes(".")) continue;
    out.push({ value: v, index: m.index!, number: Number(v.replace(/,/g, "").replace("−", "-")) });
  }
  return out;
}

// ── Social ───────────────────────────────────────────────────────────────

export const extractHashtags = (text: string) => all(text, /(?<![\p{L}\p{N}_&#/])#([\p{L}\p{M}\p{N}_]*\p{L}[\p{L}\p{M}\p{N}_]*)/gu);

/** @handles, not the @ in email addresses. A trailing dot ends the sentence, not the handle. */
export const extractMentions = (text: string) => all(text, /(?<![\p{L}\p{N}_.@])@([A-Za-z0-9_](?:[A-Za-z0-9_.]{0,28}[A-Za-z0-9_])?)(?![A-Za-z0-9_]*@)/gu);

// ── Markdown links ───────────────────────────────────────────────────────

export interface MdLink {
  type: "link" | "image" | "reference" | "definition" | "autolink";
  text: string;
  url: string;
  line: number;
}

/** Every link and image in Markdown: inline, reference-style, definitions and <autolinks>. Code blocks are skipped. */
export function extractMarkdownLinks(md: string): MdLink[] {
  const out: MdLink[] = [];
  const defs = new Map<string, string>();
  let fence = false;
  const lines = md.split("\n");
  // Reference definitions first, so [text][ref] can show its URL.
  lines.forEach((l) => {
    const d = /^\s{0,3}\[([^\]]+)\]:\s*<?(\S+?)>?(?:\s+["'(].*["')])?\s*$/.exec(l);
    if (d) defs.set(d[1].toLowerCase(), d[2]);
  });
  lines.forEach((line, i) => {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence;
    if (fence || /^\s*(```|~~~)/.test(line)) return;
    const n = i + 1;
    const plain = line.replace(/`[^`]*`/g, (c) => " ".repeat(c.length));
    const def = /^\s{0,3}\[([^\]]+)\]:\s*<?(\S+?)>?(?:\s+["'(].*["')])?\s*$/.exec(plain);
    if (def) {
      out.push({ type: "definition", text: def[1], url: def[2], line: n });
      return;
    }
    for (const m of plain.matchAll(/(!?)\[((?:[^\[\]]|\[[^\]]*\])*)\]\(\s*<?([^)\s>]+)>?(?:\s+["'][^"']*["'])?\s*\)/g)) {
      out.push({ type: m[1] ? "image" : "link", text: m[2], url: m[3], line: n });
    }
    for (const m of plain.matchAll(/(?<![!\]])\[([^\]]+)\]\[([^\]]*)\]/g)) {
      const ref = (m[2] || m[1]).toLowerCase();
      out.push({ type: "reference", text: m[1], url: defs.get(ref) ?? `[${m[2] || m[1]}] (not defined)`, line: n });
    }
    for (const m of plain.matchAll(/<((?:https?|ftp):\/\/[^>\s]+|[^@>\s]+@[^>\s]+\.[a-z]{2,})>/gi)) {
      out.push({ type: "autolink", text: m[1], url: m[1].includes("@") && !m[1].includes("://") ? `mailto:${m[1]}` : m[1], line: n });
    }
  });
  return out;
}

// ── Regular expressions ──────────────────────────────────────────────────

/** Builds a RegExp, with a plain-language message when the pattern is invalid. */
export function makeRegex(pattern: string, flags: string): RegExp {
  try {
    return new RegExp(pattern, flags.includes("g") ? flags : `${flags}g`);
  } catch (e) {
    const msg = e instanceof Error ? e.message.replace(/^Invalid regular expression: \/.*\/[a-z]*: /, "") : "Invalid pattern";
    throw new Error(`This pattern isn't valid: ${msg}.`);
  }
}

export interface Match {
  match: string;
  index: number;
  groups: (string | undefined)[];
  named?: Record<string, string | undefined>;
}

/** All matches (at most `limit`), stepping past empty matches so it can't loop forever. */
export function regexMatches(text: string, re: RegExp, limit = 10000): Match[] {
  const out: Match[] = [];
  const r = new RegExp(re.source, re.flags.includes("g") ? re.flags : `${re.flags}g`);
  let m: RegExpExecArray | null;
  while ((m = r.exec(text)) && out.length < limit) {
    out.push({ match: m[0], index: m.index, groups: m.slice(1), named: m.groups ? { ...m.groups } : undefined });
    if (m[0] === "") r.lastIndex += r.unicode || r.unicodeSets ? Math.max(1, String.fromCodePoint(text.codePointAt(r.lastIndex) ?? 0).length) : 1;
  }
  return out;
}

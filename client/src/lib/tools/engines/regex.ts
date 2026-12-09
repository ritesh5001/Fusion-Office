/**
 * Regex tester engine. Patterns people type can backtrack for minutes
 * ("(a+)+$" on a long line), so in the browser they run in a Web Worker
 * that's stopped after a time limit; the page never freezes.
 */

export interface RegexMatch {
  match: string;
  index: number;
  groups: (string | null)[];
  named: Record<string, string | null> | null;
}

export interface RegexRun {
  matches: RegexMatch[];
  /** More matches than the limit: only the first ones are listed. */
  truncated: boolean;
  replaced: string | null;
  parts: string[] | null;
  groupNames: string[];
}

export interface RegexJob {
  pattern: string;
  flags: string;
  text: string;
  replace: string | null;
  split: boolean;
  limit: number;
}

/**
 * Runs a pattern over text. Self-contained (no imports, no outer variables) so
 * it can be turned into a worker with Function.prototype.toString.
 */
export function runRegex(job: RegexJob): RegexRun {
  const flags = job.flags.includes("g") ? job.flags : job.flags + "g";
  const re = new RegExp(job.pattern, flags);
  const matches: RegexMatch[] = [];
  let truncated = false;
  let m: RegExpExecArray | null;
  while ((m = re.exec(job.text))) {
    if (matches.length >= job.limit) {
      truncated = true;
      break;
    }
    const named: Record<string, string | null> | null = m.groups ? {} : null;
    if (m.groups && named) for (const k of Object.keys(m.groups)) named[k] = m.groups[k] ?? null;
    matches.push({ match: m[0], index: m.index, groups: m.slice(1).map((g) => (g === undefined ? null : g)), named });
    // An empty match would match again at the same place: step past it (a whole character in u/v mode).
    if (m[0] === "") {
      const cp = job.text.codePointAt(re.lastIndex);
      re.lastIndex += (flags.includes("u") || flags.includes("v")) && cp !== undefined && cp > 0xffff ? 2 : 1;
    }
  }
  const groupNames: string[] = [];
  const nameRe = /\(\?<([A-Za-z_$][\w$]*)>/g;
  let n: RegExpExecArray | null;
  while ((n = nameRe.exec(job.pattern))) groupNames.push(n[1]);
  const once = new RegExp(job.pattern, job.flags);
  return {
    matches,
    truncated,
    replaced: job.replace == null ? null : job.text.replace(job.flags.includes("g") ? re : once, job.replace),
    parts: job.split ? job.text.split(new RegExp(job.pattern, job.flags.replace("g", ""))) : null,
    groupNames,
  };
}

/** Explains a RegExp syntax error in plain words. */
export function regexError(pattern: string, flags: string): string | null {
  try {
    new RegExp(pattern, flags);
    return null;
  } catch (e) {
    const raw = e instanceof Error ? e.message : String(e);
    if (/flags/i.test(raw)) return `“${flags}” has a flag that isn't allowed or is repeated. Use g, i, m, s, u, v, y or d.`;
    return raw.replace(/^Invalid regular expression: \/.*\/[a-z]*: /, "").replace(/^./, (c) => c.toUpperCase()) + ".";
  }
}

export class RegexTimeout extends Error {}
/** A newer run replaced this one before it finished. */
export class RegexCancelled extends Error {}

let worker: Worker | null = null;
let workerUrl: string | null = null;
let seq = 0;
let running: { stop: () => void } | null = null;

/**
 * Runs `runRegex` in a Web Worker, giving up after `timeoutMs` (and replacing
 * the worker, since a runaway pattern can't be stopped any other way). A new
 * run stops one that's still going, so a slow old pattern never delays the next.
 */
export function runRegexInWorker(job: RegexJob, timeoutMs = 1000): Promise<RegexRun> {
  if (typeof Worker === "undefined") return Promise.resolve(runRegex(job));
  running?.stop();
  workerUrl ??= URL.createObjectURL(new Blob([`const runRegex = ${runRegex.toString()};\nonmessage = (e) => { try { postMessage({ id: e.data.id, ok: runRegex(e.data.job) }); } catch (err) { postMessage({ id: e.data.id, error: String(err && err.message || err) }); } };`], { type: "text/javascript" }));
  worker ??= new Worker(workerUrl);
  const w = worker;
  const id = ++seq;
  return new Promise((resolve, reject) => {
    const kill = () => {
      w.terminate();
      if (worker === w) worker = null;
    };
    const done = () => {
      clearTimeout(timer);
      w.removeEventListener("message", onMessage);
      if (running === self) running = null;
    };
    const self = {
      stop: () => {
        done();
        kill();
        reject(new RegexCancelled("Replaced by a newer run."));
      },
    };
    const timer = setTimeout(() => {
      done();
      kill();
      reject(new RegexTimeout("This pattern took more than a second and was stopped. It probably backtracks a lot: nested quantifiers like (a+)+ or (.*)* are the usual cause."));
    }, timeoutMs);
    const onMessage = (e: MessageEvent<{ id: number; ok?: RegexRun; error?: string }>) => {
      if (e.data.id !== id) return;
      done();
      if (e.data.error) reject(new Error(e.data.error));
      else resolve(e.data.ok!);
    };
    running = self;
    w.addEventListener("message", onMessage);
    w.postMessage({ id, job });
  });
}

// ── Pattern library ──────────────────────────────────────────────────────

export interface Pattern {
  id: string;
  name: string;
  group: "web" | "india" | "numbers" | "dates" | "text" | "code";
  pattern: string;
  flags: string;
  description: string;
  matches: string[];
  rejects: string[];
}

/**
 * Patterns for whole values (anchored with ^…$). Each lists strings it must
 * and mustn't match; the test suite checks every one.
 */
export const PATTERNS: Pattern[] = [
  { id: "email", name: "Email address", group: "web", pattern: "^[A-Za-z0-9._%+-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*\\.[A-Za-z]{2,}$", flags: "", description: "A practical check for most real addresses. The full email standard allows more, but no form should accept those.", matches: ["asha.verma@example.co.in", "a+tag@mail.com"], rejects: ["a@b", "no spaces@x.com", "@example.com"] },
  { id: "url", name: "URL (http or https)", group: "web", pattern: "^https?:\\/\\/[^\\s/$.?#][^\\s]*$", flags: "i", description: "A web address starting with http:// or https://.", matches: ["https://example.com/path?q=1", "http://localhost:3000"], rejects: ["example.com", "ftp://x.org", "https:// spaced.com"] },
  { id: "domain", name: "Domain name", group: "web", pattern: "^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z]{2,63}$", flags: "i", description: "A host name such as example.com or mail.example.co.in, without http://.", matches: ["example.com", "sub.example.co.in"], rejects: ["-bad.com", "example", "exa mple.com"] },
  { id: "ipv4", name: "IPv4 address", group: "web", pattern: "^(?:(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)\\.){3}(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)$", flags: "", description: "Four numbers from 0 to 255, without leading zeros.", matches: ["192.168.1.1", "8.8.8.8", "255.255.255.255"], rejects: ["256.1.1.1", "1.2.3", "01.2.3.4"] },
  { id: "ipv6", name: "IPv6 address (full form)", group: "web", pattern: "^(?:[0-9a-f]{1,4}:){7}[0-9a-f]{1,4}$", flags: "i", description: "Eight groups of hex digits. Shortened forms with :: aren't covered by this simple pattern.", matches: ["2001:0db8:85a3:0000:0000:8a2e:0370:7334"], rejects: ["2001:db8::1", "12345::"] },
  { id: "slug", name: "URL slug", group: "web", pattern: "^[a-z0-9]+(?:-[a-z0-9]+)*$", flags: "", description: "Lower-case words joined by single hyphens.", matches: ["my-first-post", "page2"], rejects: ["My-Post", "double--hyphen", "-start"] },
  { id: "hex-color", name: "Hex colour", group: "web", pattern: "^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$", flags: "i", description: "#rgb, #rgba, #rrggbb or #rrggbbaa.", matches: ["#fff", "#1E90FF", "#1e90ff80"], rejects: ["fff", "#ggg", "#12345"] },
  { id: "mobile-in", name: "Indian mobile number", group: "india", pattern: "^(?:\\+91[\\s-]?|0)?[6-9]\\d{4}[\\s-]?\\d{5}$", flags: "", description: "10 digits starting 6–9, with an optional +91 or 0 in front.", matches: ["9876543210", "+91 98765 43210", "098765-43210"], rejects: ["5876543210", "98765432", "+91 98765 432101"] },
  { id: "pin-in", name: "Indian PIN code", group: "india", pattern: "^[1-9]\\d{2}\\s?\\d{3}$", flags: "", description: "Six digits; the first is never 0.", matches: ["400001", "110 001"], rejects: ["012345", "40001"] },
  { id: "pan", name: "PAN number", group: "india", pattern: "^[A-Z]{3}[ABCFGHLJPT][A-Z]\\d{4}[A-Z]$", flags: "", description: "Five letters, four digits, a letter. The fourth letter is the holder type (P for a person, C for a company…).", matches: ["ABCPE1234F", "AAACT1234Q"], rejects: ["ABCDE1234F", "abcpe1234f", "ABCP1234F"] },
  { id: "gstin", name: "GSTIN", group: "india", pattern: "^\\d{2}[A-Z]{3}[ABCFGHLJPT][A-Z]\\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$", flags: "", description: "15 characters: state code, PAN, entity number, Z, and a check character. (This checks the shape, not the check character.)", matches: ["27ABCPE1234F1Z5"], rejects: ["27ABCPE1234F1X5", "ABCPE1234F"] },
  { id: "ifsc", name: "IFSC code", group: "india", pattern: "^[A-Z]{4}0[A-Z0-9]{6}$", flags: "", description: "Four letters for the bank, a zero, then six characters for the branch.", matches: ["SBIN0001234", "HDFC0ABCD12"], rejects: ["SBIN1001234", "SBI0001234"] },
  { id: "aadhaar", name: "Aadhaar number (shape)", group: "india", pattern: "^[2-9]\\d{3}\\s?\\d{4}\\s?\\d{4}$", flags: "", description: "12 digits not starting with 0 or 1. A real check also needs the Verhoeff check digit.", matches: ["2345 6789 0123", "234567890123"], rejects: ["1234 5678 9012", "2345678901"] },
  { id: "vehicle-in", name: "Indian vehicle number", group: "india", pattern: "^[A-Z]{2}[\\s-]?\\d{1,2}[A-Z]?[\\s-]?[A-Z]{0,3}[\\s-]?\\d{4}$", flags: "", description: "State code, district number, series letters and a 4-digit number, e.g. MH 12 AB 1234.", matches: ["MH12AB1234", "DL 3C AB 1234", "KA-01-HH-1234"], rejects: ["12AB1234", "MH12AB123"] },
  { id: "upi", name: "UPI ID", group: "india", pattern: "^[A-Za-z0-9._-]{2,256}@[A-Za-z][A-Za-z0-9]{1,63}$", flags: "", description: "name@bank, as used for UPI payments.", matches: ["asha.verma@okaxis", "9876543210@ybl"], rejects: ["asha@", "@okaxis", "asha@ok axis"] },
  { id: "integer", name: "Whole number", group: "numbers", pattern: "^[-+]?\\d+$", flags: "", description: "Digits with an optional sign.", matches: ["42", "-7", "+0"], rejects: ["4.2", "1,000", ""] },
  { id: "decimal", name: "Decimal number", group: "numbers", pattern: "^[-+]?(?:\\d+\\.?\\d*|\\.\\d+)$", flags: "", description: "A number with or without a decimal part.", matches: ["3.14", "-0.5", ".5", "10"], rejects: ["1.2.3", "abc", "."] },
  { id: "indian-grouping", name: "Amount with Indian grouping", group: "numbers", pattern: "^\\d{1,2}(?:,\\d{2})*,\\d{3}(?:\\.\\d{1,2})?$|^\\d{1,3}(?:\\.\\d{1,2})?$", flags: "", description: "1,00,000 or 12,34,567.50 style amounts.", matches: ["1,00,000", "12,34,567.50", "999"], rejects: ["100,000", "1,0000"] },
  { id: "percent", name: "Percentage", group: "numbers", pattern: "^-?\\d+(?:\\.\\d+)?\\s?%$", flags: "", description: "A number followed by %.", matches: ["45%", "12.5 %", "-3%"], rejects: ["%45", "45"] },
  { id: "credit-card", name: "Card number (shape)", group: "numbers", pattern: "^(?:\\d{4}[\\s-]?){3}\\d{4}$|^\\d{4}[\\s-]?\\d{6}[\\s-]?\\d{5}$", flags: "", description: "16 digits in fours, or the 4-6-5 Amex layout. A real check also needs the Luhn checksum.", matches: ["4111 1111 1111 1111", "3782-822463-10005"], rejects: ["4111 1111 1111", "abcd efgh ijkl mnop"] },
  { id: "date-iso", name: "Date (YYYY-MM-DD)", group: "dates", pattern: "^\\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\\d|3[01])$", flags: "", description: "ISO 8601 dates. Checks the ranges, not that the day exists in that month (31 April passes).", matches: ["2026-12-09", "2024-02-29"], rejects: ["2026-13-01", "26-12-09", "2026/12/09"] },
  { id: "date-dmy", name: "Date (DD/MM/YYYY)", group: "dates", pattern: "^(?:0?[1-9]|[12]\\d|3[01])[/.-](?:0?[1-9]|1[0-2])[/.-]\\d{4}$", flags: "", description: "Day first, as written in India and the UK, with /, - or . between.", matches: ["09/12/2026", "9-12-2026", "31.01.2025"], rejects: ["12/31/2026", "2026/12/09"] },
  { id: "time-24", name: "Time (24-hour)", group: "dates", pattern: "^(?:[01]\\d|2[0-3]):[0-5]\\d(?::[0-5]\\d)?$", flags: "", description: "HH:MM or HH:MM:SS from 00:00 to 23:59.", matches: ["09:30", "23:59:59"], rejects: ["24:00", "9:30", "12:60"] },
  { id: "time-12", name: "Time (12-hour)", group: "dates", pattern: "^(?:0?[1-9]|1[0-2]):[0-5]\\d\\s?[AaPp][Mm]$", flags: "", description: "Times like 9:30 AM or 11:05pm.", matches: ["9:30 AM", "11:05pm"], rejects: ["13:00 PM", "9:30"] },
  { id: "password-strong", name: "Strong password rule", group: "text", pattern: "^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^A-Za-z0-9]).{12,}$", flags: "", description: "At least 12 characters with lower case, upper case, a digit and a symbol.", matches: ["Tr0ub4dor&3xyz"], rejects: ["password", "Short1!", "alllowercase123!"] },
  { id: "username", name: "Username", group: "text", pattern: "^[a-zA-Z][a-zA-Z0-9_.]{2,29}$", flags: "", description: "3–30 characters, starting with a letter: letters, digits, _ and .", matches: ["asha_v", "dev.ops2"], rejects: ["2fast", "ab", "has space"] },
  { id: "hashtag", name: "Hashtag", group: "text", pattern: "^#[\\p{L}\\p{M}\\p{N}_]*\\p{L}[\\p{L}\\p{M}\\p{N}_]*$", flags: "u", description: "# followed by letters, digits or underscores, with at least one letter (any language).", matches: ["#launch", "#ड्रीम", "#new_2026"], rejects: ["#2026", "hashtag", "#with space"] },
  { id: "whitespace-lines", name: "Blank or whitespace-only line", group: "text", pattern: "^\\s*$", flags: "m", description: "Use with the m flag to find empty lines in a document.", matches: ["", "   "], rejects: [" a "] },
  { id: "duplicate-word", name: "Repeated word", group: "text", pattern: "\\b(\\w+)\\s+\\1\\b", flags: "i", description: "A word written twice in a row, like “the the”.", matches: ["the the", "is IS"], rejects: ["the then", "the cat"] },
  { id: "html-tag", name: "HTML tag", group: "code", pattern: "<\\/?[a-z][a-z0-9-]*(?:\\s+[^<>]*)?\\/?>", flags: "i", description: "An opening, closing or self-closing tag. Regular expressions can't parse HTML fully; use them for quick searches.", matches: ["<p>", "</div>", '<img src="a.png" />'], rejects: ["< p>", "a < b"] },
  { id: "semver", name: "Version number (SemVer)", group: "code", pattern: "^(0|[1-9]\\d*)\\.(0|[1-9]\\d*)\\.(0|[1-9]\\d*)(?:-[0-9A-Za-z.-]+)?(?:\\+[0-9A-Za-z.-]+)?$", flags: "", description: "major.minor.patch with optional -pre-release and +build.", matches: ["1.0.0", "2.13.4-beta.1", "1.0.0+build.5"], rejects: ["1.0", "01.0.0", "v1.0.0"] },
  { id: "uuid", name: "UUID", group: "code", pattern: "^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$", flags: "i", description: "A UUID of versions 1 to 8 in the usual 8-4-4-4-12 layout.", matches: ["123e4567-e89b-12d3-a456-426614174000", "0190b6f4-6c2e-7c3a-9d1e-2f4a5b6c7d8e"], rejects: ["123e4567e89b12d3a456426614174000", "123e4567-e89b-02d3-a456-426614174000"] },
  { id: "jwt", name: "JWT (shape)", group: "code", pattern: "^[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]*$", flags: "", description: "Three Base64URL parts separated by dots. Doesn't check the signature.", matches: ["eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abc_-123"], rejects: ["only.two", "has space.a.b"] },
  { id: "hex", name: "Hexadecimal number", group: "code", pattern: "^(?:0x)?[0-9a-f]+$", flags: "i", description: "Hex digits with an optional 0x prefix.", matches: ["0xFF", "deadbeef"], rejects: ["0xG1", "xyz"] },
  { id: "trailing-space", name: "Trailing spaces", group: "code", pattern: "[ \\t]+$", flags: "gm", description: "Spaces or tabs at the end of lines (use Replace with nothing to remove them).", matches: ["code  ", "tab\t"], rejects: ["clean"] },
  { id: "env-var", name: "Environment variable line", group: "code", pattern: "^([A-Z_][A-Z0-9_]*)=(.*)$", flags: "m", description: "KEY=value lines from a .env file; group 1 is the name, group 2 the value.", matches: ["API_URL=https://x", "DEBUG="], rejects: ["lower=1", "1KEY=x"] },
];

export const PATTERN_GROUPS: { id: Pattern["group"]; label: string }[] = [
  { id: "web", label: "Web" },
  { id: "india", label: "India" },
  { id: "numbers", label: "Numbers" },
  { id: "dates", label: "Dates & times" },
  { id: "text", label: "Text" },
  { id: "code", label: "Code" },
];

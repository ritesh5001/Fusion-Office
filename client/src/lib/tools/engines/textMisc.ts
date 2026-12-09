/**
 * Smaller text engines: JSON flatten / unflatten, lorem ipsum and the text
 * redactor (built on the personal-data detector used for PDFs).
 */
import { detectPii, PII_LABEL, type PiiKind } from "../pii";

// ── JSON flatten ─────────────────────────────────────────────────────────

export interface FlattenOptions {
  separator: string;
  /** "dot": items.0.name; "brackets": items[0].name */
  arrays: "dot" | "brackets";
}

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };

/** Nested JSON → one level of "a.b.c" keys. Empty objects and arrays are kept as values so nothing is lost. */
export function flattenJson(value: Json, o: FlattenOptions): Record<string, Json> {
  const out: Record<string, Json> = {};
  const walk = (v: Json, path: string) => {
    if (Array.isArray(v) && v.length) {
      v.forEach((x, i) => walk(x, o.arrays === "brackets" ? `${path}[${i}]` : path ? `${path}${o.separator}${i}` : String(i)));
    } else if (v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length) {
      for (const [k, x] of Object.entries(v)) walk(x, path ? `${path}${o.separator}${k}` : k);
    } else out[path] = v;
  };
  walk(value, "");
  return out;
}

/** "a.b.c" keys → nested JSON. Numeric parts ("items.0" or "items[0]") become arrays. */
export function unflattenJson(flat: Record<string, Json>, o: FlattenOptions): Json {
  if (flat === null || typeof flat !== "object" || Array.isArray(flat)) throw new Error("Unflatten needs a JSON object whose keys are paths, like {\"a.b\": 1}.");
  let root: Json = {};
  const esc = o.separator.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  for (const [key, val] of Object.entries(flat)) {
    const parts = key
      .replace(/\[(\d+)\]/g, `${o.separator}$1`)
      .split(new RegExp(esc))
      .filter((p) => p !== "");
    if (!parts.length) {
      root = val;
      continue;
    }
    let node = root as Record<string, Json> | Json[];
    parts.forEach((p, i) => {
      const last = i === parts.length - 1;
      const nextIsIndex = !last && /^\d+$/.test(parts[i + 1]);
      const k = Array.isArray(node) ? Number(p) : p;
      const target = node as Record<string | number, Json>;
      if (last) target[k] = val;
      else {
        if (target[k] === undefined || target[k] === null || typeof target[k] !== "object") target[k] = nextIsIndex ? [] : {};
        node = target[k] as Record<string, Json> | Json[];
      }
    });
  }
  return root;
}

// ── Lorem ipsum ──────────────────────────────────────────────────────────

/** The classic passage from Cicero's "De finibus" (as typesetters have used it since the 1500s), then a word pool. */
export const LOREM_START = "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.";
const WORDS =
  "lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est laborum curabitur pretium tincidunt lacus nulla gravida orci a odio nullam varius turpis et commodo pharetra eros bibendum elit nec luctus magna felis sollicitudin mauris integer in mauris eu nibh euismod gravida duis ac tellus et risus vulputate vehicula donec lobortis risus a elit etiam tempor ut ullamcorper ligula eu tempor congue eros est euismod turpis id tincidunt sapien risus a quam maecenas fermentum consequat mi donec fermentum pellentesque malesuada nulla a mi duis sapien sem aliquet nec commodo eget consequat quis neque aliquam faucibus".split(
    " ",
  );

export interface LoremOptions {
  unit: "paragraphs" | "sentences" | "words";
  count: number;
  startWithLorem: boolean;
  /** Wrap paragraphs in <p> tags. */
  html: boolean;
}

/** Placeholder text. `rand` is injectable so tests (and server renders) are repeatable. */
export function lorem(o: LoremOptions, rand: () => number = Math.random): string {
  const pick = () => WORDS[Math.floor(rand() * WORDS.length)];
  const between = (a: number, b: number) => a + Math.floor(rand() * (b - a + 1));
  const sentence = () => {
    const n = between(7, 16);
    const ws = Array.from({ length: n }, pick);
    // A comma in about half the sentences, as in real prose.
    if (n > 9 && rand() < 0.5) ws[between(3, n - 4)] += ",";
    const s = ws.join(" ");
    return `${s[0].toUpperCase()}${s.slice(1)}.`;
  };
  const count = Math.max(1, Math.min(o.unit === "words" ? 5000 : o.unit === "sentences" ? 500 : 100, Math.floor(o.count) || 1));
  if (o.unit === "words") {
    const start = o.startWithLorem ? LOREM_START.replace(/[,.]/g, "").toLowerCase().split(" ") : [];
    const ws = [...start.slice(0, count), ...Array.from({ length: Math.max(0, count - start.length) }, pick)];
    const s = ws.join(" ");
    return `${s[0].toUpperCase()}${s.slice(1)}.`;
  }
  if (o.unit === "sentences") {
    const ss = Array.from({ length: count }, (_, i) => (i === 0 && o.startWithLorem ? LOREM_START : sentence()));
    return o.html ? `<p>${ss.join(" ")}</p>` : ss.join(" ");
  }
  const paras = Array.from({ length: count }, (_, i) => {
    const ss = Array.from({ length: between(4, 7) }, sentence);
    if (i === 0 && o.startWithLorem) ss[0] = LOREM_START;
    return ss.join(" ");
  });
  return o.html ? paras.map((p) => `<p>${p}</p>`).join("\n") : paras.join("\n\n");
}

// ── Redaction ────────────────────────────────────────────────────────────

export type RedactStyle = "block" | "label" | "mask";

export interface RedactOptions {
  kinds: PiiKind[];
  /** Extra words or names to hide, one per line (case-insensitive, whole words). */
  custom: string;
  style: RedactStyle;
}

export interface Redaction {
  output: string;
  counts: Partial<Record<PiiKind | "custom", number>>;
}

const LABEL: Record<PiiKind | "custom", string> = { aadhaar: "AADHAAR", pan: "PAN", card: "CARD", email: "EMAIL", phone: "PHONE", gstin: "GSTIN", ifsc: "IFSC", iban: "IBAN", custom: "REDACTED" };

function cover(value: string, kind: PiiKind | "custom", style: RedactStyle): string {
  if (style === "label") return `[${LABEL[kind]}]`;
  if (style === "mask") {
    // Keep the last 4 characters (or the email's domain) so people can still tell which one it was.
    if (kind === "email") return value.replace(/^[^@]+/, (m) => "•".repeat(Math.min(8, m.length)));
    const keep = value.replace(/\D/g, "").length >= 8 ? 4 : 0;
    let seen = 0;
    return value
      .split("")
      .reverse()
      .map((c) => (/[\p{L}\p{N}]/u.test(c) ? (seen++ < keep ? c : "•") : c))
      .reverse()
      .join("");
  }
  return [...value].map((c) => (/\s/.test(c) ? c : "█")).join("");
}

export function redactText(text: string, o: RedactOptions): Redaction {
  const counts: Redaction["counts"] = {};
  let out = text;
  const found = detectPii(text, o.kinds);
  // Longest first, so a number inside a longer match isn't replaced twice.
  const values = [...new Map(found.map((f) => [f.value, f.kind])).entries()].sort((a, b) => b[0].length - a[0].length);
  for (const [value, kind] of values) {
    const parts = out.split(value);
    if (parts.length > 1) {
      counts[kind] = (counts[kind] ?? 0) + parts.length - 1;
      out = parts.join(cover(value, kind, o.style));
    }
  }
  const words = o.custom
    .split("\n")
    .map((w) => w.trim())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  for (const w of words) {
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "giu");
    out = out.replace(re, (m) => {
      counts.custom = (counts.custom ?? 0) + 1;
      return cover(m, "custom", o.style);
    });
  }
  return { output: out, counts };
}

export const REDACT_KINDS: { kind: PiiKind; label: string }[] = (Object.keys(PII_LABEL) as PiiKind[]).map((kind) => ({ kind, label: PII_LABEL[kind] }));

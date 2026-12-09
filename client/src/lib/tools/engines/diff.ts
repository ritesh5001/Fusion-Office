/**
 * Comparing two texts: a line diff with word-level highlights inside changed
 * lines (jsdiff), and a structural JSON diff that ignores key order.
 */
import { diffArrays, diffWordsWithSpace } from "diff";

export interface DiffOptions {
  ignoreCase: boolean;
  /** Treat lines that differ only in spaces and tabs as equal. */
  ignoreWhitespace: boolean;
  /** Ignore blank lines on either side. */
  ignoreBlankLines: boolean;
}

export interface Part {
  text: string;
  /** "same" in both, "del" only on the left, "add" only on the right. */
  kind: "same" | "del" | "add";
}

export interface Row {
  kind: "same" | "del" | "add" | "change";
  left?: { n: number; text: string; parts?: Part[] };
  right?: { n: number; text: string; parts?: Part[] };
}

export interface DiffResult {
  rows: Row[];
  added: number;
  removed: number;
  changed: number;
  identical: boolean;
}

const norm = (o: DiffOptions) => (l: string) => {
  let s = l;
  if (o.ignoreWhitespace) s = s.replace(/[ \t]+/g, " ").trim();
  if (o.ignoreCase) s = s.toLowerCase();
  return s;
};

/** Word-level parts for a changed line pair. */
function wordParts(a: string, b: string): { left: Part[]; right: Part[] } {
  const left: Part[] = [];
  const right: Part[] = [];
  for (const c of diffWordsWithSpace(a, b)) {
    if (c.added) right.push({ text: c.value, kind: "add" });
    else if (c.removed) left.push({ text: c.value, kind: "del" });
    else {
      left.push({ text: c.value, kind: "same" });
      right.push({ text: c.value, kind: "same" });
    }
  }
  return { left, right };
}

export function diffText(a: string, b: string, o: DiffOptions): DiffResult {
  const split = (s: string) => (s === "" ? [] : s.replace(/\r\n?/g, "\n").replace(/\n$/, "").split("\n"));
  const A = split(a).map((text, i) => ({ text, n: i + 1 }));
  const B = split(b).map((text, i) => ({ text, n: i + 1 }));
  const keep = (l: { text: string }) => !(o.ignoreBlankLines && !l.text.trim());
  const fa = A.filter(keep);
  const fb = B.filter(keep);
  const key = norm(o);
  const chunks = diffArrays(
    fa.map((l) => key(l.text)),
    fb.map((l) => key(l.text)),
  );
  const rows: Row[] = [];
  let i = 0;
  let j = 0;
  let added = 0;
  let removed = 0;
  let changed = 0;
  for (let c = 0; c < chunks.length; c++) {
    const ch = chunks[c];
    const n = ch.count ?? ch.value.length;
    if (!ch.added && !ch.removed) {
      for (let k = 0; k < n; k++) rows.push({ kind: "same", left: fa[i++], right: fb[j++] });
      continue;
    }
    // A removal followed by an addition is shown as changed lines, side by side.
    const next = chunks[c + 1];
    if (ch.removed && next?.added) {
      const m = next.count ?? next.value.length;
      for (let k = 0; k < Math.max(n, m); k++) {
        const l = k < n ? fa[i++] : undefined;
        const r = k < m ? fb[j++] : undefined;
        if (l && r) {
          const p = wordParts(l.text, r.text);
          rows.push({ kind: "change", left: { ...l, parts: p.left }, right: { ...r, parts: p.right } });
          changed++;
        } else if (l) {
          rows.push({ kind: "del", left: l });
          removed++;
        } else if (r) {
          rows.push({ kind: "add", right: r });
          added++;
        }
      }
      c++;
      continue;
    }
    for (let k = 0; k < n; k++) {
      if (ch.removed) {
        rows.push({ kind: "del", left: fa[i++] });
        removed++;
      } else {
        rows.push({ kind: "add", right: fb[j++] });
        added++;
      }
    }
  }
  return { rows, added, removed, changed, identical: !added && !removed && !changed };
}

/** A unified diff ("-" and "+" lines) for copying into a review or ticket. */
export function unifiedDiff(r: DiffResult, nameA = "original", nameB = "changed"): string {
  const out = [`--- ${nameA}`, `+++ ${nameB}`];
  for (const row of r.rows) {
    if (row.kind === "same") out.push(`  ${row.left!.text}`);
    if (row.kind === "del" || row.kind === "change") out.push(`- ${row.left!.text}`);
    if (row.kind === "add" || row.kind === "change") out.push(`+ ${row.right!.text}`);
  }
  return out.join("\n");
}

// ── JSON ─────────────────────────────────────────────────────────────────

export interface JsonChange {
  path: string;
  kind: "added" | "removed" | "changed" | "type";
  before?: unknown;
  after?: unknown;
}

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };

const typeOf = (v: unknown) => (v === null ? "null" : Array.isArray(v) ? "array" : typeof v);
const keyPath = (base: string, k: string) => (/^[A-Za-z_$][\w$]*$/.test(k) ? (base ? `${base}.${k}` : k) : `${base}[${JSON.stringify(k)}]`);

/**
 * Every difference between two JSON values, by path ("items[2].price").
 * Object key order never counts as a change; array order does (unless
 * `ignoreArrayOrder`, which compares arrays as sets of values).
 */
export function diffJson(a: Json, b: Json, { ignoreArrayOrder = false } = {}, path = ""): JsonChange[] {
  const ta = typeOf(a);
  const tb = typeOf(b);
  if (ta !== tb) return [{ path: path || "(root)", kind: "type", before: a, after: b }];
  if (ta === "array") {
    const A = a as Json[];
    const B = b as Json[];
    if (ignoreArrayOrder) {
      const key = (v: Json) => JSON.stringify(sortKeys(v));
      const bk = B.map(key);
      const ak = A.map(key);
      const out: JsonChange[] = [];
      A.forEach((v, i) => !bk.includes(ak[i]) && out.push({ path: `${path}[${i}]`, kind: "removed", before: v }));
      B.forEach((v, i) => !ak.includes(bk[i]) && out.push({ path: `${path}[${i}]`, kind: "added", after: v }));
      return out;
    }
    const out: JsonChange[] = [];
    for (let i = 0; i < Math.max(A.length, B.length); i++) {
      if (i >= A.length) out.push({ path: `${path}[${i}]`, kind: "added", after: B[i] });
      else if (i >= B.length) out.push({ path: `${path}[${i}]`, kind: "removed", before: A[i] });
      else out.push(...diffJson(A[i], B[i], { ignoreArrayOrder }, `${path}[${i}]`));
    }
    return out;
  }
  if (ta === "object") {
    const A = a as Record<string, Json>;
    const B = b as Record<string, Json>;
    const out: JsonChange[] = [];
    for (const k of Object.keys(A)) {
      if (!(k in B)) out.push({ path: keyPath(path, k), kind: "removed", before: A[k] });
      else out.push(...diffJson(A[k], B[k], { ignoreArrayOrder }, keyPath(path, k)));
    }
    for (const k of Object.keys(B)) if (!(k in A)) out.push({ path: keyPath(path, k), kind: "added", after: B[k] });
    return out;
  }
  return Object.is(a, b) ? [] : [{ path: path || "(root)", kind: "changed", before: a, after: b }];
}

/** The same value with object keys sorted at every level (to compare or show two documents side by side). */
export function sortKeys(v: Json): Json {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v && typeof v === "object") return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys((v as Record<string, Json>)[k])]));
  return v;
}

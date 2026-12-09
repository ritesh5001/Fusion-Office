/**
 * CSV Studio engine: parse and write delimited text (RFC 4180 quoting), then
 * profile, clean, dedupe, fill, split, merge, sort, filter, validate and
 * summarise a table. Everything is a pure function over string cells.
 */

export type Delimiter = "," | ";" | "\t" | "|";
export const DELIMITERS: { value: Delimiter; label: string }[] = [
  { value: ",", label: "Comma" },
  { value: ";", label: "Semicolon" },
  { value: "\t", label: "Tab" },
  { value: "|", label: "Pipe" },
];
export const delimiterName = (d: string) => DELIMITERS.find((x) => x.value === d)?.label.toLowerCase() ?? JSON.stringify(d);

export interface Parsed {
  rows: string[][];
  delimiter: Delimiter;
  /** Set when a quoted field is never closed: the line it started on. */
  unclosedQuoteLine?: number;
}

/** Picks the delimiter that splits the first lines into the most consistent number of columns. */
export function detectDelimiter(text: string): Delimiter {
  const sample = text.slice(0, 64 * 1024);
  let best: Delimiter = ",";
  let bestScore = -1;
  for (const { value: d } of DELIMITERS) {
    const rows = parseWith(sample, d).rows.slice(0, 30).filter((r) => r.length > 1 || r[0] !== "");
    if (!rows.length) continue;
    const counts = rows.map((r) => r.length);
    const first = counts[0];
    if (first < 2) continue;
    const same = counts.filter((c) => c === first).length / counts.length;
    const score = same * 100 + Math.min(first, 50);
    if (score > bestScore) {
      bestScore = score;
      best = d;
    }
  }
  return best;
}

function parseWith(text: string, d: string): Parsed {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let i = 0;
  let line = 1;
  let quoted = false;
  let quoteStart = 0;
  const n = text.length;
  if (text.charCodeAt(0) === 0xfeff) i = 1;
  while (i < n) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 2;
          continue;
        }
        quoted = false;
        i++;
        continue;
      }
      if (c === "\n") line++;
      cell += c;
      i++;
      continue;
    }
    if (c === '"' && cell === "") {
      quoted = true;
      quoteStart = line;
      i++;
      continue;
    }
    if (c === d) {
      row.push(cell);
      cell = "";
      i++;
      continue;
    }
    if (c === "\r" || c === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      if (c === "\r" && text[i + 1] === "\n") i++;
      i++;
      line++;
      continue;
    }
    cell += c;
    i++;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return { rows, delimiter: d as Delimiter, unclosedQuoteLine: quoted ? quoteStart : undefined };
}

export function parseCsv(text: string, delimiter: Delimiter | "auto" = "auto"): Parsed {
  return parseWith(text, delimiter === "auto" ? detectDelimiter(text) : delimiter);
}

export interface WriteOptions {
  delimiter?: string;
  quote?: "needed" | "all";
  eol?: "\n" | "\r\n";
}

export function writeCsv(rows: string[][], o: WriteOptions = {}): string {
  const d = o.delimiter ?? ",";
  const eol = o.eol ?? "\n";
  const cell = (v: string) => (o.quote === "all" || v.includes(d) || v.includes('"') || v.includes("\n") || v.includes("\r") || /^\s|\s$/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return rows.map((r) => r.map(cell).join(d)).join(eol);
}

// ── Tables ───────────────────────────────────────────────────────────────

export interface Table {
  header: string[];
  rows: string[][];
}

/** Rows → table. Short rows are padded, so every row has as many cells as the widest one. */
export function toTable(rows: string[][], hasHeader: boolean): Table {
  const body = rows.filter((r, i) => !(i === rows.length - 1 && r.length === 1 && r[0] === ""));
  const width = Math.max(0, ...body.map((r) => r.length));
  const pad = (r: string[]) => (r.length < width ? [...r, ...Array(width - r.length).fill("")] : r);
  if (hasHeader && body.length) {
    const head = pad(body[0]).map((h, i) => h.trim() || `Column ${i + 1}`);
    return { header: head, rows: body.slice(1).map(pad) };
  }
  return { header: Array.from({ length: width }, (_, i) => `Column ${i + 1}`), rows: body.map(pad) };
}

export const tableRows = (t: Table, withHeader = true) => (withHeader ? [t.header, ...t.rows] : t.rows);

/** Rows whose cell count differs from the header, before padding. 1-based line numbers of data rows. */
export function raggedRows(rows: string[][], hasHeader: boolean): { row: number; cells: number; expected: number }[] {
  const body = rows.filter((r, i) => !(i === rows.length - 1 && r.length === 1 && r[0] === ""));
  if (!body.length) return [];
  const expected = body[0].length;
  const out: { row: number; cells: number; expected: number }[] = [];
  body.forEach((r, i) => {
    if (i === 0 && hasHeader) return;
    if (r.length !== expected && !(r.length === 1 && r[0] === "")) out.push({ row: i + 1, cells: r.length, expected });
  });
  return out;
}

// ── Types and profile ────────────────────────────────────────────────────

export type CellType = "empty" | "integer" | "number" | "boolean" | "date" | "email" | "url" | "text";

const NUM = /^[-+]?(\d{1,3}(,\d{3})+|\d+)?(\.\d+)?$/;
const DATE_ISO = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/;
const DATE_DMY = /^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const URLISH = /^https?:\/\/\S+$/i;

/** Number value of a cell, accepting thousands separators, ₹/$ and %; null if not a number. */
export function numberOf(v: string): number | null {
  const s = v.trim().replace(/^[₹$€£]\s?/, "").replace(/%$/, "");
  if (!s || !NUM.test(s) || s === "." || s === "-" || s === "+") return null;
  const n = Number(s.replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

export function cellType(v: string): CellType {
  const s = v.trim();
  if (!s) return "empty";
  const n = numberOf(s);
  if (n !== null) return Number.isInteger(n) && !s.includes(".") ? "integer" : "number";
  if (/^(true|false|yes|no)$/i.test(s)) return "boolean";
  if (DATE_ISO.test(s) || DATE_DMY.test(s)) return "date";
  if (EMAIL.test(s)) return "email";
  if (URLISH.test(s)) return "url";
  return "text";
}

/** Values treated as missing, besides empty cells. */
export const MISSING_WORDS = ["na", "n/a", "null", "none", "nil", "nan", "-", "--", "?", "undefined", "#n/a"];
export const isMissing = (v: string, words = true) => {
  const s = v.trim();
  return !s || (words && MISSING_WORDS.includes(s.toLowerCase()));
};

export interface ColumnProfile {
  index: number;
  name: string;
  type: CellType;
  /** Share of filled cells of each type. */
  types: Partial<Record<CellType, number>>;
  filled: number;
  missing: number;
  unique: number;
  min?: number;
  max?: number;
  mean?: number;
  median?: number;
  sum?: number;
  minLength: number;
  maxLength: number;
  top: [string, number][];
}

export function profileColumn(t: Table, index: number): ColumnProfile {
  const values = t.rows.map((r) => r[index] ?? "");
  const types: Partial<Record<CellType, number>> = {};
  const counts = new Map<string, number>();
  const nums: number[] = [];
  let missing = 0;
  let minLength = Infinity;
  let maxLength = 0;
  for (const v of values) {
    if (isMissing(v)) {
      missing++;
      continue;
    }
    const ty = cellType(v);
    types[ty] = (types[ty] ?? 0) + 1;
    const s = v.trim();
    counts.set(s, (counts.get(s) ?? 0) + 1);
    minLength = Math.min(minLength, s.length);
    maxLength = Math.max(maxLength, s.length);
    const n = numberOf(s);
    if (n !== null) nums.push(n);
  }
  const filled = values.length - missing;
  // The column's type: the most common, with integer+number counted as number.
  let type: CellType = "empty";
  if (filled) {
    const numeric = (types.integer ?? 0) + (types.number ?? 0);
    if (numeric / filled >= 0.9) type = types.number ? "number" : "integer";
    else {
      const [ty] = (Object.entries(types) as [CellType, number][]).sort((a, b) => b[1] - a[1])[0];
      type = ty;
    }
  }
  const out: ColumnProfile = {
    index,
    name: t.header[index],
    type,
    types,
    filled,
    missing,
    unique: counts.size,
    minLength: filled ? minLength : 0,
    maxLength,
    top: [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 5),
  };
  if ((type === "integer" || type === "number") && nums.length) {
    const sorted = [...nums].sort((a, b) => a - b);
    const sum = nums.reduce((a, b) => a + b, 0);
    const mid = sorted.length >> 1;
    out.min = sorted[0];
    out.max = sorted[sorted.length - 1];
    out.sum = sum;
    out.mean = sum / nums.length;
    out.median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  }
  return out;
}

export const profile = (t: Table) => t.header.map((_, i) => profileColumn(t, i));

// ── Clean ────────────────────────────────────────────────────────────────

export interface CleanOptions {
  trim: boolean;
  collapseSpaces: boolean;
  removeEmptyRows: boolean;
  removeEmptyColumns: boolean;
  headerCase: "keep" | "snake" | "title" | "lower";
  /** Replace "N/A", "null" and similar with empty cells. */
  blankMissingWords: boolean;
  stripInvisible: boolean;
}

export const CLEAN_DEFAULTS: CleanOptions = { trim: true, collapseSpaces: true, removeEmptyRows: true, removeEmptyColumns: true, headerCase: "keep", blankMissingWords: false, stripInvisible: true };

const words = (s: string) => s.replace(/([a-z])([A-Z])/g, "$1 $2").split(/[^\p{L}\p{N}]+/u).filter(Boolean);

export function cleanTable(t: Table, o: CleanOptions): { table: Table; changes: string[] } {
  let cellsChanged = 0;
  const fix = (v: string) => {
    let s = v;
    if (o.stripInvisible) s = s.replace(/[​-‍⁠﻿­]/g, "").replace(/ /g, " ");
    if (o.trim) s = s.trim();
    if (o.collapseSpaces) s = s.replace(/[ \t]{2,}/g, " ");
    if (o.blankMissingWords && isMissing(s)) s = "";
    if (s !== v) cellsChanged++;
    return s;
  };
  let rows = t.rows.map((r) => r.map(fix));
  let header = t.header.map((h) => {
    const s = o.trim ? h.trim().replace(/\s+/g, " ") : h;
    if (o.headerCase === "snake") return words(s).join("_").toLowerCase() || s;
    if (o.headerCase === "lower") return s.toLowerCase();
    if (o.headerCase === "title") return words(s).map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase()).join(" ") || s;
    return s;
  });
  const changes: string[] = [];
  if (cellsChanged) changes.push(`Tidied ${cellsChanged.toLocaleString("en-IN")} cells`);
  if (o.removeEmptyRows) {
    const before = rows.length;
    rows = rows.filter((r) => r.some((c) => c !== ""));
    if (before - rows.length) changes.push(`Removed ${(before - rows.length).toLocaleString("en-IN")} empty rows`);
  }
  if (o.removeEmptyColumns) {
    const keep = header.map((_, i) => rows.some((r) => r[i] !== ""));
    const dropped = header.filter((_, i) => !keep[i]);
    if (dropped.length && dropped.length < header.length) {
      header = header.filter((_, i) => keep[i]);
      rows = rows.map((r) => r.filter((_, i) => keep[i]));
      changes.push(`Removed ${dropped.length} empty column${dropped.length === 1 ? "" : "s"}: ${dropped.join(", ")}`);
    }
  }
  if (header.join() !== t.header.join() && o.headerCase !== "keep") changes.push("Renamed the headers");
  return { table: { header, rows }, changes };
}

// ── Duplicates ───────────────────────────────────────────────────────────

export interface DedupeOptions {
  /** Columns that make a row unique; empty means the whole row. */
  columns: number[];
  ignoreCase: boolean;
  ignoreSpaces: boolean;
  keep: "first" | "last";
}

export function findDuplicates(t: Table, o: DedupeOptions): { table: Table; removed: number; groups: { key: string; count: number; rows: number[] }[] } {
  const cols = o.columns.length ? o.columns : t.header.map((_, i) => i);
  const keyOf = (r: string[]) =>
    cols
      .map((i) => {
        let v = r[i] ?? "";
        if (o.ignoreSpaces) v = v.trim().replace(/\s+/g, " ");
        if (o.ignoreCase) v = v.toLowerCase();
        return v;
      })
      .join("\u0001");
  const seen = new Map<string, number[]>();
  t.rows.forEach((r, i) => {
    const k = keyOf(r);
    const list = seen.get(k);
    if (list) list.push(i);
    else seen.set(k, [i]);
  });
  const keepIdx = new Set<number>();
  const groups: { key: string; count: number; rows: number[] }[] = [];
  for (const [k, idx] of seen) {
    keepIdx.add(o.keep === "first" ? idx[0] : idx[idx.length - 1]);
    if (idx.length > 1) groups.push({ key: k.split("\u0001").join(" · "), count: idx.length, rows: idx.map((i) => i + 1) });
  }
  const rows = t.rows.filter((_, i) => keepIdx.has(i));
  return { table: { header: t.header, rows }, removed: t.rows.length - rows.length, groups: groups.sort((a, b) => b.count - a.count) };
}

// ── Missing values ───────────────────────────────────────────────────────

export type FillMode = "report" | "remove-rows" | "value" | "previous" | "mean" | "median" | "mode";

export interface MissingOptions {
  columns: number[];
  mode: FillMode;
  value: string;
  /** Count "N/A", "null" and similar as missing. */
  words: boolean;
}

export function handleMissing(t: Table, o: MissingOptions): { table: Table; perColumn: { name: string; missing: number }[]; rowsWithMissing: number; filled: number } {
  const cols = o.columns.length ? o.columns : t.header.map((_, i) => i);
  const miss = (v: string | undefined) => isMissing(v ?? "", o.words);
  const perColumn = cols.map((i) => ({ name: t.header[i], missing: t.rows.filter((r) => miss(r[i])).length }));
  const rowsWithMissing = t.rows.filter((r) => cols.some((i) => miss(r[i]))).length;
  if (o.mode === "report") return { table: t, perColumn, rowsWithMissing, filled: 0 };
  if (o.mode === "remove-rows") return { table: { header: t.header, rows: t.rows.filter((r) => !cols.some((i) => miss(r[i]))) }, perColumn, rowsWithMissing, filled: 0 };
  const fillValue = new Map<number, string>();
  for (const i of cols) {
    const present = t.rows.map((r) => r[i]).filter((v) => !miss(v));
    if (o.mode === "value") fillValue.set(i, o.value);
    else if (o.mode === "mean" || o.mode === "median") {
      const nums = present.map(numberOf).filter((n): n is number => n !== null).sort((a, b) => a - b);
      if (!nums.length) continue;
      const v = o.mode === "mean" ? nums.reduce((a, b) => a + b, 0) / nums.length : nums.length % 2 ? nums[nums.length >> 1] : (nums[(nums.length >> 1) - 1] + nums[nums.length >> 1]) / 2;
      fillValue.set(i, String(Math.round(v * 1e6) / 1e6));
    } else if (o.mode === "mode") {
      const c = new Map<string, number>();
      for (const v of present) c.set(v.trim(), (c.get(v.trim()) ?? 0) + 1);
      const top = [...c].sort((a, b) => b[1] - a[1])[0];
      if (top) fillValue.set(i, top[0]);
    }
  }
  let filled = 0;
  const last = new Map<number, string>();
  const rows = t.rows.map((r) =>
    r.map((v, i) => {
      if (!cols.includes(i)) return v;
      if (!miss(v)) {
        last.set(i, v);
        return v;
      }
      const f = o.mode === "previous" ? last.get(i) : fillValue.get(i);
      if (f === undefined) return v;
      filled++;
      return f;
    }),
  );
  return { table: { header: t.header, rows }, perColumn, rowsWithMissing, filled };
}

// ── Split and merge columns ──────────────────────────────────────────────

export interface SplitOptions {
  column: number;
  separator: string;
  /** Most parts to make; the rest stays in the last part. 0 = as many as needed. */
  limit: number;
  names: string;
  keepOriginal: boolean;
  trim: boolean;
}

export function splitColumn(t: Table, o: SplitOptions): { table: Table; parts: number } {
  const sep = o.separator === "\\t" ? "\t" : o.separator === "space" ? " " : o.separator;
  const split = (v: string) => {
    if (!sep) return [v];
    const parts = sep === " " ? v.trim().split(/\s+/) : v.split(sep);
    const out = o.limit > 0 && parts.length > o.limit ? [...parts.slice(0, o.limit - 1), parts.slice(o.limit - 1).join(sep)] : parts;
    return o.trim ? out.map((p) => p.trim()) : out;
  };
  const pieces = t.rows.map((r) => split(r[o.column] ?? ""));
  const parts = Math.max(1, ...pieces.map((p) => p.length));
  const given = o.names.split(",").map((s) => s.trim()).filter(Boolean);
  const base = t.header[o.column];
  const names = Array.from({ length: parts }, (_, i) => given[i] ?? `${base} ${i + 1}`);
  const at = o.column;
  const header = [...t.header.slice(0, at), ...(o.keepOriginal ? [base] : []), ...names, ...t.header.slice(at + 1)];
  const rows = t.rows.map((r, ri) => {
    const p = pieces[ri];
    const filled = Array.from({ length: parts }, (_, i) => p[i] ?? "");
    return [...r.slice(0, at), ...(o.keepOriginal ? [r[at]] : []), ...filled, ...r.slice(at + 1)];
  });
  return { table: { header, rows }, parts };
}

export interface MergeOptions {
  columns: number[];
  separator: string;
  name: string;
  skipEmpty: boolean;
  removeOriginals: boolean;
}

export function mergeColumns(t: Table, o: MergeOptions): Table {
  const cols = o.columns.filter((i) => i < t.header.length);
  if (cols.length < 2) return t;
  const sep = o.separator === "\\t" ? "\t" : o.separator;
  const merged = t.rows.map((r) => cols.map((i) => r[i] ?? "").filter((v) => !o.skipEmpty || v.trim() !== "").join(sep));
  const name = o.name.trim() || cols.map((i) => t.header[i]).join(" ");
  const at = Math.min(...cols);
  const keep = (i: number) => !o.removeOriginals || !cols.includes(i);
  const header: string[] = [];
  const rows: string[][] = t.rows.map(() => []);
  t.header.forEach((h, i) => {
    if (i === at) {
      header.push(name);
      rows.forEach((row, ri) => row.push(merged[ri]));
    }
    if (keep(i)) {
      header.push(h);
      rows.forEach((row, ri) => row.push(t.rows[ri][i] ?? ""));
    }
  });
  return { header, rows };
}

// ── Sort and filter ──────────────────────────────────────────────────────

export type FilterOp = "contains" | "not-contains" | "equals" | "not-equals" | "starts" | "ends" | "gt" | "gte" | "lt" | "lte" | "empty" | "not-empty" | "regex";
export const FILTER_OPS: { value: FilterOp; label: string; needsValue: boolean }[] = [
  { value: "contains", label: "contains", needsValue: true },
  { value: "not-contains", label: "doesn't contain", needsValue: true },
  { value: "equals", label: "is", needsValue: true },
  { value: "not-equals", label: "is not", needsValue: true },
  { value: "starts", label: "starts with", needsValue: true },
  { value: "ends", label: "ends with", needsValue: true },
  { value: "gt", label: ">", needsValue: true },
  { value: "gte", label: "≥", needsValue: true },
  { value: "lt", label: "<", needsValue: true },
  { value: "lte", label: "≤", needsValue: true },
  { value: "empty", label: "is empty", needsValue: false },
  { value: "not-empty", label: "is not empty", needsValue: false },
  { value: "regex", label: "matches regex", needsValue: true },
];

export interface Condition {
  column: number;
  op: FilterOp;
  value: string;
}

/** Compares numbers as numbers, ISO dates as dates, and everything else as text (natural order). */
export function compareCells(a: string, b: string): number {
  const na = numberOf(a);
  const nb = numberOf(b);
  if (na !== null && nb !== null) return na - nb;
  const ea = a.trim() === "";
  const eb = b.trim() === "";
  if (ea || eb) return ea === eb ? 0 : ea ? 1 : -1;
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

export function matches(cell: string, c: Condition, ignoreCase = true): boolean {
  const v = ignoreCase ? cell.toLowerCase() : cell;
  const q = ignoreCase ? c.value.toLowerCase() : c.value;
  switch (c.op) {
    case "contains":
      return v.includes(q);
    case "not-contains":
      return !v.includes(q);
    case "equals":
      return v.trim() === q.trim();
    case "not-equals":
      return v.trim() !== q.trim();
    case "starts":
      return v.trimStart().startsWith(q);
    case "ends":
      return v.trimEnd().endsWith(q);
    case "empty":
      return cell.trim() === "";
    case "not-empty":
      return cell.trim() !== "";
    case "regex":
      return new RegExp(c.value, ignoreCase ? "i" : "").test(cell);
    default: {
      if (cell.trim() === "") return false;
      const d = compareCells(cell, c.value);
      return c.op === "gt" ? d > 0 : c.op === "gte" ? d >= 0 : c.op === "lt" ? d < 0 : d <= 0;
    }
  }
}

export interface SortFilterOptions {
  conditions: Condition[];
  join: "all" | "any";
  sort: { column: number; dir: "asc" | "desc" }[];
  ignoreCase: boolean;
}

export function sortFilter(t: Table, o: SortFilterOptions): Table {
  const conds = o.conditions.filter((c) => c.column < t.header.length && (!FILTER_OPS.find((f) => f.value === c.op)?.needsValue || c.value !== ""));
  let rows = conds.length ? t.rows.filter((r) => (o.join === "all" ? conds.every((c) => matches(r[c.column] ?? "", c, o.ignoreCase)) : conds.some((c) => matches(r[c.column] ?? "", c, o.ignoreCase)))) : [...t.rows];
  const keys = o.sort.filter((s) => s.column < t.header.length);
  if (keys.length) {
    rows = rows
      .map((r, i) => ({ r, i }))
      .sort((a, b) => {
        for (const k of keys) {
          const d = compareCells(a.r[k.column] ?? "", b.r[k.column] ?? "");
          // Empty cells stay last either way.
          const ea = (a.r[k.column] ?? "").trim() === "";
          const eb = (b.r[k.column] ?? "").trim() === "";
          if (d !== 0) return ea || eb ? d : k.dir === "asc" ? d : -d;
        }
        return a.i - b.i;
      })
      .map((x) => x.r);
  }
  return { header: t.header, rows };
}

// ── Validate ─────────────────────────────────────────────────────────────

export type Rule = "any" | "required" | "integer" | "number" | "date" | "email" | "url" | "unique" | "regex" | "one-of" | "length";
export const RULES: { value: Rule; label: string; arg?: string }[] = [
  { value: "any", label: "Anything" },
  { value: "required", label: "Required" },
  { value: "integer", label: "Whole number" },
  { value: "number", label: "Number" },
  { value: "date", label: "Date" },
  { value: "email", label: "Email" },
  { value: "url", label: "URL" },
  { value: "unique", label: "Unique" },
  { value: "regex", label: "Matches regex", arg: "Pattern, e.g. ^[A-Z]{3}$" },
  { value: "one-of", label: "One of", arg: "Allowed values, comma separated" },
  { value: "length", label: "Length", arg: "Max, or min-max, e.g. 10 or 6-6" },
];

export interface ColumnRule {
  rule: Rule;
  arg: string;
  /** Also require a value (for the type rules). */
  required: boolean;
}

export interface Problem {
  row: number;
  column: string;
  value: string;
  message: string;
}

export function validate(t: Table, rules: Record<number, ColumnRule>, ragged: { row: number; cells: number; expected: number }[] = []): Problem[] {
  const out: Problem[] = ragged.map((r) => ({ row: r.row, column: "—", value: "", message: `Has ${r.cells} cells; the header has ${r.expected}` }));
  for (const [key, cr] of Object.entries(rules)) {
    const i = Number(key);
    const name = t.header[i];
    if (name === undefined) continue;
    const seen = new Map<string, number>();
    let re: RegExp | null = null;
    if (cr.rule === "regex" && cr.arg) {
      try {
        re = new RegExp(cr.arg);
      } catch {
        out.push({ row: 0, column: name, value: cr.arg, message: "The pattern isn't a valid regular expression" });
        continue;
      }
    }
    const allowed = cr.rule === "one-of" ? new Set(cr.arg.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean)) : null;
    const [lenMin, lenMax] = (() => {
      const m = cr.arg.match(/^\s*(\d+)\s*(?:-\s*(\d+))?\s*$/);
      if (!m) return [0, Infinity];
      return m[2] ? [Number(m[1]), Number(m[2])] : [0, Number(m[1])];
    })();
    t.rows.forEach((r, ri) => {
      const v = (r[i] ?? "").trim();
      const row = ri + 2;
      const push = (message: string) => out.push({ row, column: name, value: v, message });
      if (!v) {
        if (cr.rule === "required" || cr.required) push("Empty");
        return;
      }
      switch (cr.rule) {
        case "integer":
          if (cellType(v) !== "integer") push("Not a whole number");
          break;
        case "number":
          if (numberOf(v) === null) push("Not a number");
          break;
        case "date":
          if (cellType(v) !== "date" || (DATE_ISO.test(v) && Number.isNaN(Date.parse(v.slice(0, 10))))) push("Not a date (use YYYY-MM-DD or DD/MM/YYYY)");
          break;
        case "email":
          if (!EMAIL.test(v)) push("Not an email address");
          break;
        case "url":
          if (!URLISH.test(v)) push("Not a web address");
          break;
        case "unique": {
          const first = seen.get(v.toLowerCase());
          if (first) push(`Repeats row ${first}`);
          else seen.set(v.toLowerCase(), row);
          break;
        }
        case "regex":
          if (re && !re.test(v)) push(`Doesn't match ${cr.arg}`);
          break;
        case "one-of":
          if (allowed && allowed.size && !allowed.has(v.toLowerCase())) push("Not an allowed value");
          break;
        case "length":
          if (v.length < lenMin || v.length > lenMax) push(`Length ${v.length}, expected ${lenMin === lenMax ? lenMin : lenMin ? `${lenMin}–${lenMax}` : `up to ${lenMax}`}`);
          break;
      }
    });
  }
  return out.sort((a, b) => a.row - b.row);
}

/** A starting rule per column from its profile, so validation is useful before any setup. */
export function suggestRule(p: ColumnProfile): ColumnRule {
  const rule: Rule = p.type === "integer" ? "integer" : p.type === "number" ? "number" : p.type === "date" ? "date" : p.type === "email" ? "email" : p.type === "url" ? "url" : "any";
  return { rule, arg: "", required: false };
}

// ── Chart data ───────────────────────────────────────────────────────────

export type Aggregate = "count" | "sum" | "mean" | "min" | "max";

export interface ChartOptions {
  label: number;
  /** Column to aggregate; ignored for count. */
  value: number;
  agg: Aggregate;
  sort: "value" | "label" | "original";
  limit: number;
}

export function chartData(t: Table, o: ChartOptions): { label: string; value: number }[] {
  const groups = new Map<string, number[]>();
  const order: string[] = [];
  for (const r of t.rows) {
    const k = (r[o.label] ?? "").trim() || "(empty)";
    if (!groups.has(k)) {
      groups.set(k, []);
      order.push(k);
    }
    if (o.agg === "count") groups.get(k)!.push(1);
    else {
      const n = numberOf(r[o.value] ?? "");
      if (n !== null) groups.get(k)!.push(n);
    }
  }
  let out = order.map((label) => {
    const v = groups.get(label)!;
    const sum = v.reduce((a, b) => a + b, 0);
    const value = o.agg === "count" || o.agg === "sum" ? sum : !v.length ? 0 : o.agg === "mean" ? sum / v.length : o.agg === "min" ? Math.min(...v) : Math.max(...v);
    return { label, value };
  });
  if (o.sort === "value") out.sort((a, b) => b.value - a.value);
  else if (o.sort === "label") out.sort((a, b) => compareCells(a.label, b.label));
  if (o.limit > 0 && out.length > o.limit) {
    const rest = out.slice(o.limit - 1);
    const other = o.agg === "count" || o.agg === "sum" ? rest.reduce((a, b) => a + b.value, 0) : NaN;
    out = Number.isNaN(other) ? out.slice(0, o.limit) : [...out.slice(0, o.limit - 1), { label: `Other (${rest.length})`, value: other }];
  }
  return out;
}

// ── Format ───────────────────────────────────────────────────────────────

/** Columns padded with spaces into a plain-text table (for README files, emails and terminals). */
export function alignedText(t: Table, maxWidth = 40): string {
  const all = [t.header, ...t.rows];
  const cut = (s: string) => (s.length > maxWidth ? `${s.slice(0, maxWidth - 1)}…` : s).replace(/\s+/g, " ");
  const widths = t.header.map((_, i) => Math.max(...all.map((r) => cut(r[i] ?? "").length)));
  const numeric = t.header.map((_, i) => t.rows.length > 0 && t.rows.every((r) => !r[i]?.trim() || numberOf(r[i]) !== null));
  const line = (r: string[]) =>
    r
      .map((c, i) => (numeric[i] ? cut(c).padStart(widths[i]) : cut(c).padEnd(widths[i])))
      .join("  ")
      .trimEnd();
  return [line(t.header), widths.map((w) => "-".repeat(w)).join("  "), ...t.rows.map(line)].join("\n");
}

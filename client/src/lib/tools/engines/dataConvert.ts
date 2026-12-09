/**
 * Data format converters: CSV ⇄ JSON, JSON → TypeScript / JSON Schema / SQL,
 * Markdown tables, SQL IN lists, TOML ⇄ JSON, JSONPath and SVG → JSX.
 * TOML and JSONPath libraries load on first use.
 */
import { numberOf, parseCsv, toTable, writeCsv, type Delimiter } from "./csv";

export class DataError extends Error {
  constructor(
    message: string,
    public line?: number,
    public column?: number,
  ) {
    super(message);
  }
}

/** JSON.parse with the line and column of the mistake. */
export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const pos = Number(msg.match(/position (\d+)/)?.[1] ?? NaN);
    const lc = msg.match(/line (\d+) column (\d+)/);
    if (lc) throw new DataError(msg.replace(/ in JSON at.*$/, "").replace(/^JSON\.parse: /, ""), Number(lc[1]), Number(lc[2]));
    if (Number.isFinite(pos)) {
      const before = text.slice(0, pos).split("\n");
      throw new DataError(msg.replace(/ in JSON at position \d+.*$/, ""), before.length, before[before.length - 1].length + 1);
    }
    throw new DataError(msg);
  }
}

// ── CSV ⇄ JSON ───────────────────────────────────────────────────────────

export interface CsvToJsonOptions {
  delimiter: Delimiter | "auto";
  header: boolean;
  /** "123" → 123, "true" → true, "" → null. */
  types: boolean;
  shape: "objects" | "arrays" | "columns";
  /** "address.city" headers become nested objects. */
  nest: boolean;
  indent: number;
}

function typed(v: string): unknown {
  const s = v.trim();
  if (s === "") return null;
  if (/^(true|false)$/i.test(s)) return s.toLowerCase() === "true";
  if (/^null$/i.test(s)) return null;
  // Keep leading zeros ("007", phone numbers, PIN codes) as text.
  if (/^-?0\d/.test(s)) return v;
  if (/^-?\d+(\.\d+)?([eE][-+]?\d+)?$/.test(s)) {
    const n = Number(s);
    if (Number.isFinite(n) && (Number.isSafeInteger(n) || s.includes(".") || /e/i.test(s))) return n;
  }
  return v;
}

function setPath(obj: Record<string, unknown>, path: string, value: unknown) {
  const parts = path.split(".");
  let cur = obj;
  parts.forEach((p, i) => {
    if (i === parts.length - 1) cur[p] = value;
    else {
      if (typeof cur[p] !== "object" || cur[p] === null) cur[p] = {};
      cur = cur[p] as Record<string, unknown>;
    }
  });
}

export function csvToJson(text: string, o: CsvToJsonOptions): { json: string; rows: number; columns: number; delimiter: Delimiter } {
  const p = parseCsv(text, o.delimiter);
  if (p.unclosedQuoteLine) throw new DataError(`A quoted value starting on line ${p.unclosedQuoteLine} is never closed`, p.unclosedQuoteLine, 1);
  const t = toTable(p.rows, o.header);
  const val = (v: string) => (o.types ? typed(v) : v);
  let data: unknown;
  if (o.shape === "arrays") data = [...(o.header ? [t.header] : []), ...t.rows.map((r) => r.map(val))];
  else if (o.shape === "columns") data = Object.fromEntries(t.header.map((h, i) => [h, t.rows.map((r) => val(r[i] ?? ""))]));
  else
    data = t.rows.map((r) => {
      const obj: Record<string, unknown> = {};
      t.header.forEach((h, i) => (o.nest && h.includes(".") ? setPath(obj, h, val(r[i] ?? "")) : (obj[h] = val(r[i] ?? ""))));
      return obj;
    });
  return { json: JSON.stringify(data, null, o.indent || undefined), rows: t.rows.length, columns: t.header.length, delimiter: p.delimiter };
}

/** Nested objects become "a.b" keys; arrays of scalars are joined, other arrays become JSON text. */
function flatten(v: unknown, prefix: string, out: Record<string, string>, arrays: "join" | "json") {
  if (v !== null && typeof v === "object" && !Array.isArray(v)) {
    const entries = Object.entries(v as Record<string, unknown>);
    if (!entries.length && prefix) out[prefix] = "";
    for (const [k, x] of entries) flatten(x, prefix ? `${prefix}.${k}` : k, out, arrays);
    return;
  }
  if (Array.isArray(v)) {
    out[prefix] = arrays === "join" && v.every((x) => x === null || typeof x !== "object") ? v.map((x) => (x === null ? "" : String(x))).join("; ") : JSON.stringify(v);
    return;
  }
  out[prefix] = v === null || v === undefined ? "" : String(v);
}

export interface JsonToCsvOptions {
  delimiter: Delimiter;
  flatten: boolean;
  arrays: "join" | "json";
  header: boolean;
  bom: boolean;
}

/** Finds the list of records in common API shapes: an array, or {data: [...]}, {items: [...]}, {results: [...]}. */
export function findRecords(data: unknown): unknown[] {
  if (Array.isArray(data)) return data;
  if (data && typeof data === "object") {
    const obj = data as Record<string, unknown>;
    const key = Object.keys(obj).find((k) => Array.isArray(obj[k]) && (obj[k] as unknown[]).length > 0 && (obj[k] as unknown[]).every((x) => x && typeof x === "object"));
    if (key) return obj[key] as unknown[];
    return [data];
  }
  return [data];
}

export function jsonToCsv(text: string, o: JsonToCsvOptions): { csv: string; rows: number; columns: number } {
  const records = findRecords(parseJson(text));
  const flat = records.map((r) => {
    const out: Record<string, string> = {};
    if (Array.isArray(r)) r.forEach((x, i) => (out[`${i + 1}`] = x === null || x === undefined ? "" : typeof x === "object" ? JSON.stringify(x) : String(x)));
    else if (r !== null && typeof r === "object") {
      if (o.flatten) flatten(r, "", out, o.arrays);
      else for (const [k, x] of Object.entries(r as Record<string, unknown>)) out[k] = x === null || x === undefined ? "" : typeof x === "object" ? JSON.stringify(x) : String(x);
    } else out.value = r === null || r === undefined ? "" : String(r);
    return out;
  });
  const cols: string[] = [];
  const seen = new Set<string>();
  for (const f of flat) for (const k of Object.keys(f)) if (!seen.has(k)) (seen.add(k), cols.push(k));
  const rows = flat.map((f) => cols.map((c) => f[c] ?? ""));
  const csv = writeCsv(o.header ? [cols, ...rows] : rows, { delimiter: o.delimiter });
  return { csv: (o.bom ? "﻿" : "") + csv, rows: rows.length, columns: cols.length };
}

// ── JSON → TypeScript ────────────────────────────────────────────────────

export interface TsOptions {
  root: string;
  style: "interface" | "type";
  /** Keys missing from some array items become optional. */
  optional: boolean;
  readonly: boolean;
  exportAll: boolean;
}

const pascal = (s: string) =>
  s
    .replace(/[^A-Za-z0-9]+(.)?/g, (_, c: string | undefined) => (c ? c.toUpperCase() : ""))
    .replace(/^./, (c) => c.toUpperCase())
    .replace(/^(\d)/, "_$1") || "Item";
const singular = (s: string) => (s.endsWith("ies") ? `${s.slice(0, -3)}y` : s.endsWith("ses") || s.endsWith("xes") ? s.slice(0, -2) : s.endsWith("s") && !s.endsWith("ss") ? s.slice(0, -1) : `${s}Item`);
const safeKey = (k: string) => (/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k));

export function jsonToTypeScript(text: string, o: TsOptions): string {
  const data = parseJson(text);
  const decls: string[] = [];
  const names = new Set<string>();
  const shapes = new Map<string, string>();
  const unique = (n: string) => {
    let name = n;
    let i = 2;
    while (names.has(name)) name = `${n}${i++}`;
    names.add(name);
    return name;
  };

  const typeOf = (values: unknown[], hint: string): string => {
    const kinds = new Set<string>();
    const objects: Record<string, unknown>[] = [];
    const arrays: unknown[][] = [];
    for (const v of values) {
      if (v === null) kinds.add("null");
      else if (Array.isArray(v)) arrays.push(v);
      else if (typeof v === "object") objects.push(v as Record<string, unknown>);
      else kinds.add(typeof v === "number" ? "number" : typeof v === "boolean" ? "boolean" : "string");
    }
    const parts = [...kinds].filter((k) => k !== "null");
    if (objects.length) parts.push(objectType(objects, hint));
    if (arrays.length) {
      const inner = typeOf(arrays.flat(), singular(hint));
      parts.push(inner.includes("|") ? `(${inner})[]` : `${inner}[]`);
    }
    if (kinds.has("null")) parts.push("null");
    if (!parts.length) return arrays.length ? "unknown[]" : "unknown";
    return parts.join(" | ");
  };

  const objectType = (objs: Record<string, unknown>[], hint: string): string => {
    const keys: string[] = [];
    const seen = new Set<string>();
    for (const ob of objs) for (const k of Object.keys(ob)) if (!seen.has(k)) (seen.add(k), keys.push(k));
    const ro = o.readonly ? "readonly " : "";
    const body = keys.map((k) => {
      const present = objs.filter((ob) => k in ob);
      const opt = o.optional && present.length < objs.length ? "?" : "";
      return `  ${ro}${safeKey(k)}${opt}: ${typeOf(present.map((ob) => ob[k]), pascal(k))};`;
    });
    const sig = body.join("\n");
    const existing = shapes.get(sig);
    if (existing) return existing;
    const name = unique(pascal(hint));
    shapes.set(sig, name);
    const ex = o.exportAll ? "export " : "";
    decls.push(o.style === "interface" ? `${ex}interface ${name} {\n${sig}\n}` : `${ex}type ${name} = {\n${sig}\n};`);
    return name;
  };

  const rootName = pascal(o.root || "Root");
  const t = typeOf([data], rootName);
  if (t !== rootName) {
    const ex = o.exportAll ? "export " : "";
    decls.push(`${ex}type ${unique(rootName === t ? `${rootName}Type` : rootName)} = ${t};`);
  }
  return decls.join("\n\n") + "\n";
}

// ── JSON Schema ──────────────────────────────────────────────────────────

export interface SchemaOptions {
  draft: "2020-12" | "07";
  required: boolean;
  formats: boolean;
  additional: boolean;
  examples: boolean;
}

const FORMAT_TESTS: [string, RegExp][] = [
  ["date-time", /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/],
  ["date", /^\d{4}-\d{2}-\d{2}$/],
  ["email", /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/],
  ["uri", /^https?:\/\/\S+$/],
  ["uuid", /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i],
  ["ipv4", /^(\d{1,3}\.){3}\d{1,3}$/],
];

export function jsonSchema(text: string, o: SchemaOptions): string {
  const data = parseJson(text);
  const schemaOf = (values: unknown[]): Record<string, unknown> => {
    const types = new Set<string>();
    const objs: Record<string, unknown>[] = [];
    const arrs: unknown[][] = [];
    const strings: string[] = [];
    for (const v of values) {
      if (v === null) types.add("null");
      else if (Array.isArray(v)) (types.add("array"), arrs.push(v));
      else if (typeof v === "object") (types.add("object"), objs.push(v as Record<string, unknown>));
      else if (typeof v === "number") types.add(Number.isInteger(v) ? "integer" : "number");
      else if (typeof v === "string") (types.add("string"), strings.push(v));
      else types.add("boolean");
    }
    if (types.has("number")) types.delete("integer");
    const out: Record<string, unknown> = {};
    const list = [...types];
    if (list.length === 1) out.type = list[0];
    else if (list.length > 1) out.type = list;
    if (objs.length) {
      const keys: string[] = [];
      const seen = new Set<string>();
      for (const ob of objs) for (const k of Object.keys(ob)) if (!seen.has(k)) (seen.add(k), keys.push(k));
      out.properties = Object.fromEntries(keys.map((k) => [k, schemaOf(objs.filter((ob) => k in ob).map((ob) => ob[k]))]));
      if (o.required) {
        const req = keys.filter((k) => objs.every((ob) => k in ob));
        if (req.length) out.required = req;
      }
      if (!o.additional) out.additionalProperties = false;
    }
    if (arrs.length) out.items = schemaOf(arrs.flat());
    if (o.formats && strings.length && list.length === 1) {
      const f = FORMAT_TESTS.find(([, re]) => strings.every((s) => re.test(s)));
      if (f) out.format = f[0];
    }
    if (o.examples && !objs.length && !arrs.length) {
      const ex = values.find((v) => v !== null);
      if (ex !== undefined) out.examples = [ex];
    }
    return out;
  };
  const schema = {
    $schema: o.draft === "2020-12" ? "https://json-schema.org/draft/2020-12/schema" : "http://json-schema.org/draft-07/schema#",
    ...schemaOf([data]),
  };
  return JSON.stringify(schema, null, 2);
}

// ── SQL ──────────────────────────────────────────────────────────────────

export type SqlDialect = "postgres" | "mysql" | "sqlite" | "sqlserver" | "oracle";
export const SQL_DIALECTS: { value: SqlDialect; label: string }[] = [
  { value: "postgres", label: "PostgreSQL" },
  { value: "mysql", label: "MySQL" },
  { value: "sqlite", label: "SQLite" },
  { value: "sqlserver", label: "SQL Server" },
  { value: "oracle", label: "Oracle" },
];

export const quoteIdent = (name: string, d: SqlDialect) => {
  const n = name.trim() || "column";
  if (d === "mysql") return `\`${n.replace(/`/g, "``")}\``;
  if (d === "sqlserver") return `[${n.replace(/]/g, "]]")}]`;
  return /^[a-z_][a-z0-9_]*$/.test(n) ? n : `"${n.replace(/"/g, '""')}"`;
};

export const sqlString = (v: string, d: SqlDialect) => {
  const body = v.replace(/'/g, "''");
  return d === "mysql" ? `'${body.replace(/\\/g, "\\\\")}'` : d === "sqlserver" && /[^\x00-\x7F]/.test(v) ? `N'${body}'` : `'${body}'`;
};

export interface InsertOptions {
  table: string;
  dialect: SqlDialect;
  /** Rows per INSERT statement; 1 = one statement per row. */
  batch: number;
  /** Empty cells become NULL. */
  emptyNull: boolean;
  /** Numbers and booleans unquoted. */
  types: boolean;
  createTable: boolean;
  /** What to do when a row's key already exists. */
  conflict?: "none" | "ignore" | "update";
  /** Key columns for the conflict check (PostgreSQL and SQLite). */
  keys?: string[];
}

type SqlType = "INTEGER" | "NUMERIC" | "BOOLEAN" | "DATE" | "TEXT";

function sqlTypeOf(values: string[]): SqlType {
  const filled = values.map((v) => v.trim()).filter(Boolean);
  if (!filled.length) return "TEXT";
  if (filled.every((v) => /^-?(0|[1-9]\d*)$/.test(v) && Number.isSafeInteger(Number(v)))) return "INTEGER";
  if (filled.every((v) => /^-?(0|[1-9]\d*)(\.\d+)?$/.test(v))) return "NUMERIC";
  if (filled.every((v) => /^(true|false)$/i.test(v))) return "BOOLEAN";
  if (filled.every((v) => /^\d{4}-\d{2}-\d{2}$/.test(v))) return "DATE";
  return "TEXT";
}

const sqlTypeName = (t: SqlType, d: SqlDialect) => {
  if (t === "BOOLEAN") return d === "sqlserver" ? "BIT" : d === "oracle" ? "NUMBER(1)" : "BOOLEAN";
  if (t === "TEXT") return d === "sqlserver" ? "NVARCHAR(MAX)" : d === "oracle" ? "VARCHAR2(4000)" : d === "mysql" ? "TEXT" : "TEXT";
  if (t === "NUMERIC") return d === "oracle" ? "NUMBER" : "NUMERIC";
  if (t === "INTEGER") return d === "oracle" ? "NUMBER(19)" : d === "postgres" ? "BIGINT" : "INTEGER";
  return "DATE";
};

/** INSERT statements for a header and rows of text cells. */
export function insertSql(header: string[], rows: string[][], o: InsertOptions): string {
  const d = o.dialect;
  const table = o.table
    .split(".")
    .map((p) => quoteIdent(p, d))
    .join(".");
  const types = header.map((_, i) => sqlTypeOf(rows.map((r) => r[i] ?? "")));
  const lit = (v: string, i: number) => {
    if (o.emptyNull && v.trim() === "") return "NULL";
    if (o.types) {
      const t = types[i];
      if (t === "INTEGER" || t === "NUMERIC") return v.trim();
      if (t === "BOOLEAN") return d === "sqlserver" || d === "oracle" ? (v.trim().toLowerCase() === "true" ? "1" : "0") : v.trim().toUpperCase();
      if (t === "DATE" && d === "oracle") return `DATE '${v.trim()}'`;
    }
    return sqlString(v, d);
  };
  const cols = `(${header.map((h) => quoteIdent(h, d)).join(", ")})`;
  const out: string[] = [];
  if (o.createTable) out.push(`CREATE TABLE ${table} (\n${header.map((h, i) => `  ${quoteIdent(h, d)} ${sqlTypeName(types[i], d)}`).join(",\n")}\n);\n`);
  const values = rows.map((r) => `(${header.map((_, i) => lit(r[i] ?? "", i)).join(", ")})`);
  const batch = Math.max(1, o.batch);
  if (d === "oracle" && batch > 1) {
    for (let i = 0; i < values.length; i += batch) out.push(`INSERT ALL\n${values.slice(i, i + batch).map((v) => `  INTO ${table} ${cols} VALUES ${v}`).join("\n")}\nSELECT 1 FROM DUAL;`);
  } else {
    // SQL Server allows at most 1,000 rows per VALUES list.
    const size = d === "sqlserver" ? Math.min(batch, 1000) : batch;
    const conflict = o.conflict ?? "none";
    const keys = (o.keys ?? []).filter((k) => header.includes(k));
    const nonKeys = header.filter((h) => !keys.includes(h));
    let verb = "INSERT INTO";
    let tail = "";
    if (conflict !== "none") {
      if (d === "mysql") {
        if (conflict === "ignore") verb = "INSERT IGNORE INTO";
        else tail = `\nON DUPLICATE KEY UPDATE ${nonKeys.map((h) => `${quoteIdent(h, d)} = VALUES(${quoteIdent(h, d)})`).join(", ")}`;
      } else if (d === "postgres" || d === "sqlite") {
        const target = keys.length ? ` (${keys.map((k) => quoteIdent(k, d)).join(", ")})` : "";
        if (conflict === "ignore") tail = `\nON CONFLICT${target} DO NOTHING`;
        else if (!keys.length) throw new DataError("Choose the key column(s) that identify a row, so existing rows can be updated.");
        else tail = `\nON CONFLICT${target} DO UPDATE SET ${nonKeys.map((h) => `${quoteIdent(h, d)} = EXCLUDED.${quoteIdent(h, d)}`).join(", ")}`;
      } else throw new DataError(`${d === "sqlserver" ? "SQL Server" : "Oracle"} needs a MERGE statement for this; choose PostgreSQL, MySQL or SQLite, or insert only.`);
    }
    for (let i = 0; i < values.length; i += size) {
      const chunk = values.slice(i, i + size);
      out.push(chunk.length === 1 ? `${verb} ${table} ${cols} VALUES ${chunk[0]}${tail};` : `${verb} ${table} ${cols} VALUES\n  ${chunk.join(",\n  ")}${tail};`);
    }
  }
  return out.join("\n");
}

export function csvToSql(text: string, o: InsertOptions & { delimiter: Delimiter | "auto" }): { sql: string; rows: number } {
  const p = parseCsv(text, o.delimiter);
  if (p.unclosedQuoteLine) throw new DataError(`A quoted value starting on line ${p.unclosedQuoteLine} is never closed`, p.unclosedQuoteLine, 1);
  const t = toTable(p.rows, true);
  if (!t.rows.length) throw new DataError("Add at least one data row under the header row.");
  return { sql: insertSql(t.header, t.rows, o), rows: t.rows.length };
}

export function jsonToSql(text: string, o: InsertOptions): { sql: string; rows: number } {
  const records = findRecords(parseJson(text)).filter((r) => r && typeof r === "object" && !Array.isArray(r)) as Record<string, unknown>[];
  if (!records.length) throw new DataError("Expected an array of objects, like [{\"id\": 1, \"name\": \"Asha\"}].");
  const cols: string[] = [];
  const seen = new Set<string>();
  for (const r of records) for (const k of Object.keys(r)) if (!seen.has(k)) (seen.add(k), cols.push(k));
  const rows = records.map((r) => cols.map((c) => {
    const v = r[c];
    return v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
  }));
  return { sql: insertSql(cols, rows, o), rows: rows.length };
}

// ── SQL IN clause ────────────────────────────────────────────────────────

export interface InClauseOptions {
  column: string;
  quote: "auto" | "single" | "none";
  dedupe: boolean;
  /** Oracle allows at most 1,000 items per IN list: split into OR'd lists. */
  chunk: number;
  layout: "inline" | "lines";
  not: boolean;
}

export function inClause(text: string, o: InClauseOptions): { sql: string; count: number; duplicates: number } {
  let items = text
    .split(/[\n,\t;]+/)
    .map((s) => s.trim().replace(/^['"](.*)['"]$/, "$1"))
    .filter(Boolean);
  const total = items.length;
  if (o.dedupe) items = [...new Set(items)];
  const numeric = items.every((s) => numberOf(s) !== null && /^-?\d+(\.\d+)?$/.test(s));
  const q = (s: string) => (o.quote === "none" || (o.quote === "auto" && numeric) ? s : `'${s.replace(/'/g, "''")}'`);
  const col = o.column.trim();
  const kw = o.not ? "NOT IN" : "IN";
  const size = o.chunk > 0 ? o.chunk : items.length || 1;
  const lists: string[] = [];
  for (let i = 0; i < items.length; i += size) {
    const vals = items.slice(i, i + size).map(q);
    const body = o.layout === "lines" ? `(\n  ${vals.join(",\n  ")}\n)` : `(${vals.join(", ")})`;
    lists.push(col ? `${col} ${kw} ${body}` : body);
  }
  const sql = lists.length > 1 && col ? `(${lists.join(o.not ? "\n  AND " : "\n  OR ")})` : lists.join("\n");
  return { sql, count: items.length, duplicates: total - items.length };
}

// ── Markdown tables ──────────────────────────────────────────────────────

export interface MarkdownTableOptions {
  delimiter: Delimiter | "auto";
  align: "left" | "center" | "right" | "auto";
  pretty: boolean;
  header: boolean;
}

const mdCell = (s: string) => s.replace(/\|/g, "\\|").replace(/\r?\n/g, "<br>").trim();

export function markdownTable(text: string, o: MarkdownTableOptions): { md: string; rows: number; columns: number } {
  const trimmed = text.trim();
  let header: string[];
  let rows: string[][];
  if (/^[[{]/.test(trimmed)) {
    const records = findRecords(parseJson(trimmed)) as Record<string, unknown>[];
    const cols: string[] = [];
    const seen = new Set<string>();
    for (const r of records) if (r && typeof r === "object") for (const k of Object.keys(r)) if (!seen.has(k)) (seen.add(k), cols.push(k));
    header = cols;
    rows = records.map((r) => cols.map((c) => {
      const v = r?.[c];
      return v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
    }));
  } else {
    const t = toTable(parseCsv(text, o.delimiter).rows, o.header);
    header = t.header;
    rows = t.rows;
  }
  const all = [header, ...rows].map((r) => r.map(mdCell));
  const numeric = header.map((_, i) => rows.length > 0 && rows.every((r) => !r[i]?.trim() || numberOf(r[i]) !== null));
  const align = header.map((_, i) => (o.align === "auto" ? (numeric[i] ? "right" : "left") : o.align));
  const widths = header.map((_, i) => Math.max(3, ...all.map((r) => [...(r[i] ?? "")].length)));
  const pad = (s: string, i: number) => {
    if (!o.pretty) return s;
    const len = [...s].length;
    const extra = widths[i] - len;
    if (align[i] === "right") return " ".repeat(extra) + s;
    if (align[i] === "center") return " ".repeat(extra >> 1) + s + " ".repeat(extra - (extra >> 1));
    return s + " ".repeat(extra);
  };
  const sep = header.map((_, i) => {
    const w = o.pretty ? widths[i] : 3;
    const a = align[i];
    return a === "center" ? `:${"-".repeat(w - 2)}:` : a === "right" ? `${"-".repeat(w - 1)}:` : o.align === "left" ? `:${"-".repeat(w - 1)}` : "-".repeat(w);
  });
  const line = (r: string[]) => `| ${header.map((_, i) => pad(r[i] ?? "", i)).join(" | ")} |`;
  const md = [line(all[0]), `| ${sep.join(" | ")} |`, ...all.slice(1).map(line)].join("\n");
  return { md, rows: rows.length, columns: header.length };
}

// ── TOML ─────────────────────────────────────────────────────────────────

export async function tomlToJson(text: string, indent: number): Promise<string> {
  const { parse, TomlError } = await import("smol-toml");
  try {
    const data = parse(text);
    return JSON.stringify(data, (_, v) => (typeof v === "bigint" ? v.toString() : v), indent || undefined);
  } catch (e) {
    if (e instanceof TomlError) throw new DataError(e.message.split("\n")[0], e.line, e.column);
    throw e;
  }
}

export async function jsonToToml(text: string): Promise<string> {
  const { stringify } = await import("smol-toml");
  const data = parseJson(text);
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new DataError("TOML needs a JSON object at the top level, like {\"title\": \"...\"}.");
  const clean = (v: unknown): unknown => {
    if (v === null) throw new DataError("TOML has no null. Remove null values or replace them with \"\" first.");
    if (Array.isArray(v)) return v.map(clean);
    if (typeof v === "object") return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, clean(x)]));
    return v;
  };
  return stringify(clean(data) as Record<string, unknown>) + "\n";
}

// ── JSONPath ─────────────────────────────────────────────────────────────

export interface PathMatch {
  path: string;
  value: unknown;
}

export async function jsonPath(text: string, query: string): Promise<PathMatch[]> {
  const data = parseJson(text);
  const { JSONPath } = await import("jsonpath-plus");
  // eval: "safe" uses the library's own expression parser for filters, never eval().
  const out = JSONPath({ path: query, json: data as object, resultType: "all", eval: "safe", wrap: true }) as { path: string; value: unknown }[];
  return out.map((m) => ({ path: m.path, value: m.value }));
}

// ── SVG → JSX ────────────────────────────────────────────────────────────

const ATTR_EXCEPTIONS: Record<string, string> = {
  class: "className",
  for: "htmlFor",
  "xlink:href": "xlinkHref",
  "xml:space": "xmlSpace",
  "xml:lang": "xmlLang",
  "xmlns:xlink": "xmlnsXlink",
  tabindex: "tabIndex",
  viewbox: "viewBox",
};

const camel = (s: string) => s.replace(/[-:]([a-z])/g, (_, c: string) => c.toUpperCase());

function styleObject(css: string): string {
  const pairs = css
    .split(";")
    .map((d) => d.trim())
    .filter(Boolean)
    .map((d) => {
      const i = d.indexOf(":");
      if (i < 0) return null;
      const prop = d.slice(0, i).trim();
      const val = d.slice(i + 1).trim();
      const key = prop.startsWith("--") ? JSON.stringify(prop) : camel(prop.replace(/^-ms-/, "ms-"));
      return `${key}: ${/^-?\d+(\.\d+)?$/.test(val) ? val : JSON.stringify(val)}`;
    })
    .filter(Boolean);
  return `{{ ${pairs.join(", ")} }}`;
}

export interface SvgJsxOptions {
  component: string;
  typescript: boolean;
  spreadProps: boolean;
  /** Replace fill/stroke colours with currentColor so CSS can colour the icon. */
  currentColor: boolean;
  removeDimensions: boolean;
  native: boolean;
}

export function svgToJsx(svg: string, o: SvgJsxOptions): string {
  let s = svg.trim();
  if (!/<svg[\s>]/i.test(s)) throw new DataError("Paste SVG markup that starts with <svg.");
  s = s
    .replace(/<\?xml[^>]*\?>/g, "")
    .replace(/<!DOCTYPE[^>]*>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<metadata[\s\S]*?<\/metadata>/gi, "")
    .replace(/<(sodipodi|inkscape):[^>]*\/>/g, "")
    .trim();
  // Attributes: class → className, stroke-width → strokeWidth, style="" → style={{}}.
  s = s.replace(/<([A-Za-z][\w:.-]*)(\s[^<>]*?)?(\/?)>/g, (_m, tag: string, attrs = "", self: string) => {
    let out = "";
    const re = /([^\s=/]+)(?:\s*=\s*("([^"]*)"|'([^']*)'))?/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(attrs))) {
      const raw = m[1];
      const value = m[3] ?? m[4];
      const lower = raw.toLowerCase();
      if (/^(sodipodi|inkscape):/.test(lower) || lower === "xmlns:sodipodi" || lower === "xmlns:inkscape") continue;
      if (o.removeDimensions && tag.toLowerCase() === "svg" && (lower === "width" || lower === "height")) continue;
      let name = ATTR_EXCEPTIONS[lower] ?? (raw.startsWith("data-") || raw.startsWith("aria-") ? raw : camel(raw));
      if (o.native) name = name === "className" ? "" : name;
      if (!name) continue;
      if (value === undefined) {
        out += ` ${name}`;
        continue;
      }
      if (name === "style") out += ` style=${styleObject(value)}`;
      else {
        let v = value;
        if (o.currentColor && (name === "fill" || name === "stroke") && v !== "none" && !/^url\(/.test(v)) v = "currentColor";
        // JSX strings have no escapes: a value with a double quote goes in braces.
        out += v.includes('"') ? ` ${name}={${JSON.stringify(v)}}` : ` ${name}="${v}"`;
      }
    }
    if (tag.toLowerCase() === "svg" && o.spreadProps) out += " {...props}";
    const name = o.native ? tag.replace(/^([a-z])/, (c) => c.toUpperCase()).replace(/^Svg$/, "Svg") : tag;
    return `<${name}${out}${self ? " /" : ""}>`;
  });
  if (o.native) s = s.replace(/<\/([a-z])([\w]*)>/g, (_, c: string, rest: string) => `</${c.toUpperCase()}${rest}>`);
  // Text with { or } must be escaped in JSX.
  s = s.replace(/>([^<]*)</g, (_, t: string) => `>${t.replace(/[{}]/g, (c) => `{"${c}"}`)}<`);
  const body = s
    .split("\n")
    .map((l) => `    ${l.trimEnd()}`)
    .filter((l) => l.trim())
    .join("\n");
  const name = pascal(o.component || "Icon");
  const props = o.spreadProps ? (o.typescript ? (o.native ? "props: SvgProps" : "props: SVGProps<SVGSVGElement>") : "props") : "";
  const imports: string[] = [];
  if (o.native) {
    const used = [...new Set([...s.matchAll(/<([A-Z]\w*)/g)].map((m) => m[1]))].filter((u) => u !== "Svg");
    const named = [...used, ...(o.typescript && o.spreadProps ? ["type SvgProps"] : [])];
    imports.push(named.length ? `import Svg, { ${named.join(", ")} } from "react-native-svg";` : `import Svg from "react-native-svg";`);
  } else if (o.typescript && o.spreadProps) imports.push(`import type { SVGProps } from "react";`);
  return `${imports.length ? `${imports.join("\n")}\n\n` : ""}export function ${name}(${props}) {\n  return (\n${body}\n  );\n}\n`;
}

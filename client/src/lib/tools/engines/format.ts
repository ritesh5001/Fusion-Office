/**
 * Code formatters and minifiers: SQL, YAML, XML, HTML, CSS, GraphQL and
 * Markdown. Libraries load the first time a format is used (Prettier only for
 * HTML, CSS, GraphQL and Markdown formatting). The minifiers here are small
 * tokenizers that never change the inside of strings or comments they keep.
 */

/** A syntax problem, with where it is when known (1-based). */
export class SyntaxProblem extends Error {
  constructor(
    message: string,
    public line?: number,
    public column?: number,
  ) {
    super(message);
  }
}

/** Character offset of a 1-based line and column (to put the cursor there). */
export function offsetOf(text: string, line: number, column: number): number {
  let at = 0;
  for (let l = 1; l < line; l++) {
    const nl = text.indexOf("\n", at);
    if (nl < 0) return text.length;
    at = nl + 1;
  }
  return Math.min(text.length, at + Math.max(0, column - 1));
}

export interface IndentOptions {
  indent: "2" | "4" | "tab";
}
const indentStr = (i: IndentOptions["indent"]) => (i === "tab" ? "\t" : " ".repeat(Number(i)));

// ── SQL ──────────────────────────────────────────────────────────────────

export type SqlDialect = "sql" | "mysql" | "mariadb" | "postgresql" | "sqlite" | "transactsql" | "plsql" | "bigquery" | "snowflake" | "redshift" | "spark" | "trino";

export const SQL_DIALECTS: { value: SqlDialect; label: string }[] = [
  { value: "sql", label: "Standard SQL" },
  { value: "mysql", label: "MySQL" },
  { value: "postgresql", label: "PostgreSQL" },
  { value: "sqlite", label: "SQLite" },
  { value: "transactsql", label: "SQL Server (T-SQL)" },
  { value: "plsql", label: "Oracle PL/SQL" },
  { value: "mariadb", label: "MariaDB" },
  { value: "bigquery", label: "BigQuery" },
  { value: "snowflake", label: "Snowflake" },
  { value: "redshift", label: "Redshift" },
  { value: "spark", label: "Spark SQL" },
  { value: "trino", label: "Trino / Presto" },
];

export interface SqlOptions extends IndentOptions {
  dialect: SqlDialect;
  keywordCase: "upper" | "lower" | "preserve";
}

export async function formatSql(sql: string, o: SqlOptions): Promise<string> {
  const { format } = await import("sql-formatter");
  try {
    return format(sql, { language: o.dialect, keywordCase: o.keywordCase, tabWidth: o.indent === "tab" ? 2 : Number(o.indent), useTabs: o.indent === "tab", linesBetweenQueries: 1 });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const at = /line (\d+) column (\d+)/i.exec(msg);
    const token = /at token: (.+?)(?:\s+at line|\n|$)/i.exec(msg);
    if (token && /EOF/.test(token[1])) throw new SyntaxProblem("The SQL ends before a statement is finished: a closing bracket or quote may be missing.", at ? Number(at[1]) : undefined, at ? Number(at[2]) : undefined);
    throw new SyntaxProblem(
      token ? `The formatter couldn't read “${token[1].trim()}” here. Check the SQL, or pick the dialect it was written for.` : "The formatter couldn't read this SQL. Check it, or pick the dialect it was written for.",
      at ? Number(at[1]) : undefined,
      at ? Number(at[2]) : undefined,
    );
  }
}

type Tok = { t: "str" | "comment" | "ws" | "code"; v: string };

/** Splits SQL into strings, comments, whitespace and code. */
function sqlTokens(sql: string): Tok[] {
  const out: Tok[] = [];
  const re = /('(?:[^']|'')*'?|"(?:[^"]|"")*"?|`(?:[^`]|``)*`?|\[[^\]\n]*\]|\$([A-Za-z_]*)\$[\s\S]*?\$\2\$)|(--[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|(\s+)|([^'"`\[$\s\-/]+|[\s\S])/g;
  for (const m of sql.matchAll(re)) out.push({ t: m[1] ? "str" : m[3] ? "comment" : m[4] ? "ws" : "code", v: m[0] });
  return out;
}

/** One line of SQL: comments removed, whitespace collapsed, strings untouched. */
export function minifySql(sql: string): string {
  const toks = sqlTokens(sql).filter((t) => t.t !== "comment");
  let out = "";
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (t.t !== "ws") {
      out += t.v;
      continue;
    }
    const prev = out.slice(-1);
    const next = toks[i + 1]?.v[0] ?? "";
    if (!prev || !next || prev === " " || /[,;(=<>]/.test(prev) || /[,;)=<>]/.test(next)) continue;
    out += " ";
  }
  return out.trim();
}

// ── YAML ─────────────────────────────────────────────────────────────────

export type YamlMode = "format" | "to-json" | "from-json";

export async function processYaml(text: string, o: IndentOptions & { mode: YamlMode }): Promise<{ output: string; documents: number }> {
  const YAML = await import("yaml");
  if (o.mode === "from-json") {
    let value: unknown;
    try {
      value = JSON.parse(text);
    } catch (e) {
      throw new SyntaxProblem(`This isn't valid JSON: ${e instanceof Error ? e.message : ""}`);
    }
    return { output: YAML.stringify(value, { indent: o.indent === "4" ? 4 : 2, lineWidth: 0 }), documents: 1 };
  }
  const docs = YAML.parseAllDocuments(text, { prettyErrors: true });
  const list = Array.isArray(docs) ? docs : [docs];
  for (const d of list) {
    const err = d.errors[0];
    if (err) {
      const pos = err.linePos?.[0];
      throw new SyntaxProblem(err.message.split("\n")[0].replace(/ at line \d+, column \d+:?$/, ""), pos?.line, pos?.col);
    }
  }
  if (o.mode === "to-json") {
    const values = list.map((d) => d.toJS({ maxAliasCount: 100 }));
    const value = values.length === 1 ? values[0] : values;
    return { output: JSON.stringify(value, null, indentStr(o.indent)), documents: list.length };
  }
  // YAML can't be indented with tabs; "tab" falls back to 2 spaces.
  const output = list.map((d) => d.toString({ indent: o.indent === "4" ? 4 : 2, lineWidth: 0 })).join("");
  return { output: output.trimEnd(), documents: list.length };
}

// ── XML ──────────────────────────────────────────────────────────────────

export async function validateXml(xml: string): Promise<void> {
  const { XMLValidator } = await import("fast-xml-parser");
  const r = XMLValidator.validate(xml, { allowBooleanAttributes: true });
  if (r !== true) throw new SyntaxProblem(r.err.msg.replace(/\.$/, "") + ".", r.err.line, r.err.col);
}

interface XNode {
  kind: "decl" | "comment" | "cdata" | "doctype" | "text" | "element";
  raw: string;
  name?: string;
  open?: string;
  close?: string;
  children?: XNode[];
  selfClosing?: boolean;
}

function xmlTree(xml: string): XNode[] {
  const re = /<\?[\s\S]*?\?>|<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<!DOCTYPE(?:[^[>]|\[[\s\S]*?\])*>|<\/[^>]+>|<[^>]+?\/>|<[^>]+>|[^<]+/gi;
  const root: XNode = { kind: "element", raw: "", children: [] };
  const stack = [root];
  for (const m of xml.matchAll(re)) {
    const v = m[0];
    const top = stack[stack.length - 1];
    if (v.startsWith("<?")) top.children!.push({ kind: "decl", raw: v });
    else if (v.startsWith("<!--")) top.children!.push({ kind: "comment", raw: v });
    else if (v.startsWith("<![CDATA[")) top.children!.push({ kind: "cdata", raw: v });
    else if (/^<!DOCTYPE/i.test(v)) top.children!.push({ kind: "doctype", raw: v });
    else if (v.startsWith("</")) {
      top.close = v;
      if (stack.length > 1) stack.pop();
    } else if (v.startsWith("<")) {
      const tag = v.replace(/\s+/g, " ").replace(/\s+(\/?>)$/, "$1");
      const node: XNode = { kind: "element", raw: tag, name: /^<([^\s/>]+)/.exec(v)?.[1], open: tag, children: [], selfClosing: v.endsWith("/>") };
      top.children!.push(node);
      if (!node.selfClosing) stack.push(node);
    } else top.children!.push({ kind: "text", raw: v });
  }
  return root.children!;
}

const serialize = (n: XNode): string => (n.kind === "element" ? n.open! + (n.selfClosing ? "" : (n.children ?? []).map(serialize).join("") + (n.close ?? "")) : n.raw);

function printXml(nodes: XNode[], ind: string, depth: number): string[] {
  const pad = ind.repeat(depth);
  const out: string[] = [];
  for (const n of nodes) {
    if (n.kind === "text") {
      const t = n.raw.trim();
      if (t) out.push(pad + t.replace(/\s*\n\s*/g, " "));
      continue;
    }
    if (n.kind !== "element") {
      out.push(pad + n.raw.trim());
      continue;
    }
    if (n.selfClosing) {
      out.push(pad + n.open);
      continue;
    }
    const kids = n.children ?? [];
    const preserve = /xml:space\s*=\s*["']preserve["']/.test(n.open!);
    const onlyText = kids.every((k) => k.kind === "text" || k.kind === "cdata");
    const mixed = kids.some((k) => k.kind === "text" && k.raw.trim()) && kids.some((k) => k.kind === "element");
    if (preserve || mixed) out.push(pad + serialize(n));
    else if (onlyText) out.push(pad + n.open + kids.map((k) => (k.kind === "text" ? k.raw.trim() : k.raw)).join("") + (n.close ?? ""));
    else out.push(pad + n.open, ...printXml(kids, ind, depth + 1), pad + (n.close ?? ""));
  }
  return out;
}

export async function formatXml(xml: string, o: IndentOptions): Promise<string> {
  await validateXml(xml);
  return printXml(xmlTree(xml), indentStr(o.indent), 0).join("\n");
}

export async function minifyXml(xml: string, { comments = false } = {}): Promise<string> {
  await validateXml(xml);
  const strip = (nodes: XNode[]): string => {
    // In mixed content ("Some <b>bold</b> text") the spaces around elements are part of the text.
    const mixed = nodes.some((k) => k.kind === "text" && k.raw.trim()) && nodes.some((k) => k.kind === "element");
    return nodes
      .map((n) => {
        if (n.kind === "comment") return comments ? n.raw : "";
        if (n.kind === "text") return mixed ? n.raw.replace(/\s+/g, " ") : n.raw.trim() ? n.raw.replace(/\s+/g, " ").trim() : "";
        if (n.kind === "element" && !n.selfClosing) return /xml:space\s*=\s*["']preserve["']/.test(n.open!) ? serialize(n) : n.open + strip(n.children ?? []) + (n.close ?? "");
        return n.raw.trim();
      })
      .join("");
  };
  return strip(xmlTree(xml));
}

// ── CSS ──────────────────────────────────────────────────────────────────

/**
 * Minifies CSS safely: comments removed (/*! notices kept if asked), spaces
 * collapsed, and removed only where they can't matter: around { } ; , > ~
 * and after ":" (never before, since "a :hover" differs from "a:hover",
 * and never around + and -, which calc() needs).
 */
export function minifyCss(css: string, { keepLicense = true } = {}): string {
  const re = /("(?:\\[\s\S]|[^"\\])*"?|'(?:\\[\s\S]|[^'\\])*'?)|(\/\*[\s\S]*?(?:\*\/|$))|(\s+)|([^"'/\s]+|[\s\S])/g;
  let out = "";
  let pendingSpace = false;
  for (const m of css.matchAll(re)) {
    if (m[2]) {
      if (keepLicense && m[2].startsWith("/*!")) out += m[2];
      else pendingSpace = true;
      continue;
    }
    if (m[3]) {
      pendingSpace = true;
      continue;
    }
    const v = m[0];
    if (pendingSpace && out && !/[{};,>~:(]$/.test(out) && !/^[{};,>~)!]/.test(v)) out += " ";
    pendingSpace = false;
    out += v;
  }
  return out.replace(/;}/g, "}").trim();
}

// ── HTML ─────────────────────────────────────────────────────────────────

const BLOCK = "address|article|aside|blockquote|body|br|caption|col|colgroup|dd|details|dialog|div|dl|dt|fieldset|figcaption|figure|footer|form|h[1-6]|head|header|hr|html|li|link|main|meta|nav|ol|option|p|section|summary|table|tbody|td|tfoot|th|thead|title|tr|ul|script|style|!doctype";

/**
 * Minifies HTML without changing how it looks: comments go (except
 * conditional ones), whitespace collapses to one space, and disappears next
 * to block-level tags. <pre>, <textarea>, <script> and <style> keep their
 * content (inline <style> is CSS-minified).
 */
export function minifyHtml(html: string, { removeComments = true } = {}): string {
  const keep: string[] = [];
  let s = html.replace(/<(pre|textarea|script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, (m, tag: string) => {
    const v = tag.toLowerCase() === "style" ? m.replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style\s*>)/i, (_, a: string, b: string, c: string) => a + minifyCss(b) + c) : m;
    keep.push(v);
    return `\u0000${keep.length - 1}\u0000`;
  });
  if (removeComments) s = s.replace(/<!--(?!\[if|<!|>)[\s\S]*?-->/g, "");
  s = s.replace(/\s+/g, " ");
  const block = new RegExp(`\\s*(<\\/?(?:${BLOCK})\\b[^>]*>)\\s*`, "gi");
  s = s.replace(block, "$1");
  s = s.replace(/\s*(\u0000\d+\u0000)\s*/g, "$1");
  return s.replace(/\u0000(\d+)\u0000/g, (_, i: string) => keep[Number(i)]).trim();
}

// ── GraphQL ──────────────────────────────────────────────────────────────

/** GraphQL on one line: comments and commas (ignored tokens in GraphQL) go, strings stay as written. */
export function minifyGraphql(gql: string): string {
  const re = /("""[\s\S]*?"""|"(?:\\.|[^"\\\n])*")|(#[^\n]*)|([\s,]+)|(\.\.\.|[!$&()\:=@\[\]{}|])|([^\s,"#!$&():=@\[\]{}|.]+|\.)/g;
  let out = "";
  let prevWord = false;
  for (const m of gql.matchAll(re)) {
    if (m[2] || m[3]) continue;
    const v = m[0];
    const word = !!m[5] || !!m[1];
    if (word && prevWord) out += " ";
    out += v;
    prevWord = word;
  }
  return out;
}

// ── Prettier (HTML, CSS, GraphQL, Markdown) ──────────────────────────────

export type PrettierLang = "html" | "css" | "scss" | "less" | "graphql" | "markdown";

export interface PrettierOptions extends IndentOptions {
  printWidth: number;
}

/** Formats with Prettier, loading only the plugin this language needs. */
export async function prettierFormat(code: string, lang: PrettierLang, o: PrettierOptions): Promise<string> {
  const prettier = await import("prettier/standalone");
  const plugins = await Promise.all(
    lang === "html"
      ? [import("prettier/plugins/html"), import("prettier/plugins/postcss"), import("prettier/plugins/babel"), import("prettier/plugins/estree")]
      : lang === "graphql"
        ? [import("prettier/plugins/graphql")]
        : lang === "markdown"
          ? [import("prettier/plugins/markdown")]
          : [import("prettier/plugins/postcss")],
  );
  try {
    return await prettier.format(code, {
      parser: lang,
      plugins: plugins as never,
      tabWidth: o.indent === "tab" ? 2 : Number(o.indent),
      useTabs: o.indent === "tab",
      printWidth: o.printWidth,
      proseWrap: "preserve",
      htmlWhitespaceSensitivity: "css",
    });
  } catch (e) {
    const err = e as { message?: string; loc?: { start?: { line: number; column: number } } };
    const first = (err.message ?? "This couldn't be read.").split("\n")[0].replace(/\s*\(\d+:\d+\)\s*$/, "").replace(/^\w*Error:\s*/, "");
    throw new SyntaxProblem(first, err.loc?.start?.line, err.loc?.start?.column);
  }
}

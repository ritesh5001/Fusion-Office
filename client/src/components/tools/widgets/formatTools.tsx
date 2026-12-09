"use client";

/** Code formatters and minifiers (lib/tools/engines/format.ts). Each language's library loads on first use. */
import * as F from "@/lib/tools/engines/format";
import { NumberField, Segmented, Select } from "../controls";
import type { TextOutput, TextToolSpec } from "../shells/TextShell";
import { Check, n, preset, textWidget } from "./kit";

type Indent = F.IndentOptions["indent"];

const IndentPick = ({ value, onChange, tabs = true }: { value: Indent; onChange: (i: Indent) => void; tabs?: boolean }) => (
  <Segmented<Indent>
    label="Indent"
    value={value}
    onChange={onChange}
    options={[
      { value: "2", label: "2 spaces" },
      { value: "4", label: "4 spaces" },
      ...(tabs ? [{ value: "tab" as const, label: "Tab" }] : []),
    ]}
  />
);

/** Size before → after, and the share saved. */
const saved = (before: string, after: string) => {
  const a = new Blob([before]).size;
  const b = new Blob([after]).size;
  return `${n(a)} → ${n(b)} bytes${a > b ? ` (${Math.round((1 - b / a) * 100)}% smaller)` : ""}`;
};

/** Runs a formatter and turns a SyntaxProblem into the shell's error, with its position. */
async function run(input: string, fn: () => Promise<string> | string, stats?: (out: string) => string[]): Promise<TextOutput> {
  try {
    const output = await fn();
    return { output, stats: stats?.(output) };
  } catch (e) {
    if (e instanceof F.SyntaxProblem) return { output: "", error: { message: e.message, line: e.line, column: e.column, offset: e.line ? F.offsetOf(input, e.line, e.column ?? 1) : undefined } };
    throw e;
  }
}

// ── SQL ──────────────────────────────────────────────────────────────────

const SQL_SAMPLE = `select o.id, c.name as customer, sum(i.qty * i.price) as total -- order value
from orders o join customers c on c.id = o.customer_id left join order_items i on i.order_id = o.id
where o.placed_at >= '2026-04-01' and c.city in ('Pune', 'Mumbai') and o.note not like '%test -- ignore%'
group by o.id, c.name having sum(i.qty * i.price) > 1000 order by total desc limit 20;`;

const sqlFormat: TextToolSpec<F.SqlOptions> = {
  defaults: { dialect: "sql", keywordCase: "upper", indent: "2" },
  sample: SQL_SAMPLE,
  accept: ".sql,.txt",
  outputType: "application/sql",
  loading: "Loading the SQL formatter…",
  placeholder: "Paste a SQL query or open a .sql file.",
  outputFilename: () => "formatted.sql",
  Options: ({ options: o, set }) => (
    <>
      <Select<F.SqlDialect> label="Dialect" value={o.dialect} onChange={(dialect) => set({ dialect })} options={F.SQL_DIALECTS} />
      <Segmented<F.SqlOptions["keywordCase"]>
        label="Keywords"
        value={o.keywordCase}
        onChange={(keywordCase) => set({ keywordCase })}
        options={[
          { value: "upper", label: "UPPER" },
          { value: "lower", label: "lower" },
          { value: "preserve", label: "As typed" },
        ]}
      />
      <IndentPick value={o.indent} onChange={(indent) => set({ indent })} />
    </>
  ),
  transform: (input, o) => run(input, () => F.formatSql(input, o), (out) => [`${n(out.split("\n").length)} lines`]),
};

const sqlMinify: TextToolSpec<object> = {
  defaults: {},
  sample: SQL_SAMPLE,
  accept: ".sql,.txt",
  outputType: "application/sql",
  placeholder: "Paste SQL to put on one line. Comments are removed; strings stay as written.",
  outputFilename: () => "minified.sql",
  transform: (input) => {
    const output = F.minifySql(input);
    return { output, stats: [saved(input, output)] };
  },
};

// ── YAML ─────────────────────────────────────────────────────────────────

const yaml: TextToolSpec<{ mode: F.YamlMode; indent: Indent }> = {
  defaults: { mode: "format", indent: "2" },
  sample: "# App settings\nname:   fusion-office\nversion: 2.4\nfeatures:\n    - pdf\n    - images   # most used\n    - text\nlimits: {upload_mb: 100, pages: 2000}\nowner:\n  name: Asha\n  email: asha@example.com\n",
  accept: ".yaml,.yml,.json,.txt",
  loading: "Loading the YAML parser…",
  placeholder: "Paste YAML (or JSON to convert) or open a .yaml file.",
  outputFilename: (o) => (o.mode === "to-json" ? "converted.json" : "formatted.yaml"),
  Options: ({ options: o, set }) => (
    <>
      <Segmented<F.YamlMode>
        label="Do"
        value={o.mode}
        onChange={(mode) => set({ mode })}
        options={[
          { value: "format", label: "Format YAML" },
          { value: "to-json", label: "YAML → JSON" },
          { value: "from-json", label: "JSON → YAML" },
        ]}
      />
      <IndentPick value={o.indent} onChange={(indent) => set({ indent })} tabs={o.mode === "to-json"} />
    </>
  ),
  transform: (input, o) =>
    run(input, async () => {
      const r = await F.processYaml(input, o);
      return r.output;
    }, () => ["Valid YAML"]),
};

// ── XML ──────────────────────────────────────────────────────────────────

const XML_SAMPLE = `<?xml version="1.0" encoding="UTF-8"?><invoice number="INV-0042"><!-- issued from Pune --><seller><name>Fusion Traders</name><gstin>27ABCPE1234F1Z5</gstin></seller><items><item sku="PEN-BLU" qty="3"><price currency="INR">20.00</price></item><item sku="NB-A5" qty="1"><price currency="INR">145.50</price><note>Ruled, <b>A5</b> size</note></item></items><total>205.50</total></invoice>`;

const xml: TextToolSpec<{ mode: "format" | "minify"; indent: Indent; comments: boolean }> = {
  defaults: { mode: "format", indent: "2", comments: false },
  sample: XML_SAMPLE,
  accept: ".xml,.svg,.xsd,.xsl,.rss,.atom,.plist,.config,.txt",
  outputType: "application/xml",
  loading: "Loading the XML checker…",
  placeholder: "Paste XML or open an .xml file.",
  outputFilename: (o) => (o.mode === "minify" ? "minified.xml" : "formatted.xml"),
  Options: ({ options: o, set }) => (
    <>
      <Segmented<"format" | "minify">
        label="Output"
        value={o.mode}
        onChange={(mode) => set({ mode })}
        options={[
          { value: "format", label: "Formatted" },
          { value: "minify", label: "Minified" },
        ]}
      />
      {o.mode === "format" ? <IndentPick value={o.indent} onChange={(indent) => set({ indent })} /> : <Check label="Keep comments" checked={o.comments} onChange={(comments) => set({ comments })} />}
    </>
  ),
  transform: (input, o) => run(input, () => (o.mode === "minify" ? F.minifyXml(input, { comments: o.comments }) : F.formatXml(input, o)), (out) => ["Well-formed XML", saved(input, out)]),
};

const xmlValidate: TextToolSpec<object> = {
  defaults: {},
  sample: XML_SAMPLE.replace("</seller>", "</sellr>"),
  accept: xml.accept,
  report: true,
  outputLabel: "Result",
  loading: "Loading the XML checker…",
  placeholder: "Paste XML to check it's well-formed.",
  outputFilename: () => "xml-check.txt",
  transform: async (input) => {
    const r = await run(input, async () => {
      await F.validateXml(input);
      return "Well-formed: every tag is closed and nested correctly, attributes are quoted, and there's one root element.";
    });
    return r.error ? r : { ...r, stats: ["Well-formed XML"] };
  },
};

// ── Prettier languages ───────────────────────────────────────────────────

const pretty = (lang: F.PrettierLang, sample: string, accept: string, filename: string, langs?: F.PrettierLang[]): TextToolSpec<{ indent: Indent; width: number; lang: F.PrettierLang }> => ({
  defaults: { indent: "2", width: 80, lang },
  sample,
  accept,
  loading: "Loading the formatter…",
  placeholder: `Paste ${lang === "markdown" ? "Markdown" : lang.toUpperCase()} or open a file.`,
  outputFilename: () => filename,
  Options: ({ options: o, set }) => (
    <>
      {langs && <Segmented<F.PrettierLang> label="Language" value={o.lang} onChange={(l) => set({ lang: l })} options={langs.map((l) => ({ value: l, label: l.toUpperCase() }))} />}
      <IndentPick value={o.indent} onChange={(indent) => set({ indent })} />
      <NumberField label="Line width" value={o.width} min={40} max={200} step={10} onChange={(v) => set({ width: Math.max(40, Math.min(200, Math.round(v) || 80)) })} />
    </>
  ),
  transform: (input, o) => run(input, () => F.prettierFormat(input, o.lang, { indent: o.indent, printWidth: o.width }), (out) => [`${n(out.split("\n").length)} lines`]),
});

const HTML_SAMPLE = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Order received</title><style>body{font-family:system-ui;margin:0}.box{padding:16px;border:1px solid #ddd}</style></head><body><div class="box"><h1>Thanks, Asha!</h1><p>Your order <b>#1042</b> is confirmed.   We'll email you when it ships.</p><ul><li>Pens × 3</li><li>Notebook × 1</li></ul><!-- tracking pixel removed --></div><script>console.log("loaded")</script></body></html>`;
const CSS_SAMPLE = `/* Buttons */ .btn{display:inline-flex;align-items:center;padding:8px 14px;border-radius:8px;background:#6d5efc;color:#fff}.btn:hover{background:#5848e6}@media (max-width:600px){.btn{width:100%;justify-content:center}} .card > .title , .card :is(h2,h3){margin:0 0 8px;font-size:calc(1rem + 0.5vw)}`;

const htmlMinify: TextToolSpec<{ comments: boolean }> = {
  defaults: { comments: true },
  sample: HTML_SAMPLE,
  accept: ".html,.htm,.txt",
  outputType: "text/html",
  placeholder: "Paste HTML to minify.",
  outputFilename: () => "minified.html",
  Options: ({ options: o, set }) => <Check label="Remove comments" checked={o.comments} onChange={(comments) => set({ comments })} />,
  transform: (input, o) => {
    const output = F.minifyHtml(input, { removeComments: o.comments });
    return { output, stats: [saved(input, output)] };
  },
};

const cssMinify: TextToolSpec<{ license: boolean }> = {
  defaults: { license: true },
  sample: CSS_SAMPLE,
  accept: ".css,.txt",
  outputType: "text/css",
  placeholder: "Paste CSS to minify.",
  outputFilename: () => "styles.min.css",
  Options: ({ options: o, set }) => <Check label="Keep /*! licence */ comments" checked={o.license} onChange={(license) => set({ license })} />,
  transform: (input, o) => {
    const output = F.minifyCss(input, { keepLicense: o.license });
    return { output, stats: [saved(input, output)] };
  },
};

const GQL_SAMPLE = `query OrderDetails($id: ID!, $withItems: Boolean = true) { order(id: $id) { id placedAt total { amount currency } customer { name email } items @include(if: $withItems) { sku qty ...PriceFields } } }
fragment PriceFields on OrderItem { unitPrice { amount currency } }`;

const graphql: TextToolSpec<{ mode: "format" | "minify"; indent: Indent; width: number }> = {
  defaults: { mode: "format", indent: "2", width: 80 },
  sample: GQL_SAMPLE,
  accept: ".graphql,.gql,.txt",
  loading: "Loading the GraphQL formatter…",
  placeholder: "Paste a GraphQL query, mutation or schema.",
  outputFilename: (o) => (o.mode === "minify" ? "query.min.graphql" : "query.graphql"),
  Options: ({ options: o, set }) => (
    <>
      <Segmented<"format" | "minify">
        label="Output"
        value={o.mode}
        onChange={(mode) => set({ mode })}
        options={[
          { value: "format", label: "Formatted" },
          { value: "minify", label: "Minified" },
        ]}
      />
      {o.mode === "format" && <IndentPick value={o.indent} onChange={(indent) => set({ indent })} />}
    </>
  ),
  transform: (input, o) =>
    o.mode === "minify"
      ? { output: F.minifyGraphql(input), stats: [saved(input, F.minifyGraphql(input))] }
      : run(input, () => F.prettierFormat(input, "graphql", { indent: o.indent, printWidth: o.width }), (out) => [`${n(out.split("\n").length)} lines`]),
};

export default textWidget({
  "sql-formatter": preset(sqlFormat),
  "sql-minifier": preset(sqlMinify),
  "yaml-formatter": preset(yaml),
  "xml-formatter": preset(xml),
  "xml-validator": preset(xmlValidate),
  "html-formatter": preset(pretty("html", HTML_SAMPLE, ".html,.htm,.txt", "formatted.html")),
  "html-minifier": preset(htmlMinify),
  "css-formatter": preset(pretty("css", CSS_SAMPLE, ".css,.scss,.less,.txt", "formatted.css", ["css", "scss", "less"])),
  "css-minifier": preset(cssMinify),
  "graphql-formatter": preset(graphql),
  "markdown-formatter": preset(
    pretty("markdown", "#  Release notes\nVersion **2.4**   is out.\n*  Faster PDF merge\n*  New text tools\n+  Bug fixes\n\n\n\n|Tool|Status|\n|-|-|\n|Word counter|Live|\n|Diff checker|Live|\n", ".md,.markdown,.txt", "formatted.md"),
  ),
});

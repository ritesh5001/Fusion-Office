"use client";

/** Data format converters (lib/tools/engines/dataConvert.ts): CSV, JSON, TypeScript, Schema, SQL, Markdown, TOML, JSONPath, SVG. */
import * as D from "@/lib/tools/engines/dataConvert";
import { DELIMITERS, type Delimiter } from "@/lib/tools/engines/csv";
import { processYaml } from "@/lib/tools/engines/format";
import { Segmented, Select, TextInput } from "../controls";
import type { TextOutput, TextToolSpec } from "../shells/TextShell";
import { Check, n, plural, preset, textWidget } from "./kit";
import { cn } from "@/lib/cn";

const offsetOf = (text: string, line: number, col: number) => {
  const lines = text.split("\n");
  let off = 0;
  for (let i = 0; i < line - 1 && i < lines.length; i++) off += lines[i].length + 1;
  return off + Math.max(0, col - 1);
};

/** Runs a converter and turns a DataError into the shell's error with its position. */
async function run(input: string, fn: () => Promise<TextOutput> | TextOutput): Promise<TextOutput> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof D.DataError) return { output: "", error: { message: e.message, line: e.line, column: e.column, offset: e.line ? offsetOf(input, e.line, e.column ?? 1) : undefined } };
    throw e;
  }
}

const DelimPick = ({ value, onChange, auto = true, label = "Delimiter" }: { value: Delimiter | "auto"; onChange: (d: Delimiter | "auto") => void; auto?: boolean; label?: string }) => (
  <Select<Delimiter | "auto">
    label={label}
    value={value}
    onChange={onChange}
    options={[...(auto ? [{ value: "auto" as const, label: "Detect" }] : []), ...DELIMITERS.map((d) => ({ value: d.value, label: d.label }))]}
  />
);

const IndentPick = ({ value, onChange }: { value: number; onChange: (v: number) => void }) => (
  <Segmented<number>
    label="Indent"
    value={value}
    onChange={onChange}
    options={[
      { value: 2, label: "2" },
      { value: 4, label: "4" },
      { value: 0, label: "One line" },
    ]}
  />
);

const CSV_SAMPLE = `order_id,customer,city,pin,amount,paid,placed_on
1042,Asha Shah,Pune,411001,1250.50,true,2026-04-02
1043,"Iyer, Ravi",Chennai,600028,980,false,2026-04-03
1044,Meera Nair,Kochi,682016,2340,true,2026-04-05`;

const JSON_SAMPLE = `[
  { "id": 1, "name": "Asha Shah", "email": "asha@example.com", "address": { "city": "Pune", "pin": "411001" }, "tags": ["gold", "early"], "active": true },
  { "id": 2, "name": "Ravi Iyer", "email": "ravi@example.com", "address": { "city": "Chennai", "pin": "600028" }, "tags": [], "active": false }
]`;

// ── CSV → JSON ───────────────────────────────────────────────────────────

const csvToJson: TextToolSpec<D.CsvToJsonOptions> = {
  defaults: { delimiter: "auto", header: true, types: true, shape: "objects", nest: false, indent: 2 },
  sample: CSV_SAMPLE,
  accept: ".csv,.tsv,.txt",
  outputType: "application/json",
  inputLabel: "CSV",
  outputLabel: "JSON",
  placeholder: "Paste CSV or TSV, or open a .csv file. The first row should be the column names.",
  outputFilename: () => "data.json",
  Options: ({ options: o, set }) => (
    <>
      <DelimPick value={o.delimiter} onChange={(delimiter) => set({ delimiter })} />
      <Segmented<D.CsvToJsonOptions["shape"]>
        label="Shape"
        value={o.shape}
        onChange={(shape) => set({ shape })}
        options={[
          { value: "objects", label: "Objects" },
          { value: "arrays", label: "Arrays" },
          { value: "columns", label: "Columns" },
        ]}
      />
      <IndentPick value={o.indent} onChange={(indent) => set({ indent })} />
      <Check label="First row is headers" checked={o.header} onChange={(header) => set({ header })} />
      <Check label="Numbers and true/false" hint="Leading zeros like 007 stay text" checked={o.types} onChange={(types) => set({ types })} />
      {o.shape === "objects" && <Check label='Nest "a.b" headers' checked={o.nest} onChange={(nest) => set({ nest })} />}
    </>
  ),
  transform: (input, o) =>
    run(input, () => {
      const r = D.csvToJson(input, o);
      return { output: r.json, stats: [plural(r.rows, "row"), plural(r.columns, "column"), `${DELIMITERS.find((d) => d.value === r.delimiter)?.label ?? ""} separated`] };
    }),
};

// ── JSON → CSV ───────────────────────────────────────────────────────────

const jsonToCsv: TextToolSpec<D.JsonToCsvOptions> = {
  defaults: { delimiter: ",", flatten: true, arrays: "join", header: true, bom: false },
  sample: JSON_SAMPLE,
  accept: ".json,.txt",
  outputType: "text/csv",
  inputLabel: "JSON",
  outputLabel: "CSV",
  placeholder: 'Paste a JSON array of objects, or an API response like {"data": [...]}.',
  outputFilename: (o) => (o.delimiter === "\t" ? "data.tsv" : "data.csv"),
  Options: ({ options: o, set }) => (
    <>
      <DelimPick value={o.delimiter} auto={false} onChange={(d) => set({ delimiter: d as Delimiter })} />
      <Check label="Flatten nested objects" hint="address.city becomes its own column" checked={o.flatten} onChange={(flatten) => set({ flatten })} />
      {o.flatten && (
        <Segmented<"join" | "json">
          label="Lists"
          value={o.arrays}
          onChange={(arrays) => set({ arrays })}
          options={[
            { value: "join", label: "a; b" },
            { value: "json", label: "JSON" },
          ]}
        />
      )}
      <Check label="Header row" checked={o.header} onChange={(header) => set({ header })} />
      <Check label="Excel-friendly (BOM)" hint="So Excel shows ₹, é and Hindi text correctly" checked={o.bom} onChange={(bom) => set({ bom })} />
    </>
  ),
  transform: (input, o) =>
    run(input, () => {
      const r = D.jsonToCsv(input, o);
      return { output: r.csv, stats: [plural(r.rows, "row"), plural(r.columns, "column")] };
    }),
};

// ── JSON Schema ──────────────────────────────────────────────────────────

const jsonSchema: TextToolSpec<D.SchemaOptions> = {
  defaults: { draft: "2020-12", required: true, formats: true, additional: true, examples: false },
  sample: JSON_SAMPLE,
  accept: ".json,.txt",
  outputType: "application/schema+json",
  inputLabel: "Example JSON",
  outputLabel: "JSON Schema",
  placeholder: "Paste an example of the JSON you want a schema for. More examples in an array give a better schema.",
  outputFilename: () => "schema.json",
  Options: ({ options: o, set }) => (
    <>
      <Segmented<D.SchemaOptions["draft"]>
        label="Draft"
        value={o.draft}
        onChange={(draft) => set({ draft })}
        options={[
          { value: "2020-12", label: "2020-12" },
          { value: "07", label: "Draft 7" },
        ]}
      />
      <Check label="Required fields" hint="Keys present in every example" checked={o.required} onChange={(required) => set({ required })} />
      <Check label="Detect formats" hint="email, date, uri, uuid" checked={o.formats} onChange={(formats) => set({ formats })} />
      <Check label="Allow extra keys" checked={o.additional} onChange={(additional) => set({ additional })} />
      <Check label="Include examples" checked={o.examples} onChange={(examples) => set({ examples })} />
    </>
  ),
  transform: (input, o) => run(input, () => ({ output: D.jsonSchema(input, o), stats: [`JSON Schema ${o.draft === "07" ? "Draft 7" : "2020-12"}`] })),
};

// ── YAML ⇄ JSON ──────────────────────────────────────────────────────────

const yamlJson: TextToolSpec<{ mode: "to-json" | "from-json"; indent: "2" | "4" }> = {
  defaults: { mode: "to-json", indent: "2" },
  sample: "# Deployment\nservice: billing-api\nreplicas: 3\nimage: ghcr.io/example/billing:1.4.2\nenv:\n  - name: REGION\n    value: ap-south-1\n  - name: LOG_LEVEL\n    value: info\nresources: { cpu: 500m, memory: 512Mi }\n",
  accept: ".yaml,.yml,.json,.txt",
  loading: "Loading the YAML parser…",
  placeholder: "Paste YAML to turn into JSON, or JSON to turn into YAML.",
  outputFilename: (o) => (o.mode === "to-json" ? "converted.json" : "converted.yaml"),
  Options: ({ options: o, set }) => (
    <>
      <Segmented<"to-json" | "from-json">
        label="Convert"
        value={o.mode}
        onChange={(mode) => set({ mode })}
        options={[
          { value: "to-json", label: "YAML → JSON" },
          { value: "from-json", label: "JSON → YAML" },
        ]}
      />
      <Segmented<"2" | "4">
        label="Indent"
        value={o.indent}
        onChange={(indent) => set({ indent })}
        options={[
          { value: "2", label: "2 spaces" },
          { value: "4", label: "4 spaces" },
        ]}
      />
    </>
  ),
  transform: async (input, o) => {
    try {
      const r = await processYaml(input, { mode: o.mode, indent: o.indent });
      return { output: r.output, stats: [o.mode === "to-json" ? "Valid YAML" : "Valid JSON"] };
    } catch (e) {
      const err = e as { message: string; line?: number; column?: number };
      return { output: "", error: { message: err.message, line: err.line, column: err.column, offset: err.line ? offsetOf(input, err.line, err.column ?? 1) : undefined } };
    }
  },
};

// ── JSONPath ─────────────────────────────────────────────────────────────

const PATH_EXAMPLES = ["$.store.book[*].title", "$..author", "$.store.book[?(@.price < 10)]", "$.store.book[-1:]", "$..book[0,1].title", "$.store.*"];

const jsonPath: TextToolSpec<{ query: string; output: "values" | "paths" | "both" }> = {
  defaults: { query: "$.store.book[?(@.price < 10)].title", output: "values" },
  sample: JSON.stringify({ store: { book: [{ title: "Godaan", author: "Premchand", price: 8.5, isbn: "978-81-7028-123-4" }, { title: "Malgudi Days", author: "R. K. Narayan", price: 12.99 }, { title: "The Guide", author: "R. K. Narayan", price: 9.5 }], bicycle: { color: "red", price: 199 } } }, null, 2),
  accept: ".json,.txt",
  inputLabel: "JSON",
  outputLabel: "Matches",
  loading: "Loading JSONPath…",
  placeholder: "Paste JSON, then write a JSONPath query above.",
  outputFilename: () => "matches.json",
  report: true,
  Options: ({ options: o, set }) => (
    <>
      <div className="min-w-[260px] flex-[2]">
        <TextInput label="JSONPath query" value={o.query} onChange={(query) => set({ query })} placeholder="$.store.book[*].title" />
        <div className="mt-2 flex flex-wrap gap-1.5">
          {PATH_EXAMPLES.map((q) => (
            <button key={q} type="button" onClick={() => set({ query: q })} className={cn("rounded-full px-2.5 py-0.5 font-mono text-[12px] ring-1 ring-inset", o.query === q ? "bg-fg text-app ring-fg" : "text-fg-muted ring-line-strong hover:bg-raised")}>
              {q}
            </button>
          ))}
        </div>
      </div>
      <Segmented<"values" | "paths" | "both">
        label="Show"
        value={o.output}
        onChange={(output) => set({ output })}
        options={[
          { value: "values", label: "Values" },
          { value: "paths", label: "Paths" },
          { value: "both", label: "Both" },
        ]}
      />
    </>
  ),
  transform: (input, o) =>
    run(input, async () => {
      if (!o.query.trim()) return { output: "", stats: ["Write a query"] };
      let matches: D.PathMatch[];
      try {
        matches = await D.jsonPath(input, o.query.trim());
      } catch (e) {
        if (e instanceof D.DataError) throw e;
        return { output: "", error: { message: `The query couldn't run: ${e instanceof Error ? e.message : String(e)}` } };
      }
      const data = o.output === "values" ? matches.map((m) => m.value) : o.output === "paths" ? matches.map((m) => m.path) : matches;
      return { output: JSON.stringify(data, null, 2), stats: [plural(matches.length, "match", "matches")] };
    }),
};

// ── JSON → TypeScript ────────────────────────────────────────────────────

const jsonToTs: TextToolSpec<D.TsOptions> = {
  defaults: { root: "Customer", style: "interface", optional: true, readonly: false, exportAll: true },
  sample: JSON_SAMPLE,
  accept: ".json,.txt",
  outputType: "text/typescript",
  inputLabel: "JSON",
  outputLabel: "TypeScript",
  placeholder: "Paste a JSON response. Arrays of objects are merged, so keys missing from some items become optional.",
  outputFilename: () => "types.ts",
  Options: ({ options: o, set }) => (
    <>
      <TextInput label="Root type name" value={o.root} onChange={(root) => set({ root })} placeholder="Root" />
      <Segmented<"interface" | "type">
        label="Declare as"
        value={o.style}
        onChange={(style) => set({ style })}
        options={[
          { value: "interface", label: "interface" },
          { value: "type", label: "type" },
        ]}
      />
      <Check label="Optional when missing" checked={o.optional} onChange={(optional) => set({ optional })} />
      <Check label="readonly" checked={o.readonly} onChange={(readonly) => set({ readonly })} />
      <Check label="export" checked={o.exportAll} onChange={(exportAll) => set({ exportAll })} />
    </>
  ),
  transform: (input, o) =>
    run(input, () => {
      const output = D.jsonToTypeScript(input, o);
      const count = (output.match(/^(export )?(interface|type) /gm) ?? []).length;
      return { output, stats: [plural(count, "type")] };
    }),
};

// ── SQL ──────────────────────────────────────────────────────────────────

type SqlOpts = D.InsertOptions & { delimiter: Delimiter | "auto"; keyText: string };

const sqlOptions = (csv: boolean, upsert: boolean) =>
  function SqlOptions({ options: o, set }: { options: SqlOpts; set: (p: Partial<SqlOpts>) => void }) {
    return (
      <>
        <TextInput label="Table name" value={o.table} onChange={(table) => set({ table })} placeholder="public.customers" />
        <Select<D.SqlDialect> label="Database" value={o.dialect} onChange={(dialect) => set({ dialect })} options={D.SQL_DIALECTS} />
        {csv && <DelimPick value={o.delimiter} onChange={(delimiter) => set({ delimiter })} />}
        <Segmented<number>
          label="Rows per INSERT"
          value={o.batch}
          onChange={(batch) => set({ batch })}
          options={[
            { value: 1, label: "1" },
            { value: 100, label: "100" },
            { value: 1000, label: "1,000" },
          ]}
        />
        {upsert && (
          <>
            <Segmented<"none" | "ignore" | "update">
              label="If the row exists"
              value={o.conflict ?? "none"}
              onChange={(conflict) => set({ conflict })}
              options={[
                { value: "none", label: "Insert" },
                { value: "ignore", label: "Skip" },
                { value: "update", label: "Update" },
              ]}
            />
            {o.conflict !== "none" && (o.dialect === "postgres" || o.dialect === "sqlite") && <TextInput label="Key columns" value={o.keyText} onChange={(keyText) => set({ keyText })} placeholder="id" />}
          </>
        )}
        <Check label="CREATE TABLE too" checked={o.createTable} onChange={(createTable) => set({ createTable })} />
        <Check label="Empty → NULL" checked={o.emptyNull} onChange={(emptyNull) => set({ emptyNull })} />
        <Check label="Numbers unquoted" checked={o.types} onChange={(types) => set({ types })} />
      </>
    );
  };

const SQL_DEFAULTS: SqlOpts = { table: "orders", dialect: "postgres", batch: 100, emptyNull: true, types: true, createTable: false, delimiter: "auto", conflict: "none", keys: [], keyText: "" };

const withKeys = (o: SqlOpts) => ({ ...o, keys: o.keyText.split(",").map((s) => s.trim()).filter(Boolean) });

const csvToSql: TextToolSpec<SqlOpts> = {
  defaults: SQL_DEFAULTS,
  sample: CSV_SAMPLE,
  accept: ".csv,.tsv,.txt",
  outputType: "application/sql",
  inputLabel: "CSV",
  outputLabel: "SQL",
  placeholder: "Paste CSV with a header row. Each column becomes a column in the INSERT.",
  outputFilename: (o) => `${o.table.split(".").pop() || "data"}.sql`,
  Options: sqlOptions(true, false),
  transform: (input, o) =>
    run(input, () => {
      const r = D.csvToSql(input, withKeys(o));
      return { output: r.sql, stats: [plural(r.rows, "row")] };
    }),
};

const sqlInsert: TextToolSpec<SqlOpts> = {
  defaults: { ...SQL_DEFAULTS, table: "products", keyText: "sku" },
  sample: "sku\tname\tprice\tstock\nPEN-BLU\tBlue gel pen\t20\t140\nNB-A5\tA5 notebook\t145.5\t32\nMUG-01\tCeramic mug\t299\t0",
  accept: ".csv,.tsv,.txt",
  outputType: "application/sql",
  inputLabel: "Rows (paste from Excel or Sheets)",
  outputLabel: "SQL",
  placeholder: "Copy cells from Excel or Google Sheets (with the header row) and paste them here. CSV works too.",
  outputFilename: (o) => `${o.table.split(".").pop() || "data"}.sql`,
  Options: sqlOptions(false, true),
  transform: (input, o) =>
    run(input, () => {
      const r = D.csvToSql(input, withKeys(o));
      return { output: r.sql, stats: [plural(r.rows, "row")] };
    }),
};

const jsonToSql: TextToolSpec<SqlOpts> = {
  defaults: { ...SQL_DEFAULTS, table: "customers" },
  sample: JSON_SAMPLE,
  accept: ".json,.txt",
  outputType: "application/sql",
  inputLabel: "JSON",
  outputLabel: "SQL",
  placeholder: "Paste an array of JSON objects. Nested objects are stored as JSON text.",
  outputFilename: (o) => `${o.table.split(".").pop() || "data"}.sql`,
  Options: sqlOptions(false, false),
  transform: (input, o) =>
    run(input, () => {
      const r = D.jsonToSql(input, withKeys(o));
      return { output: r.sql, stats: [plural(r.rows, "row")] };
    }),
};

const inClause: TextToolSpec<D.InClauseOptions> = {
  defaults: { column: "customer_id", quote: "auto", dedupe: true, chunk: 0, layout: "inline", not: false },
  sample: "1042\n1043\n1050\n1042\n1077\n1081",
  accept: ".csv,.txt",
  outputType: "application/sql",
  inputLabel: "Values",
  outputLabel: "SQL",
  placeholder: "Paste values one per line, or separated by commas or tabs (a column copied from Excel works).",
  outputFilename: () => "in-clause.sql",
  Options: ({ options: o, set }) => (
    <>
      <TextInput label="Column (optional)" value={o.column} onChange={(column) => set({ column })} placeholder="id" />
      <Segmented<D.InClauseOptions["quote"]>
        label="Quotes"
        value={o.quote}
        onChange={(quote) => set({ quote })}
        options={[
          { value: "auto", label: "Auto" },
          { value: "single", label: "'text'" },
          { value: "none", label: "None" },
        ]}
      />
      <Segmented<D.InClauseOptions["layout"]>
        label="Layout"
        value={o.layout}
        onChange={(layout) => set({ layout })}
        options={[
          { value: "inline", label: "One line" },
          { value: "lines", label: "One per line" },
        ]}
      />
      <Segmented<number>
        label="Split every"
        value={o.chunk}
        onChange={(chunk) => set({ chunk })}
        options={[
          { value: 0, label: "Never" },
          { value: 1000, label: "1,000 (Oracle)" },
        ]}
      />
      <Check label="Remove duplicates" checked={o.dedupe} onChange={(dedupe) => set({ dedupe })} />
      <Check label="NOT IN" checked={o.not} onChange={(not) => set({ not })} />
    </>
  ),
  transform: (input, o) => {
    const r = D.inClause(input, o);
    return { output: r.sql, stats: [plural(r.count, "value"), ...(r.duplicates ? [`${n(r.duplicates)} duplicate${r.duplicates === 1 ? "" : "s"} removed`] : [])] };
  },
};

// ── Markdown table ───────────────────────────────────────────────────────

const markdownTable: TextToolSpec<D.MarkdownTableOptions> = {
  defaults: { delimiter: "auto", align: "auto", pretty: true, header: true },
  sample: "Plan\tUsers\tPrice (₹/month)\tSupport\nFree\t1\t0\tCommunity\nTeam\t10\t1,499\tEmail\nBusiness\t50\t5,999\tPriority, phone",
  accept: ".csv,.tsv,.json,.txt",
  outputType: "text/markdown",
  inputLabel: "Table",
  outputLabel: "Markdown",
  placeholder: "Paste cells from Excel or Sheets, CSV, or a JSON array of objects.",
  outputFilename: () => "table.md",
  Options: ({ options: o, set }) => (
    <>
      <DelimPick value={o.delimiter} onChange={(delimiter) => set({ delimiter })} />
      <Segmented<D.MarkdownTableOptions["align"]>
        label="Align"
        value={o.align}
        onChange={(align) => set({ align })}
        options={[
          { value: "auto", label: "Auto" },
          { value: "left", label: "Left" },
          { value: "center", label: "Centre" },
          { value: "right", label: "Right" },
        ]}
      />
      <Check label="Line up columns" checked={o.pretty} onChange={(pretty) => set({ pretty })} />
      <Check label="First row is headers" checked={o.header} onChange={(header) => set({ header })} />
    </>
  ),
  transform: (input, o) =>
    run(input, () => {
      const r = D.markdownTable(input, o);
      return { output: r.md, stats: [plural(r.rows, "row"), plural(r.columns, "column")] };
    }),
};

// ── TOML ─────────────────────────────────────────────────────────────────

const toml: TextToolSpec<{ mode: "to-json" | "from-json"; indent: number }> = {
  defaults: { mode: "to-json", indent: 2 },
  sample: `# Cargo-style config
[package]
name = "billing"
version = "1.4.2"
authors = ["Asha Shah <asha@example.com>"]

[server]
host = "0.0.0.0"
port = 8080
started = 2026-04-01T09:30:00+05:30

[[server.routes]]
path = "/invoices"
cache = true

[[server.routes]]
path = "/health"
cache = false
`,
  accept: ".toml,.json,.txt",
  loading: "Loading the TOML parser…",
  placeholder: "Paste TOML (Cargo.toml, pyproject.toml, config.toml) or JSON.",
  outputFilename: (o) => (o.mode === "to-json" ? "config.json" : "config.toml"),
  Options: ({ options: o, set }) => (
    <>
      <Segmented<"to-json" | "from-json">
        label="Convert"
        value={o.mode}
        onChange={(mode) => set({ mode })}
        options={[
          { value: "to-json", label: "TOML → JSON" },
          { value: "from-json", label: "JSON → TOML" },
        ]}
      />
      {o.mode === "to-json" && <IndentPick value={o.indent} onChange={(indent) => set({ indent })} />}
    </>
  ),
  transform: (input, o) => run(input, async () => ({ output: o.mode === "to-json" ? await D.tomlToJson(input, o.indent) : await D.jsonToToml(input), stats: [o.mode === "to-json" ? "Valid TOML" : "Valid JSON"] })),
};

// ── SVG → JSX ────────────────────────────────────────────────────────────

const svgJsx: TextToolSpec<D.SvgJsxOptions> = {
  defaults: { component: "CheckIcon", typescript: true, spreadProps: true, currentColor: true, removeDimensions: true, native: false },
  sample: `<?xml version="1.0" encoding="UTF-8"?>
<!-- Exported from a design tool -->
<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" class="icon">
  <circle cx="12" cy="12" r="10" stroke="#6D5EFC" stroke-width="2" style="opacity:0.9"/>
  <path d="M8 12.5l2.5 2.5L16 9.5" stroke="#6D5EFC" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`,
  accept: ".svg,.txt",
  outputType: "text/plain",
  inputLabel: "SVG",
  outputLabel: "React component",
  placeholder: "Paste SVG markup or open an .svg file.",
  outputFilename: (o) => `${o.component || "Icon"}.${o.typescript ? "tsx" : "jsx"}`,
  Options: ({ options: o, set }) => (
    <>
      <TextInput label="Component name" value={o.component} onChange={(component) => set({ component })} placeholder="Icon" />
      <Segmented<"web" | "native">
        label="For"
        value={o.native ? "native" : "web"}
        onChange={(v) => set({ native: v === "native" })}
        options={[
          { value: "web", label: "React" },
          { value: "native", label: "React Native" },
        ]}
      />
      <Check label="TypeScript" checked={o.typescript} onChange={(typescript) => set({ typescript })} />
      <Check label="Pass props through" checked={o.spreadProps} onChange={(spreadProps) => set({ spreadProps })} />
      <Check label="Colours → currentColor" checked={o.currentColor} onChange={(currentColor) => set({ currentColor })} />
      <Check label="Remove width/height" checked={o.removeDimensions} onChange={(removeDimensions) => set({ removeDimensions })} />
    </>
  ),
  transform: (input, o) => run(input, () => ({ output: D.svgToJsx(input, o), stats: ["React component"] })),
};

export default textWidget({
  "csv-to-json": preset(csvToJson),
  "json-to-csv": preset(jsonToCsv),
  "json-schema": preset(jsonSchema),
  "yaml-json": preset(yamlJson),
  "json-path": preset(jsonPath),
  "json-to-typescript": preset(jsonToTs),
  "csv-to-sql": preset(csvToSql),
  "sql-insert-generator": preset(sqlInsert),
  "json-to-sql": preset(jsonToSql),
  "sql-in-clause": preset(inClause),
  "markdown-table-generator": preset(markdownTable),
  "toml-to-json": preset(toml),
  "svg-to-jsx": preset(svgJsx),
});

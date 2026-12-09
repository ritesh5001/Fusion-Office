"use client";

/**
 * CSV Studio: paste or open a CSV once, then profile, clean, dedupe, fill,
 * split, merge, sort, filter, validate, chart or convert it. Each CSV tool
 * page opens the studio on its own tab; results can be fed back in as the
 * new input to chain steps. Everything runs in the browser.
 */
import { useDeferredValue, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowLeftRight, ClipboardPaste, FileUp, ImageDown, Plus, Sparkles, Trash2, X } from "lucide-react";
import * as C from "@/lib/tools/engines/csv";
import { downloadFile } from "@/lib/tools/files";
import type { ToolDef } from "@/lib/tools/registry";
import { escapeXml, svgToPng } from "@/lib/tools/svgImage";
import { Label, NumberField, Segmented, Select, TextInput, Toggle } from "../controls";
import { CopyButton, DownloadButton, Panel } from "../shells/parts";
import { ItemTable, ReportHeading, StatGrid, n, plural } from "./kit";
import { cn } from "@/lib/cn";

type Tab = "profile" | "clean" | "duplicates" | "missing" | "split" | "merge" | "sort" | "validate" | "chart" | "convert" | "format";

const TABS: { id: Tab; label: string }[] = [
  { id: "profile", label: "Profile" },
  { id: "clean", label: "Clean" },
  { id: "duplicates", label: "Duplicates" },
  { id: "missing", label: "Missing values" },
  { id: "split", label: "Split column" },
  { id: "merge", label: "Merge columns" },
  { id: "sort", label: "Sort & filter" },
  { id: "validate", label: "Validate" },
  { id: "chart", label: "Chart" },
  { id: "convert", label: "Convert" },
  { id: "format", label: "Format" },
];

const TAB_OF: Record<string, { tab: Tab; inDelim?: C.Delimiter; outDelim?: C.Delimiter }> = {
  "csv-studio": { tab: "profile" },
  "csv-analyzer": { tab: "profile" },
  "csv-cleaner": { tab: "clean" },
  "csv-duplicates": { tab: "duplicates" },
  "csv-missing": { tab: "missing" },
  "csv-split-column": { tab: "split" },
  "csv-merge-columns": { tab: "merge" },
  "csv-sort-filter": { tab: "sort" },
  "csv-validator": { tab: "validate" },
  "csv-chart": { tab: "chart" },
  "csv-delimiter-converter": { tab: "convert", outDelim: ";" },
  "tsv-to-csv": { tab: "convert", inDelim: "\t", outDelim: "," },
  "csv-to-tsv": { tab: "convert", outDelim: "\t" },
  "csv-formatter": { tab: "format" },
};

const SAMPLE = `order_id,customer,email,city,state,product,qty,amount,status,placed_on
1001,Asha Shah,asha@example.com,Pune,Maharashtra,Notebook A5,3,435,delivered,2026-04-01
1002,Ravi Iyer,ravi@example,Chennai,Tamil Nadu,Gel pens (10),1,120,shipped,2026-04-01
1003,  Meera Nair ,meera@example.com,Kochi,Kerala,Desk lamp,1,1299,delivered,2026-04-02
1004,Imran Khan,imran@example.com,Lucknow,Uttar Pradesh,Notebook A5,5,725,cancelled,2026-04-02
1002,Ravi Iyer,ravi@example,Chennai,Tamil Nadu,Gel pens (10),1,120,shipped,2026-04-01
1005,Priya Patel,,Ahmedabad,Gujarat,Backpack,1,1899,delivered,2026-04-03
1006,"Das, Ananya",ananya@example.com,Kolkata,West Bengal,Ceramic mug,2,598,N/A,2026-04-03
1007,Karthik Rao,karthik@example.com,Bengaluru,Karnataka,Desk lamp,1,1299,delivered,04/04/2026
1008,Sneha Joshi,sneha@example.com,Pune,Maharashtra,Gel pens (10),4,,shipped,2026-04-05
1009,Arjun Singh,arjun@example.com,New Delhi,Delhi,Backpack,2,3798,delivered,2026-04-05`;

const MAX_FILE = 25 * 1024 * 1024;
const PREVIEW_ROWS = 100;

interface Result {
  table?: C.Table;
  /** Text output instead of a table (converted or formatted text). */
  text?: string;
  report?: ReactNode;
  note?: ReactNode;
}

// ── Small pieces ─────────────────────────────────────────────────────────

function ColumnChips({ header, value, onChange, label, single }: { header: string[]; value: number[]; onChange: (v: number[]) => void; label: string; single?: boolean }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>
        {header.map((h, i) => {
          const on = value.includes(i);
          const order = value.indexOf(i);
          return (
            <button
              key={`${h}-${i}`}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(single ? [i] : on ? value.filter((x) => x !== i) : [...value, i])}
              className={cn("rounded-full px-3 py-1 text-[12.5px] ring-1 ring-inset", on ? "bg-fg text-app ring-fg" : "text-fg-muted ring-line-strong hover:bg-raised hover:text-fg")}
            >
              {!single && on && value.length > 1 && <span className="mr-1 tabular-nums opacity-70">{order + 1}</span>}
              {h}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const colOptions = (header: string[]) => header.map((h, i) => ({ value: String(i), label: h }));

function Preview({ table, highlight }: { table: C.Table; highlight?: Set<number> }) {
  const rows = table.rows.slice(0, PREVIEW_ROWS);
  return (
    <div className="thin-scroll max-h-[520px] overflow-auto rounded-xl border border-line">
      <table className="w-full min-w-max border-collapse text-[13px]">
        <thead className="sticky top-0 bg-sunken text-fg-muted">
          <tr>
            <th scope="col" className="px-2.5 py-2 text-right font-medium tabular-nums text-fg-subtle">
              #
            </th>
            {table.header.map((h, i) => (
              <th key={i} scope="col" className="whitespace-nowrap px-3 py-2 text-left font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r, ri) => (
            <tr key={ri} className={cn("hover:bg-raised/60", highlight?.has(ri) && "bg-amber-400/[0.07]")}>
              <td className="px-2.5 py-1.5 text-right tabular-nums text-fg-subtle">{ri + 1}</td>
              {table.header.map((_, ci) => (
                <td key={ci} className={cn("max-w-[320px] truncate whitespace-pre px-3 py-1.5 text-fg", !r[ci]?.trim() && "text-fg-subtle")} title={r[ci]}>
                  {r[ci]?.trim() ? r[ci] : "·"}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {table.rows.length > PREVIEW_ROWS && <p className="border-t border-line px-3 py-2 text-[12px] text-fg-subtle">Showing the first {PREVIEW_ROWS} of {n(table.rows.length)} rows. Download to get all of them.</p>}
    </div>
  );
}

// ── Tabs ─────────────────────────────────────────────────────────────────

const TYPE_LABEL: Record<C.CellType, string> = { empty: "Empty", integer: "Whole number", number: "Number", boolean: "Yes/no", date: "Date", email: "Email", url: "URL", text: "Text" };
const fmt = (v: number | undefined) => (v === undefined ? "" : Math.abs(v) >= 1e6 || Number.isInteger(v) ? v.toLocaleString("en-IN") : v.toLocaleString("en-IN", { maximumFractionDigits: 2 }));

function profileTab(t: C.Table, ragged: ReturnType<typeof C.raggedRows>): Result {
  const cols = C.profile(t);
  const missing = cols.reduce((a, c) => a + c.missing, 0);
  const dupes = C.findDuplicates(t, { columns: [], ignoreCase: false, ignoreSpaces: false, keep: "first" }).removed;
  const cells = t.rows.length * t.header.length;
  return {
    report: (
      <div className="space-y-5">
        <StatGrid
          items={[
            { label: "Rows", value: n(t.rows.length), strong: true },
            { label: "Columns", value: n(t.header.length) },
            { label: "Missing cells", value: n(missing), hint: cells ? `${((missing / cells) * 100).toFixed(1)}% of ${n(cells)}` : undefined },
            { label: "Duplicate rows", value: n(dupes) },
            { label: "Rows with wrong cell count", value: n(ragged.length) },
            { label: "Numeric columns", value: n(cols.filter((c) => c.type === "number" || c.type === "integer").length) },
          ]}
        />
        <div className="thin-scroll overflow-x-auto rounded-xl border border-line">
          <table className="w-full min-w-max text-[13px]">
            <thead className="bg-sunken text-left text-fg-muted">
              <tr>
                {["Column", "Type", "Filled", "Missing", "Unique", "Min", "Max", "Average", "Median", "Most common"].map((h) => (
                  <th key={h} scope="col" className="px-3 py-2 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {cols.map((c) => (
                <tr key={c.index} className="align-top">
                  <td className="px-3 py-1.5 font-medium text-fg">{c.name}</td>
                  <td className="px-3 py-1.5 text-fg-muted">{TYPE_LABEL[c.type]}</td>
                  <td className="px-3 py-1.5 tabular-nums">{n(c.filled)}</td>
                  <td className={cn("px-3 py-1.5 tabular-nums", c.missing > 0 && "text-amber-300")}>{n(c.missing)}</td>
                  <td className="px-3 py-1.5 tabular-nums">{n(c.unique)}</td>
                  <td className="px-3 py-1.5 tabular-nums">{c.min !== undefined ? fmt(c.min) : c.filled ? `${c.minLength} chars` : ""}</td>
                  <td className="px-3 py-1.5 tabular-nums">{c.max !== undefined ? fmt(c.max) : c.filled ? `${c.maxLength} chars` : ""}</td>
                  <td className="px-3 py-1.5 tabular-nums">{fmt(c.mean)}</td>
                  <td className="px-3 py-1.5 tabular-nums">{fmt(c.median)}</td>
                  <td className="max-w-[260px] px-3 py-1.5 text-fg-muted">{c.top.slice(0, 3).map(([v, k]) => `${v.length > 24 ? `${v.slice(0, 23)}…` : v} (${k})`).join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {ragged.length > 0 && (
          <p className="text-[13.5px] text-fg-muted">
            {plural(ragged.length, "row")} {ragged.length === 1 ? "has" : "have"} a different number of cells from the header (first: line {ragged[0].row}, {ragged[0].cells} cells instead of {ragged[0].expected}). Short rows are padded with empty cells here. Check for a missing or extra delimiter, or an unquoted comma.
          </p>
        )}
      </div>
    ),
  };
}

export default function CsvTools({ tool }: { tool: ToolDef }) {
  const preset = TAB_OF[tool.slug] ?? { tab: "profile" as Tab };
  const [input, setInput] = useState("");
  const [delim, setDelim] = useState<C.Delimiter | "auto">(preset.inDelim ?? "auto");
  const [header, setHeader] = useState(true);
  const [tab, setTab] = useState<Tab>(preset.tab);
  const [note, setNote] = useState<string | null>(null);
  const [outDelim, setOutDelim] = useState<C.Delimiter | "same">(preset.outDelim ?? "same");
  const picker = useRef<HTMLInputElement>(null);

  // Per-tab options.
  const [clean, setClean] = useState<C.CleanOptions>(C.CLEAN_DEFAULTS);
  const [dedupe, setDedupe] = useState<C.DedupeOptions>({ columns: [], ignoreCase: true, ignoreSpaces: true, keep: "first" });
  const [miss, setMiss] = useState<C.MissingOptions>({ columns: [], mode: "report", value: "", words: true });
  const [split, setSplit] = useState<C.SplitOptions>({ column: 0, separator: " ", limit: 0, names: "", keepOriginal: false, trim: true });
  const [merge, setMerge] = useState<C.MergeOptions>({ columns: [], separator: " ", name: "", skipEmpty: true, removeOriginals: false });
  const [sf, setSf] = useState<C.SortFilterOptions>({ conditions: [], join: "all", sort: [], ignoreCase: true });
  const [rules, setRules] = useState<Record<number, C.ColumnRule> | null>(null);
  const [chart, setChart] = useState<C.ChartOptions & { kind: "bar" | "column" | "line" | "pie" }>({ label: 0, value: 0, agg: "count", sort: "value", limit: 12, kind: "bar" });
  const [conv, setConv] = useState<{ quote: "needed" | "all"; eol: "\n" | "\r\n"; bom: boolean }>({ quote: "needed", eol: "\n", bom: false });
  const [format, setFormat] = useState<{ mode: "normalize" | "aligned"; maxWidth: number }>({ mode: "normalize", maxWidth: 40 });

  const deferred = useDeferredValue(input);
  const parsed = useMemo(() => (deferred.trim() ? C.parseCsv(deferred, delim) : null), [deferred, delim]);
  const table = useMemo(() => (parsed ? C.toTable(parsed.rows, header) : null), [parsed, header]);
  const ragged = useMemo(() => (parsed ? C.raggedRows(parsed.rows, header) : []), [parsed, header]);
  const usedDelim = parsed?.delimiter ?? ",";
  const writeDelim = outDelim === "same" ? usedDelim : outDelim;

  const loadText = (text: string, from: string | null) => {
    setInput(text);
    setNote(from);
    setRules(null);
  };

  const loadFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_FILE) {
      setNote(`${file.name} is larger than 25 MB. Split it first or open a smaller file.`);
      return;
    }
    if (/\.(xlsx|xls|ods)$/i.test(file.name)) {
      setNote("That's a spreadsheet, not a CSV. Save it as CSV in Excel or Sheets (File → Download → CSV), or copy the cells and paste them here.");
      return;
    }
    if (/\.tsv$/i.test(file.name)) setDelim("\t");
    loadText(await file.text(), `Opened ${file.name}`);
  };

  const paste = async () => {
    try {
      loadText(await navigator.clipboard.readText(), "Pasted from the clipboard");
    } catch {
      setNote("Your browser blocked reading the clipboard. Press Ctrl+V (⌘V on Mac) in the box instead.");
    }
  };

  const colCount = table?.header.length ?? 0;
  const safeCol = (i: number) => Math.min(Math.max(0, i), Math.max(0, colCount - 1));

  const result: Result | null = useMemo(() => {
    if (!table) return null;
    try {
      switch (tab) {
        case "profile":
          return profileTab(table, ragged);
        case "clean": {
          const r = C.cleanTable(table, clean);
          return { table: r.table, note: r.changes.length ? r.changes.join(" · ") : "Nothing needed cleaning with these options." };
        }
        case "duplicates": {
          const r = C.findDuplicates(table, { ...dedupe, columns: dedupe.columns.filter((c) => c < colCount) });
          return {
            table: r.table,
            note: r.removed ? `Removed ${plural(r.removed, "duplicate row")}, keeping the ${dedupe.keep} of each.` : "No duplicate rows found.",
            report: r.groups.length ? (
              <>
                <ReportHeading>Repeated {dedupe.columns.length ? "values" : "rows"}</ReportHeading>
                <ItemTable mono={false} empty="" rows={r.groups.slice(0, 50).map((g, i) => ({ key: String(i), cells: [g.key.length > 120 ? `${g.key.slice(0, 119)}…` : g.key, `rows ${g.rows.slice(0, 6).join(", ")}${g.rows.length > 6 ? "…" : ""}`, `×${g.count}`] }))} />
              </>
            ) : undefined,
          };
        }
        case "missing": {
          const r = C.handleMissing(table, { ...miss, columns: miss.columns.filter((c) => c < colCount) });
          return {
            table: miss.mode === "report" ? undefined : r.table,
            note: miss.mode === "report" ? undefined : miss.mode === "remove-rows" ? `Removed ${plural(r.rowsWithMissing, "row")} with missing values.` : `Filled ${plural(r.filled, "cell")}.`,
            report: (
              <>
                <StatGrid className="mb-4" items={[{ label: "Rows with a missing value", value: n(r.rowsWithMissing), strong: true }, { label: "Complete rows", value: n(table.rows.length - r.rowsWithMissing) }, { label: "Missing cells", value: n(r.perColumn.reduce((a, c) => a + c.missing, 0)) }]} />
                <ItemTable mono={false} empty="" rows={r.perColumn.map((c) => ({ key: c.name, cells: [c.name, c.missing ? `${((c.missing / Math.max(1, table.rows.length)) * 100).toFixed(1)}%` : "", n(c.missing)] }))} />
              </>
            ),
          };
        }
        case "split": {
          const r = C.splitColumn(table, { ...split, column: safeCol(split.column) });
          return { table: r.table, note: `Split ${table.header[safeCol(split.column)]} into ${plural(r.parts, "column")}.` };
        }
        case "merge": {
          const cols = merge.columns.filter((c) => c < colCount);
          if (cols.length < 2) return { note: "Pick two or more columns to merge, in the order they should be joined." };
          return { table: C.mergeColumns(table, { ...merge, columns: cols }) };
        }
        case "sort": {
          const r = C.sortFilter(table, sf);
          return { table: r, note: sf.conditions.length ? `${plural(r.rows.length, "row")} of ${n(table.rows.length)} match.` : undefined };
        }
        case "validate": {
          const rs = rules ?? Object.fromEntries(C.profile(table).map((p) => [p.index, C.suggestRule(p)]));
          const problems = C.validate(table, rs, ragged);
          const bad = new Set(problems.map((p) => p.row - 2).filter((r) => r >= 0));
          return {
            note: problems.length ? `${plural(problems.length, "problem")} in ${plural(bad.size, "row")}.` : "Every row passes the rules.",
            report: problems.length ? (
              <>
                <ReportHeading>Problems</ReportHeading>
                <ItemTable mono={false} empty="" rows={problems.slice(0, 300).map((p, i) => ({ key: String(i), cells: [`Line ${p.row}`, p.column, p.value ? `“${p.value.length > 40 ? `${p.value.slice(0, 39)}…` : p.value}”` : "", p.message] }))} />
                {problems.length > 300 && <p className="mt-2 text-[12px] text-fg-subtle">Showing the first 300. Download the report for all of them.</p>}
              </>
            ) : undefined,
            text: problems.length ? C.writeCsv([["line", "column", "value", "problem"], ...problems.map((p) => [String(p.row), p.column, p.value, p.message])]) : undefined,
          };
        }
        case "chart":
          return { report: <ChartView table={table} o={{ ...chart, label: safeCol(chart.label), value: safeCol(chart.value) }} /> };
        case "convert": {
          const text = C.writeCsv(C.tableRows(table, header), { delimiter: writeDelim, quote: conv.quote, eol: conv.eol });
          return { text: (conv.bom ? "﻿" : "") + text, note: `${C.delimiterName(usedDelim)} → ${C.delimiterName(writeDelim)}` };
        }
        case "format":
          return format.mode === "aligned" ? { text: C.alignedText(table, format.maxWidth) } : { text: C.writeCsv(C.tableRows(C.cleanTable(table, { ...C.CLEAN_DEFAULTS, removeEmptyColumns: false }).table, header), { delimiter: writeDelim, quote: conv.quote }), note: "Trimmed spaces, removed empty rows, padded short rows and re-quoted every field consistently." };
      }
    } catch (e) {
      return { note: e instanceof Error ? e.message : "Couldn't do that with this data." };
    }
  }, [table, tab, ragged, clean, dedupe, miss, split, merge, sf, rules, chart, conv, format, colCount, header, writeDelim, usedDelim]);

  const outText = result?.text ?? (result?.table ? C.writeCsv(C.tableRows(result.table, header), { delimiter: writeDelim }) : "");
  const ext = writeDelim === "\t" ? "tsv" : "csv";
  const outName = tab === "validate" ? "csv-problems.csv" : tab === "format" && format.mode === "aligned" ? "table.txt" : `${tool.slug.replace(/^csv-|-csv$|^tsv-to-|-to-tsv$/g, "") || "data"}.${ext}`;

  return (
    <div className="space-y-4">
      <Panel
        title="Your CSV"
        bodyClassName="p-0"
        actions={
          <>
            <button type="button" onClick={() => loadText(preset.inDelim === "\t" ? C.writeCsv(C.parseCsv(SAMPLE, ",").rows, { delimiter: "\t" }) : SAMPLE, "Example: online orders")} className="btn btn-ghost btn-sm">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Example
            </button>
            <button type="button" onClick={paste} className="btn btn-ghost btn-sm">
              <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" /> Paste
            </button>
            <button type="button" onClick={() => picker.current?.click()} className="btn btn-ghost btn-sm">
              <FileUp className="h-3.5 w-3.5" aria-hidden="true" /> Open file
            </button>
            {input && (
              <button type="button" onClick={() => loadText("", null)} className="btn btn-ghost btn-sm" aria-label="Clear">
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
            <input ref={picker} type="file" accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,.xlsx,.xls,.ods" className="hidden" onChange={(e) => (loadFile(e.target.files?.[0]), (e.target.value = ""))} />
          </>
        }
      >
        <textarea
          value={input}
          onChange={(e) => (setInput(e.target.value), setNote(null))}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            const f = e.dataTransfer.files?.[0];
            if (f) {
              e.preventDefault();
              loadFile(f);
            }
          }}
          placeholder="Paste CSV or TSV, copy cells from Excel or Google Sheets, or drop a .csv file here."
          spellCheck={false}
          aria-label="CSV input"
          className="block h-[clamp(160px,26vh,300px)] w-full resize-y bg-transparent px-4 py-3 font-mono text-[12.5px] leading-[1.55] text-fg outline-none placeholder:text-fg-subtle"
        />
        <div className="flex flex-wrap items-end gap-x-5 gap-y-3 border-t border-line px-4 py-3">
          <div className="w-40">
            <Select<C.Delimiter | "auto"> label="Delimiter" value={delim} onChange={setDelim} options={[{ value: "auto", label: "Detect" }, ...C.DELIMITERS]} />
          </div>
          <div className="pb-2">
            <Toggle label="First row is headers" checked={header} onChange={setHeader} />
          </div>
          <p className="ml-auto pb-2 text-[12.5px] tabular-nums text-fg-subtle" aria-live="polite">
            {note ?? (table ? `${plural(table.rows.length, "row")} × ${plural(table.header.length, "column")} · ${C.delimiterName(usedDelim)} separated${parsed?.unclosedQuoteLine ? ` · quote on line ${parsed.unclosedQuoteLine} never closes` : ""}` : "Nothing is uploaded: the file is read in your browser.")}
          </p>
        </div>
      </Panel>

      <div role="tablist" aria-label="What to do" className="thin-scroll flex gap-1 overflow-x-auto rounded-xl border border-line bg-surface p-1">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={cn("shrink-0 rounded-lg px-3 py-1.5 text-[13px] font-medium", tab === t.id ? "bg-raised text-fg ring-1 ring-inset ring-line-strong" : "text-fg-muted hover:text-fg")}>
            {t.label}
          </button>
        ))}
      </div>

      {!table ? (
        <p className="card px-4 py-8 text-center text-[14px] text-fg-muted">
          Paste a CSV above, open a file, or{" "}
          <button type="button" className="font-medium text-accent underline-offset-2 hover:underline" onClick={() => loadText(SAMPLE, "Example: online orders")}>
            try the example
          </button>
          .
        </p>
      ) : (
        <div role="tabpanel" className="space-y-4">
          <TabOptions
            tab={tab}
            header={table.header}
            state={{ clean, setClean, dedupe, setDedupe, miss, setMiss, split, setSplit, merge, setMerge, sf, setSf, chart, setChart, conv, setConv, format, setFormat }}
            rules={rules ?? Object.fromEntries(C.profile(table).map((p) => [p.index, C.suggestRule(p)]))}
            setRules={setRules}
            outDelim={outDelim}
            setOutDelim={setOutDelim}
          />
          {result && (
            <Panel
              title="Result"
              actions={
                outText ? (
                  <>
                    <CopyButton text={outText} />
                    <DownloadButton data={outText} filename={outName} type={ext === "tsv" ? "text/tab-separated-values" : "text/csv"} />
                    {(result.table || (result.text && tab !== "validate" && !(tab === "format" && format.mode === "aligned"))) && (
                      <button type="button" className="btn btn-ghost btn-sm" title="Use the result as the new input, to do another step" onClick={() => (setInput(outText), setNote("Using the result as input"), setRules(null), outDelim !== "same" && setDelim(outDelim))}>
                        <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" /> Use as input
                      </button>
                    )}
                  </>
                ) : undefined
              }
              bodyClassName="space-y-4"
            >
              {result.note && (
                <p className="text-[13.5px] text-fg-muted" aria-live="polite">
                  {result.note}
                </p>
              )}
              {result.report}
              {result.table && <Preview table={result.table} />}
              {result.text && tab !== "validate" && (
                <pre className="thin-scroll max-h-[480px] overflow-auto whitespace-pre rounded-lg bg-sunken px-4 py-3 font-mono text-[12.5px] leading-relaxed text-fg">
                  {result.text.length > 200_000 ? `${result.text.slice(0, 200_000)}\n…` : result.text}
                </pre>
              )}
            </Panel>
          )}
        </div>
      )}
    </div>
  );
}

// ── Options per tab ──────────────────────────────────────────────────────

interface TabState {
  clean: C.CleanOptions;
  setClean: (v: C.CleanOptions) => void;
  dedupe: C.DedupeOptions;
  setDedupe: (v: C.DedupeOptions) => void;
  miss: C.MissingOptions;
  setMiss: (v: C.MissingOptions) => void;
  split: C.SplitOptions;
  setSplit: (v: C.SplitOptions) => void;
  merge: C.MergeOptions;
  setMerge: (v: C.MergeOptions) => void;
  sf: C.SortFilterOptions;
  setSf: (v: C.SortFilterOptions) => void;
  chart: C.ChartOptions & { kind: "bar" | "column" | "line" | "pie" };
  setChart: (v: C.ChartOptions & { kind: "bar" | "column" | "line" | "pie" }) => void;
  conv: { quote: "needed" | "all"; eol: "\n" | "\r\n"; bom: boolean };
  setConv: (v: { quote: "needed" | "all"; eol: "\n" | "\r\n"; bom: boolean }) => void;
  format: { mode: "normalize" | "aligned"; maxWidth: number };
  setFormat: (v: { mode: "normalize" | "aligned"; maxWidth: number }) => void;
}

const OutDelim = ({ value, onChange }: { value: C.Delimiter | "same"; onChange: (v: C.Delimiter | "same") => void }) => (
  <div className="w-44">
    <Select<C.Delimiter | "same"> label="Output delimiter" value={value} onChange={onChange} options={[{ value: "same", label: "Same as input" }, ...C.DELIMITERS]} />
  </div>
);

function TabOptions({ tab, header, state: s, rules, setRules, outDelim, setOutDelim }: { tab: Tab; header: string[]; state: TabState; rules: Record<number, C.ColumnRule>; setRules: (r: Record<number, C.ColumnRule>) => void; outDelim: C.Delimiter | "same"; setOutDelim: (v: C.Delimiter | "same") => void }) {
  const box = (children: ReactNode) => <div className="card flex flex-wrap items-end gap-x-6 gap-y-4 px-4 py-3.5">{children}</div>;
  switch (tab) {
    case "profile":
      return null;
    case "clean": {
      const c = s.clean;
      const set = (p: Partial<C.CleanOptions>) => s.setClean({ ...c, ...p });
      return box(
        <>
          <Toggle label="Trim spaces" checked={c.trim} onChange={(trim) => set({ trim })} />
          <Toggle label="Collapse double spaces" checked={c.collapseSpaces} onChange={(collapseSpaces) => set({ collapseSpaces })} />
          <Toggle label="Remove empty rows" checked={c.removeEmptyRows} onChange={(removeEmptyRows) => set({ removeEmptyRows })} />
          <Toggle label="Remove empty columns" checked={c.removeEmptyColumns} onChange={(removeEmptyColumns) => set({ removeEmptyColumns })} />
          <Toggle label="Blank out N/A, null, -" checked={c.blankMissingWords} onChange={(blankMissingWords) => set({ blankMissingWords })} />
          <Toggle label="Remove invisible characters" checked={c.stripInvisible} onChange={(stripInvisible) => set({ stripInvisible })} />
          <Segmented<C.CleanOptions["headerCase"]>
            label="Headers"
            value={c.headerCase}
            onChange={(headerCase) => set({ headerCase })}
            options={[
              { value: "keep", label: "As is" },
              { value: "snake", label: "snake_case" },
              { value: "title", label: "Title Case" },
              { value: "lower", label: "lower" },
            ]}
          />
          <OutDelim value={outDelim} onChange={setOutDelim} />
        </>,
      );
    }
    case "duplicates": {
      const d = s.dedupe;
      return box(
        <>
          <div className="w-full">
            <ColumnChips header={header} value={d.columns} onChange={(columns) => s.setDedupe({ ...d, columns })} label="Match on columns (none = whole row)" />
          </div>
          <Toggle label="Ignore case" checked={d.ignoreCase} onChange={(ignoreCase) => s.setDedupe({ ...d, ignoreCase })} />
          <Toggle label="Ignore extra spaces" checked={d.ignoreSpaces} onChange={(ignoreSpaces) => s.setDedupe({ ...d, ignoreSpaces })} />
          <Segmented<"first" | "last">
            label="Keep"
            value={d.keep}
            onChange={(keep) => s.setDedupe({ ...d, keep })}
            options={[
              { value: "first", label: "First" },
              { value: "last", label: "Last" },
            ]}
          />
          <OutDelim value={outDelim} onChange={setOutDelim} />
        </>,
      );
    }
    case "missing": {
      const m = s.miss;
      return box(
        <>
          <div className="w-full">
            <ColumnChips header={header} value={m.columns} onChange={(columns) => s.setMiss({ ...m, columns })} label="Columns (none = all)" />
          </div>
          <div className="w-56">
            <Select<C.FillMode>
              label="Do"
              value={m.mode}
              onChange={(mode) => s.setMiss({ ...m, mode })}
              options={[
                { value: "report", label: "Just report" },
                { value: "remove-rows", label: "Remove those rows" },
                { value: "value", label: "Fill with a value" },
                { value: "previous", label: "Fill with the value above" },
                { value: "mean", label: "Fill with the average" },
                { value: "median", label: "Fill with the median" },
                { value: "mode", label: "Fill with the most common" },
              ]}
            />
          </div>
          {m.mode === "value" && <TextInput label="Fill value" value={m.value} onChange={(value) => s.setMiss({ ...m, value })} placeholder="Unknown" />}
          <Toggle label="Count N/A, null, - as missing" checked={m.words} onChange={(words) => s.setMiss({ ...m, words })} />
          <OutDelim value={outDelim} onChange={setOutDelim} />
        </>,
      );
    }
    case "split": {
      const p = s.split;
      return box(
        <>
          <div className="w-48">
            <Select label="Column" value={String(Math.min(p.column, header.length - 1))} onChange={(v) => s.setSplit({ ...p, column: Number(v) })} options={colOptions(header)} />
          </div>
          <div className="w-44">
            <Select
              label="Split at"
              value={[" ", ",", ";", "-", "/", "|", "@", "\\t"].includes(p.separator) ? p.separator : "custom"}
              onChange={(v) => s.setSplit({ ...p, separator: v === "custom" ? ":" : v })}
              options={[
                { value: " ", label: "Space" },
                { value: ",", label: "Comma" },
                { value: ";", label: "Semicolon" },
                { value: "-", label: "Dash" },
                { value: "/", label: "Slash" },
                { value: "|", label: "Pipe" },
                { value: "@", label: "@ (emails)" },
                { value: "\\t", label: "Tab" },
                { value: "custom", label: "Other…" },
              ]}
            />
          </div>
          {![" ", ",", ";", "-", "/", "|", "@", "\\t"].includes(p.separator) && <TextInput label="Separator" value={p.separator} onChange={(separator) => s.setSplit({ ...p, separator })} />}
          <NumberField label="Most parts (0 = all)" value={p.limit} min={0} max={50} onChange={(v) => s.setSplit({ ...p, limit: Math.max(0, Math.round(v) || 0) })} />
          <TextInput label="New column names" value={p.names} onChange={(names) => s.setSplit({ ...p, names })} placeholder="first_name, last_name" />
          <Toggle label="Keep the original" checked={p.keepOriginal} onChange={(keepOriginal) => s.setSplit({ ...p, keepOriginal })} />
          <OutDelim value={outDelim} onChange={setOutDelim} />
        </>,
      );
    }
    case "merge": {
      const m = s.merge;
      return box(
        <>
          <div className="w-full">
            <ColumnChips header={header} value={m.columns} onChange={(columns) => s.setMerge({ ...m, columns })} label="Columns, in order" />
          </div>
          <TextInput label="Join with" value={m.separator} onChange={(separator) => s.setMerge({ ...m, separator })} placeholder="space" />
          <TextInput label="New column name" value={m.name} onChange={(name) => s.setMerge({ ...m, name })} placeholder={m.columns.map((i) => header[i]).join(" ") || "full_name"} />
          <Toggle label="Skip empty cells" checked={m.skipEmpty} onChange={(skipEmpty) => s.setMerge({ ...m, skipEmpty })} />
          <Toggle label="Remove the merged columns" checked={m.removeOriginals} onChange={(removeOriginals) => s.setMerge({ ...m, removeOriginals })} />
          <OutDelim value={outDelim} onChange={setOutDelim} />
        </>,
      );
    }
    case "sort":
      return <SortFilterOptions header={header} o={s.sf} set={s.setSf} outDelim={outDelim} setOutDelim={setOutDelim} />;
    case "validate":
      return (
        <div className="card space-y-3 px-4 py-3.5">
          <p className="text-[13px] text-fg-muted">Rules were guessed from each column&apos;s values. Change them to match what the data should be.</p>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {header.map((h, i) => {
              const r = rules[i] ?? { rule: "any", arg: "", required: false };
              const def = C.RULES.find((x) => x.value === r.rule);
              const set = (p: Partial<C.ColumnRule>) => setRules({ ...rules, [i]: { ...r, ...p } });
              return (
                <div key={i} className="space-y-2 rounded-lg border border-line px-3 py-2.5">
                  <p className="truncate text-[13px] font-semibold text-fg">{h}</p>
                  <Select<C.Rule> label="Must be" value={r.rule} onChange={(rule) => set({ rule })} options={C.RULES} />
                  {def?.arg && <TextInput label={def.arg} value={r.arg} onChange={(arg) => set({ arg })} />}
                  {r.rule !== "required" && <Toggle label="Required" checked={r.required} onChange={(required) => set({ required })} />}
                </div>
              );
            })}
          </div>
        </div>
      );
    case "chart": {
      const c = s.chart;
      const set = (p: Partial<typeof c>) => s.setChart({ ...c, ...p });
      return box(
        <>
          <Segmented<typeof c.kind>
            label="Chart"
            value={c.kind}
            onChange={(kind) => set({ kind })}
            options={[
              { value: "bar", label: "Bars" },
              { value: "column", label: "Columns" },
              { value: "line", label: "Line" },
              { value: "pie", label: "Pie" },
            ]}
          />
          <div className="w-44">
            <Select label="Group by" value={String(Math.min(c.label, header.length - 1))} onChange={(v) => set({ label: Number(v) })} options={colOptions(header)} />
          </div>
          <div className="w-40">
            <Select<C.Aggregate>
              label="Show"
              value={c.agg}
              onChange={(agg) => set({ agg })}
              options={[
                { value: "count", label: "Count of rows" },
                { value: "sum", label: "Sum of" },
                { value: "mean", label: "Average of" },
                { value: "min", label: "Smallest" },
                { value: "max", label: "Largest" },
              ]}
            />
          </div>
          {c.agg !== "count" && (
            <div className="w-44">
              <Select label="Column" value={String(Math.min(c.value, header.length - 1))} onChange={(v) => set({ value: Number(v) })} options={colOptions(header)} />
            </div>
          )}
          <Segmented<C.ChartOptions["sort"]>
            label="Order"
            value={c.sort}
            onChange={(sort) => set({ sort })}
            options={[
              { value: "value", label: "Biggest first" },
              { value: "label", label: "A–Z" },
              { value: "original", label: "As in file" },
            ]}
          />
          <NumberField label="Most groups" value={c.limit} min={2} max={60} onChange={(v) => set({ limit: Math.max(2, Math.min(60, Math.round(v) || 12)) })} />
        </>,
      );
    }
    case "convert": {
      const c = s.conv;
      return box(
        <>
          <OutDelim value={outDelim} onChange={setOutDelim} />
          <Segmented<"needed" | "all">
            label="Quotes"
            value={c.quote}
            onChange={(quote) => s.setConv({ ...c, quote })}
            options={[
              { value: "needed", label: "Only when needed" },
              { value: "all", label: "Every field" },
            ]}
          />
          <Segmented<"\n" | "\r\n">
            label="Line endings"
            value={c.eol}
            onChange={(eol) => s.setConv({ ...c, eol })}
            options={[
              { value: "\n", label: "LF (Mac, Linux)" },
              { value: "\r\n", label: "CRLF (Windows)" },
            ]}
          />
          <Toggle label="Excel-friendly (BOM)" hint="So Excel shows ₹ and Hindi correctly" checked={c.bom} onChange={(bom) => s.setConv({ ...c, bom })} />
        </>,
      );
    }
    case "format": {
      const f = s.format;
      return box(
        <>
          <Segmented<"normalize" | "aligned">
            label="Make"
            value={f.mode}
            onChange={(mode) => s.setFormat({ ...f, mode })}
            options={[
              { value: "normalize", label: "Tidy CSV" },
              { value: "aligned", label: "Aligned text table" },
            ]}
          />
          {f.mode === "aligned" ? <NumberField label="Widest column" value={f.maxWidth} min={8} max={200} onChange={(v) => s.setFormat({ ...f, maxWidth: Math.max(8, Math.min(200, Math.round(v) || 40)) })} /> : <OutDelim value={outDelim} onChange={setOutDelim} />}
        </>,
      );
    }
  }
}

function SortFilterOptions({ header, o, set, outDelim, setOutDelim }: { header: string[]; o: C.SortFilterOptions; set: (v: C.SortFilterOptions) => void; outDelim: C.Delimiter | "same"; setOutDelim: (v: C.Delimiter | "same") => void }) {
  const cols = colOptions(header);
  return (
    <div className="card space-y-4 px-4 py-3.5">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-[13px] font-semibold text-fg">Filter rows</p>
          {o.conditions.length > 1 && (
            <Segmented<"all" | "any">
              label="Match"
              value={o.join}
              onChange={(join) => set({ ...o, join })}
              options={[
                { value: "all", label: "All conditions" },
                { value: "any", label: "Any condition" },
              ]}
            />
          )}
        </div>
        {o.conditions.map((c, i) => {
          const op = C.FILTER_OPS.find((f) => f.value === c.op);
          const upd = (p: Partial<C.Condition>) => set({ ...o, conditions: o.conditions.map((x, j) => (j === i ? { ...x, ...p } : x)) });
          return (
            <div key={i} className="flex flex-wrap items-end gap-2">
              <div className="w-44">
                <Select label="Column" value={String(Math.min(c.column, header.length - 1))} onChange={(v) => upd({ column: Number(v) })} options={cols} />
              </div>
              <div className="w-40">
                <Select<C.FilterOp> label="Condition" value={c.op} onChange={(op2) => upd({ op: op2 })} options={C.FILTER_OPS} />
              </div>
              {op?.needsValue && (
                <div className="w-48">
                  <TextInput label="Value" value={c.value} onChange={(value) => upd({ value })} />
                </div>
              )}
              <button type="button" className="btn btn-ghost btn-sm mb-1" aria-label="Remove condition" onClick={() => set({ ...o, conditions: o.conditions.filter((_, j) => j !== i) })}>
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          );
        })}
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => set({ ...o, conditions: [...o.conditions, { column: 0, op: "contains", value: "" }] })}>
          <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add a condition
        </button>
      </div>
      <div className="space-y-2">
        <p className="text-[13px] font-semibold text-fg">Sort by</p>
        {o.sort.map((k, i) => (
          <div key={i} className="flex flex-wrap items-end gap-2">
            <div className="w-44">
              <Select label={i ? "Then by" : "Column"} value={String(Math.min(k.column, header.length - 1))} onChange={(v) => set({ ...o, sort: o.sort.map((x, j) => (j === i ? { ...x, column: Number(v) } : x)) })} options={cols} />
            </div>
            <Segmented<"asc" | "desc">
              label="Order"
              value={k.dir}
              onChange={(dir) => set({ ...o, sort: o.sort.map((x, j) => (j === i ? { ...x, dir } : x)) })}
              options={[
                { value: "asc", label: "A→Z, 0→9" },
                { value: "desc", label: "Z→A, 9→0" },
              ]}
            />
            <button type="button" className="btn btn-ghost btn-sm mb-1" aria-label="Remove sort" onClick={() => set({ ...o, sort: o.sort.filter((_, j) => j !== i) })}>
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ))}
        {o.sort.length < 3 && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => set({ ...o, sort: [...o.sort, { column: 0, dir: "asc" }] })}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" /> {o.sort.length ? "Add another sort" : "Add a sort"}
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-end gap-6">
        <Toggle label="Ignore case" checked={o.ignoreCase} onChange={(ignoreCase) => set({ ...o, ignoreCase })} />
        <OutDelim value={outDelim} onChange={setOutDelim} />
      </div>
    </div>
  );
}

// ── Chart ────────────────────────────────────────────────────────────────

const PALETTE = ["#6d5efc", "#22c3a6", "#f59e0b", "#ef4f6b", "#3b82f6", "#a855f7", "#10b981", "#f97316", "#06b6d4", "#e11d48", "#84cc16", "#8b5cf6"];

function chartSvg(data: { label: string; value: number }[], kind: "bar" | "column" | "line" | "pie", title: string): string {
  const fmtV = (v: number) => (Math.abs(v) >= 1e5 ? v.toLocaleString("en-IN", { maximumFractionDigits: 0 }) : v.toLocaleString("en-IN", { maximumFractionDigits: 2 }));
  const cut = (s: string, k: number) => (s.length > k ? `${s.slice(0, k - 1)}…` : s);
  const font = `font-family="system-ui, -apple-system, Segoe UI, Roboto, sans-serif"`;
  const max = Math.max(0, ...data.map((d) => d.value)) || 1;
  if (kind === "pie") {
    const W = 720;
    const H = Math.max(360, 60 + data.length * 26);
    const total = data.reduce((a, d) => a + Math.max(0, d.value), 0) || 1;
    let a0 = -Math.PI / 2;
    const cx = 200;
    const cy = H / 2;
    const r = 150;
    const slices = data
      .map((d, i) => {
        const a1 = a0 + (Math.max(0, d.value) / total) * Math.PI * 2;
        const large = a1 - a0 > Math.PI ? 1 : 0;
        const p = data.length === 1 ? `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${PALETTE[i % PALETTE.length]}"/>` : `<path d="M${cx},${cy} L${cx + r * Math.cos(a0)},${cy + r * Math.sin(a0)} A${r},${r} 0 ${large} 1 ${cx + r * Math.cos(a1)},${cy + r * Math.sin(a1)} Z" fill="${PALETTE[i % PALETTE.length]}" stroke="#fff" stroke-width="1.5"/>`;
        a0 = a1;
        return p;
      })
      .join("");
    const legend = data.map((d, i) => `<rect x="400" y="${40 + i * 26}" width="12" height="12" rx="3" fill="${PALETTE[i % PALETTE.length]}"/><text x="420" y="${50 + i * 26}" font-size="13" fill="#334" ${font}>${escapeXml(cut(d.label, 28))}: ${fmtV(d.value)} (${Math.round((Math.max(0, d.value) / total) * 100)}%)</text>`).join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="100%" height="100%" fill="#fff"/><text x="20" y="26" font-size="15" font-weight="600" fill="#112" ${font}>${escapeXml(title)}</text>${slices}${legend}</svg>`;
  }
  if (kind === "bar") {
    const W = 760;
    const rowH = 26;
    const left = 180;
    const H = 50 + data.length * rowH + 10;
    const bw = W - left - 90;
    const bars = data
      .map((d, i) => {
        const y = 44 + i * rowH;
        const w = Math.max(1, (Math.max(0, d.value) / max) * bw);
        return `<text x="${left - 8}" y="${y + 13}" font-size="12.5" text-anchor="end" fill="#334" ${font}>${escapeXml(cut(d.label, 26))}</text><rect x="${left}" y="${y + 2}" width="${w}" height="${rowH - 8}" rx="3" fill="${PALETTE[0]}"/><text x="${left + w + 6}" y="${y + 13}" font-size="12" fill="#556" ${font}>${fmtV(d.value)}</text>`;
      })
      .join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="100%" height="100%" fill="#fff"/><text x="20" y="26" font-size="15" font-weight="600" fill="#112" ${font}>${escapeXml(title)}</text>${bars}</svg>`;
  }
  // Column and line charts share axes.
  const W = 760;
  const H = 400;
  const L = 70;
  const R = 20;
  const T = 44;
  const B = 90;
  const pw = W - L - R;
  const ph = H - T - B;
  const step = pw / Math.max(1, data.length);
  const ticks = 4;
  const grid = Array.from({ length: ticks + 1 }, (_, i) => {
    const v = (max / ticks) * i;
    const y = T + ph - (v / max) * ph;
    return `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" stroke="#e5e7ef"/><text x="${L - 8}" y="${y + 4}" font-size="11" text-anchor="end" fill="#667" ${font}>${fmtV(v)}</text>`;
  }).join("");
  const labels = data.map((d, i) => `<text transform="translate(${L + step * i + step / 2},${T + ph + 14}) rotate(${data.length > 8 ? 35 : 0})" font-size="11.5" text-anchor="${data.length > 8 ? "start" : "middle"}" fill="#445" ${font}>${escapeXml(cut(d.label, 16))}</text>`).join("");
  let marks: string;
  if (kind === "column") {
    marks = data
      .map((d, i) => {
        const h = (Math.max(0, d.value) / max) * ph;
        const w = Math.min(56, step * 0.7);
        return `<rect x="${L + step * i + (step - w) / 2}" y="${T + ph - h}" width="${w}" height="${h}" rx="3" fill="${PALETTE[0]}"/>`;
      })
      .join("");
  } else {
    const pts = data.map((d, i) => `${L + step * i + step / 2},${T + ph - (Math.max(0, d.value) / max) * ph}`);
    marks = `<polyline points="${pts.join(" ")}" fill="none" stroke="${PALETTE[0]}" stroke-width="2.5" stroke-linejoin="round"/>${pts.map((p) => `<circle cx="${p.split(",")[0]}" cy="${p.split(",")[1]}" r="3.5" fill="${PALETTE[0]}"/>`).join("")}`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="100%" height="100%" fill="#fff"/><text x="20" y="26" font-size="15" font-weight="600" fill="#112" ${font}>${escapeXml(title)}</text>${grid}${marks}${labels}</svg>`;
}

function ChartView({ table, o }: { table: C.Table; o: C.ChartOptions & { kind: "bar" | "column" | "line" | "pie" } }) {
  const data = C.chartData(table, o);
  const what = o.agg === "count" ? "Rows" : `${{ sum: "Total", mean: "Average", min: "Smallest", max: "Largest" }[o.agg]} ${table.header[o.value]}`;
  const title = `${what} by ${table.header[o.label]}`;
  const svg = chartSvg(data, o.kind, title);
  if (o.agg !== "count" && data.every((d) => d.value === 0)) return <p className="text-[14px] text-fg-muted">{table.header[o.value]} has no numbers to add up. Pick a numeric column, or show the count of rows.</p>;
  return (
    <div className="space-y-3">
      {/* The chart is our own SVG string, drawn from escaped text. */}
      <div className="overflow-x-auto rounded-xl border border-line bg-white p-2" role="img" aria-label={title} dangerouslySetInnerHTML={{ __html: svg }} />
      <div className="flex flex-wrap gap-2">
        <DownloadButton data={svg} filename="chart.svg" type="image/svg+xml" label="Download SVG" />
        <button type="button" className="btn btn-secondary btn-sm" onClick={async () => downloadFile({ name: "chart.png", bytes: await svgToPng(svg, 2), type: "image/png" })}>
          <ImageDown className="h-3.5 w-3.5" aria-hidden="true" /> Download PNG
        </button>
        <CopyButton text={C.writeCsv([[table.header[o.label], what], ...data.map((d) => [d.label, String(Math.round(d.value * 100) / 100)])])} label="Copy data" />
      </div>
    </div>
  );
}

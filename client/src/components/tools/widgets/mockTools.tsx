"use client";

/** Synthetic test data from a field list (lib/tools/engines/mock.ts). Same seed, same rows. */
import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Dices, Plus, Trash2 } from "lucide-react";
import * as M from "@/lib/tools/engines/mock";
import { writeCsv } from "@/lib/tools/engines/csv";
import { insertSql, SQL_DIALECTS, type SqlDialect } from "@/lib/tools/engines/dataConvert";
import type { ToolDef } from "@/lib/tools/registry";
import { NumberField, Segmented, Select } from "../controls";
import { BuilderShell, type BuilderOutput } from "../shells/BuilderShell";
import { PresetChips } from "../shells/CalcShell";
import { Panel } from "../shells/parts";
import { plural } from "./kit";

type Format = "json" | "csv" | "sql" | "ndjson";

const ARG_HINT: Partial<Record<M.FieldKind, string>> = { integer: "1-1000", decimal: "0-100", price: "99-4999", age: "18-65", custom: "red, green, blue" };

const cellText = (v: unknown) => (v === null || v === undefined ? "" : String(v));

const inputCls = "h-9 min-w-0 rounded-lg bg-sunken px-2.5 text-[13px] text-fg ring-1 ring-line-strong outline-none placeholder:text-fg-subtle focus:ring-2 focus:ring-brand-500";

function Mock({ only }: { only?: Format }) {
  const [fields, setFields] = useState<M.FieldDef[]>(M.PRESETS[0].fields);
  const [count, setCount] = useState(25);
  const [locale, setLocale] = useState<M.Locale>("in");
  const [seed, setSeed] = useState(42);
  const [format, setFormat] = useState<Format>(only ?? "json");
  const [dialect, setDialect] = useState<SqlDialect>("postgres");
  const [table, setTable] = useState("users");

  const rows = useMemo(() => M.generateRows(fields.filter((f) => f.name.trim()), Math.min(count, 10000), { locale, seed }), [fields, count, locale, seed]);
  const header = fields.filter((f) => f.name.trim()).map((f) => f.name.trim());
  const outputs = useMemo((): BuilderOutput[] => {
    const grid = rows.map((r) => header.map((h) => cellText(r[h])));
    const make = (f: Format): BuilderOutput => {
      if (f === "csv") return { label: "CSV", code: writeCsv([header, ...grid]), filename: `${table || "data"}.csv`, type: "text/csv" };
      if (f === "ndjson") return { label: "NDJSON", code: rows.map((r) => JSON.stringify(r)).join("\n"), filename: `${table || "data"}.ndjson`, type: "application/x-ndjson" };
      if (f === "sql") return { label: "SQL", code: header.length ? insertSql(header, grid, { table: table || "data", dialect, batch: 100, emptyNull: true, types: true, createTable: true }) : "", filename: `${table || "data"}.sql`, type: "application/sql" };
      return { label: "JSON", code: JSON.stringify(rows, null, 2), filename: `${table || "data"}.json`, type: "application/json" };
    };
    const order: Format[] = only ? [only, ...(["json", "csv", "sql", "ndjson"] as Format[]).filter((x) => x !== only)] : [format, ...(["json", "csv", "sql", "ndjson"] as Format[]).filter((x) => x !== format)];
    return order.map(make);
  }, [rows, fields, format, only, dialect, table]); // header comes from fields

  const upd = (i: number, p: Partial<M.FieldDef>) => setFields(fields.map((f, j) => (j === i ? { ...f, ...p } : f)));
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= fields.length) return;
    const next = [...fields];
    [next[i], next[j]] = [next[j], next[i]];
    setFields(next);
  };
  const kinds = M.FIELD_KINDS.filter((k) => locale === "in" || !k.india);
  const dupes = header.filter((h, i) => header.indexOf(h) !== i);

  return (
    <BuilderShell
      wide
      title="Fields"
      controls={
        <>
          <PresetChips
            label="Start from"
            items={M.PRESETS.map((p) => ({ label: p.label, value: p }))}
            onPick={(p) => {
              setFields(p.fields);
              setTable(p.id.replace(/-in$/, ""));
            }}
          />
          <div className="space-y-2">
            {fields.map((f, i) => (
              <div key={i} className="flex flex-wrap items-center gap-1.5 rounded-lg border border-line px-2 py-2 sm:flex-nowrap">
                <input className={`${inputCls} w-full font-mono sm:w-36`} aria-label="Column name" value={f.name} onChange={(e) => upd(i, { name: e.target.value })} placeholder="column" />
                <select className={`${inputCls} min-w-0 flex-1 basis-full sm:basis-auto`} aria-label={`Type of ${f.name || "column"}`} value={f.kind} onChange={(e) => upd(i, { kind: e.target.value as M.FieldKind, arg: "" })}>
                  {[...new Set(kinds.map((k) => k.group))].map((g) => (
                    <optgroup key={g} label={g}>
                      {kinds
                        .filter((k) => k.group === g)
                        .map((k) => (
                          <option key={k.value} value={k.value}>
                            {k.label}
                          </option>
                        ))}
                    </optgroup>
                  ))}
                </select>
                {ARG_HINT[f.kind] !== undefined && <input className={`${inputCls} w-28`} aria-label={f.kind === "custom" ? "Values" : "Range"} value={f.arg} onChange={(e) => upd(i, { arg: e.target.value })} placeholder={ARG_HINT[f.kind]} />}
                <label className="flex items-center gap-1 text-[12px] text-fg-muted" title="Share of empty values">
                  <input className={`${inputCls} w-14 tabular-nums`} type="number" min={0} max={100} aria-label="Percent empty" value={f.blanks} onChange={(e) => upd(i, { blanks: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })} />% empty
                </label>
                <div className="flex">
                  <button type="button" className="btn btn-ghost btn-sm px-1.5" aria-label="Move up" onClick={() => move(i, -1)} disabled={i === 0}>
                    <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm px-1.5" aria-label="Move down" onClick={() => move(i, 1)} disabled={i === fields.length - 1}>
                    <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm px-1.5" aria-label={`Remove ${f.name || "field"}`} onClick={() => setFields(fields.filter((_, j) => j !== i))}>
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setFields([...fields, { name: `field_${fields.length + 1}`, kind: "word", arg: "", blanks: 0 }])}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add field
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <NumberField label="Rows" value={count} min={1} max={10000} onChange={(v) => setCount(Math.max(1, Math.min(10000, Math.round(v) || 1)))} />
            <Select<M.Locale>
              label="Data style"
              value={locale}
              onChange={setLocale}
              options={[
                { value: "in", label: "Indian names, PIN, GSTIN" },
                { value: "intl", label: "International" },
              ]}
            />
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <NumberField label="Seed" value={seed} min={0} max={999999} onChange={(v) => setSeed(Math.max(0, Math.round(v) || 0))} />
              </div>
              <button type="button" className="btn btn-secondary btn-sm mb-0.5" onClick={() => setSeed(Math.floor(Math.random() * 1_000_000))} aria-label="New random seed">
                <Dices className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
          {!only && (
            <Segmented<Format>
              label="First tab"
              value={format}
              onChange={setFormat}
              options={[
                { value: "json", label: "JSON" },
                { value: "csv", label: "CSV" },
                { value: "sql", label: "SQL" },
                { value: "ndjson", label: "NDJSON" },
              ]}
            />
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-[13px] font-medium text-fg">Table or file name</span>
              <input className={`${inputCls} h-10 w-full font-mono`} value={table} onChange={(e) => setTable(e.target.value.replace(/[^\w.-]/g, "_"))} />
            </label>
            <Select<SqlDialect> label="SQL dialect" value={dialect} onChange={setDialect} options={SQL_DIALECTS} />
          </div>
        </>
      }
      outputs={outputs}
      warnings={[...(header.length ? [] : ["Add at least one field with a name."]), ...(dupes.length ? [`Duplicate column names: ${[...new Set(dupes)].join(", ")}. Later ones overwrite earlier ones.`] : []), ...(count > 10000 ? ["Capped at 10,000 rows."] : [])]}
      ok={`${plural(rows.length, "row")} × ${plural(header.length, "column")}. Made-up data: PAN, GSTIN and card numbers pass format checks but belong to no one.`}
      below={
        rows.length > 0 && header.length > 0 ? (
          <Panel title="Preview">
            <div className="max-h-[360px] overflow-auto">
              <table className="w-full text-left text-[12.5px]">
                <thead className="sticky top-0 bg-surface text-fg-muted">
                  <tr>
                    {header.map((h, i) => (
                      <th key={`${h}-${i}`} scope="col" className="whitespace-nowrap px-2.5 py-1.5 font-medium">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line font-mono">
                  {rows.slice(0, 20).map((r, i) => (
                    <tr key={i}>
                      {header.map((h, j) => (
                        <td key={j} className="max-w-[220px] truncate whitespace-nowrap px-2.5 py-1.5 text-fg">
                          {cellText(r[h]) || <span className="text-fg-subtle">null</span>}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        ) : undefined
      }
    />
  );
}

export default function MockTools({ tool }: { tool: ToolDef }) {
  return <Mock only={tool.slug === "mock-csv" ? "csv" : tool.slug === "mock-json" ? "json" : undefined} />;
}

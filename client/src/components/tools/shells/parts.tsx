"use client";

/**
 * Small pieces shared by the tool layouts in this folder: panels, copy and
 * download buttons, result cards, tables and simple SVG charts. No chart or
 * table library, so a calculator page stays light.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Copy, Download } from "lucide-react";
import { downloadFile } from "@/lib/tools/files";
import { cn } from "@/lib/cn";

export function Panel({ title, actions, children, className, bodyClassName }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; bodyClassName?: string }) {
  return (
    <section className={cn("card min-w-0 overflow-hidden", className)}>
      {(title || actions) && (
        <header className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2">
          {title && <h2 className="text-[14px] font-semibold text-fg">{title}</h2>}
          {actions && <div className="flex flex-wrap items-center gap-1.5">{actions}</div>}
        </header>
      )}
      <div className={cn("p-4", bodyClassName)}>{children}</div>
    </section>
  );
}

/** Copies text and says so for a moment. */
export function CopyButton({ text, label = "Copy", className, disabled }: { text: string | (() => string); label?: string; className?: string; disabled?: boolean }) {
  const [done, setDone] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(typeof text === "function" ? text() : text);
          setDone(true);
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(() => setDone(false), 1600);
        } catch {
          /* clipboard blocked (insecure context or permission); the text is still selectable */
        }
      }}
      className={cn("btn btn-secondary btn-sm", className)}
    >
      {done ? <Check className="h-3.5 w-3.5 text-accent" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
      <span aria-live="polite">{done ? "Copied" : label}</span>
    </button>
  );
}

/** Saves text (or bytes) as a file on the device. */
export function DownloadButton({ data, filename, type = "text/plain", label = "Download", disabled }: { data: string | Uint8Array | (() => string | Uint8Array); filename: string; type?: string; label?: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => {
        const d = typeof data === "function" ? data() : data;
        downloadFile({ name: filename, bytes: typeof d === "string" ? new TextEncoder().encode(d) : d, type });
      }}
      className="btn btn-secondary btn-sm"
    >
      <Download className="h-3.5 w-3.5" aria-hidden="true" />
      {label}
    </button>
  );
}

/** One headline number. */
export function ResultCard({ label, value, hint, emphasis = false }: { label: string; value: ReactNode; hint?: ReactNode; emphasis?: boolean }) {
  return (
    <div className={cn("rounded-xl border px-4 py-3", emphasis ? "border-accent/30 bg-accent/[0.06]" : "border-line bg-sunken")}>
      <p className="text-[12.5px] font-medium text-fg-muted">{label}</p>
      <p className={cn("mt-0.5 font-display font-bold tabular-nums tracking-[-0.02em] text-fg", emphasis ? "text-[26px]" : "text-[20px]")}>{value}</p>
      {hint && <p className="mt-0.5 text-[12px] leading-snug text-fg-subtle">{hint}</p>}
    </div>
  );
}

/** Label / value rows (reports, stats). */
export function KeyValues({ rows, mono = false }: { rows: [ReactNode, ReactNode][]; mono?: boolean }) {
  return (
    <dl className="divide-y divide-line">
      {rows.map(([k, v], i) => (
        <div key={i} className="grid grid-cols-[minmax(0,11rem)_minmax(0,1fr)] gap-3 py-2 text-[13.5px]">
          <dt className="text-fg-muted">{k}</dt>
          <dd className={cn("min-w-0 break-words text-fg", mono && "font-mono text-[12.5px]")}>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export interface Column<R> {
  label: string;
  value: (row: R) => string | number;
  /** Shown in the table; defaults to value. */
  render?: (row: R) => ReactNode;
  align?: "left" | "right";
}

/** A table that shows the first rows, expands to all, and saves as CSV. */
export function DataTable<R>({ columns, rows, initialRows = 12, csvName, caption }: { columns: Column<R>[]; rows: R[]; initialRows?: number; csvName?: string; caption?: string }) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, initialRows);
  const csv = () => [columns.map((c) => csvCell(c.label)).join(","), ...rows.map((r) => columns.map((c) => csvCell(c.value(r))).join(","))].join("\n");
  return (
    <div>
      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="w-full min-w-max border-collapse text-[13px] tabular-nums">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead className="bg-sunken text-fg-muted">
            <tr>
              {columns.map((c) => (
                <th key={c.label} scope="col" className={cn("px-3 py-2 font-medium", c.align === "right" ? "text-right" : "text-left")}>
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {shown.map((r, i) => (
              <tr key={i} className="hover:bg-raised/60">
                {columns.map((c) => (
                  <td key={c.label} className={cn("px-3 py-1.5 text-fg", c.align === "right" ? "text-right" : "text-left")}>
                    {c.render ? c.render(r) : c.value(r)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {rows.length > initialRows && (
          <button type="button" onClick={() => setAll((a) => !a)} className="btn btn-ghost btn-sm">
            {all ? "Show fewer rows" : `Show all ${rows.length} rows`}
          </button>
        )}
        {csvName && <DownloadButton data={csv} filename={csvName} type="text/csv" label="Download CSV" />}
      </div>
    </div>
  );
}

const csvCell = (v: string | number) => {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export interface Slice {
  label: string;
  value: number;
  color: string;
}

/** A donut chart with a legend. Colours come from the caller so they match the result cards. */
export function Donut({ slices, format, label }: { slices: Slice[]; format: (n: number) => string; label: string }) {
  const total = slices.reduce((n, s) => n + Math.max(0, s.value), 0) || 1;
  const r = 42;
  const circ = 2 * Math.PI * r;
  let offset = 0;
  return (
    <figure className="flex items-center gap-5">
      <svg viewBox="0 0 100 100" className="h-28 w-28 shrink-0 -rotate-90" role="img" aria-label={label}>
        <circle cx="50" cy="50" r={r} fill="none" stroke="var(--color-line)" strokeWidth="14" />
        {slices.map((s) => {
          const len = (Math.max(0, s.value) / total) * circ;
          const el = <circle key={s.label} cx="50" cy="50" r={r} fill="none" stroke={s.color} strokeWidth="14" strokeDasharray={`${len} ${circ - len}`} strokeDashoffset={-offset} />;
          offset += len;
          return el;
        })}
      </svg>
      <figcaption className="space-y-1.5 text-[13px]">
        {slices.map((s) => (
          <p key={s.label} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.color }} aria-hidden="true" />
            <span className="text-fg-muted">{s.label}</span>
            <span className="font-medium tabular-nums text-fg">
              {format(s.value)} · {Math.round((Math.max(0, s.value) / total) * 100)}%
            </span>
          </p>
        ))}
      </figcaption>
    </figure>
  );
}

/** Stacked bars, one per period (e.g. principal and interest paid each year). */
export function StackedBars({ bars, series, format, label }: { bars: { label: string; values: number[] }[]; series: { label: string; color: string }[]; format: (n: number) => string; label: string }) {
  const max = Math.max(1, ...bars.map((b) => b.values.reduce((a, v) => a + v, 0)));
  return (
    <figure>
      <div className="flex h-40 items-end gap-[3px]" role="img" aria-label={label}>
        {bars.map((b) => {
          const sum = b.values.reduce((a, v) => a + v, 0);
          return (
            <div key={b.label} className="group relative flex h-full min-w-0 flex-1 flex-col justify-end" title={`${b.label}: ${series.map((s, i) => `${s.label} ${format(b.values[i])}`).join(", ")}`}>
              <div className="flex w-full flex-col-reverse overflow-hidden rounded-t-[3px]" style={{ height: `${(sum / max) * 100}%` }}>
                {b.values.map((v, i) => (
                  <div key={i} style={{ height: `${sum ? (v / sum) * 100 : 0}%`, background: series[i].color }} />
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-1.5 flex justify-between text-[11px] text-fg-subtle tabular-nums">
        <span>{bars[0]?.label}</span>
        <span>{bars[bars.length - 1]?.label}</span>
      </div>
      <figcaption className="mt-2 flex flex-wrap gap-4 text-[12.5px] text-fg-muted">
        {series.map((s) => (
          <span key={s.label} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} aria-hidden="true" />
            {s.label}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}

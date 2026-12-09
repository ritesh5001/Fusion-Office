"use client";

/**
 * Layout for inspectors (photo metadata, PDF structure, HAR files): drop a
 * file, get a report of alerts and labelled sections. Read on the device.
 */
import { useState, type ReactNode } from "react";
import { CircleAlert, CircleCheck, Info, RotateCcw } from "lucide-react";
import { formatBytes } from "@/lib/tools/files";
import { Dropzone } from "../Dropzone";
import { KeyValues, Panel } from "./parts";
import { cn } from "@/lib/cn";

export interface ReportSection {
  title: string;
  rows: [string, ReactNode][];
  mono?: boolean;
  /** Starts collapsed (long raw listings). */
  collapsed?: boolean;
}

export interface Report {
  alerts?: { tone: "warn" | "ok" | "info"; text: ReactNode }[];
  sections: ReportSection[];
  /** Next steps, such as a link to the tool that fixes what was found. */
  actions?: ReactNode;
  previewUrl?: string;
}

const TONE = {
  warn: { icon: CircleAlert, cls: "border-amber-400/30 bg-amber-400/[0.07]", iconCls: "text-amber-300" },
  ok: { icon: CircleCheck, cls: "border-emerald-400/30 bg-emerald-400/[0.07]", iconCls: "text-emerald-300" },
  info: { icon: Info, cls: "border-line bg-sunken", iconCls: "text-fg-muted" },
} as const;

export function InspectorShell({ accept, label, inspect }: { accept: string; label: string; inspect: (file: File) => Promise<Report> }) {
  const [state, setState] = useState<{ file: File; report?: Report; error?: string } | null>(null);

  const open = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setState({ file });
    try {
      setState({ file, report: await inspect(file) });
    } catch (e) {
      setState({ file, error: e instanceof Error ? e.message : "Couldn't read this file." });
    }
  };

  if (!state) return <Dropzone accept={accept} multiple={false} onFiles={open} label={label} />;
  const { file, report, error } = state;

  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap items-center gap-4 px-4 py-3">
        {report?.previewUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- a local object URL
          <img src={report.previewUrl} alt="" className="h-14 w-14 rounded-lg object-cover ring-1 ring-line" />
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14px] font-semibold text-fg">{file.name}</p>
          <p className="text-[12.5px] text-fg-muted">
            {formatBytes(file.size)}
            {file.type ? ` · ${file.type}` : ""}
          </p>
        </div>
        <button type="button" onClick={() => setState(null)} className="btn btn-secondary btn-sm">
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Check another file
        </button>
      </div>

      {error ? (
        <p role="alert" className="card px-4 py-4 text-[14px] text-fg">
          {error}
        </p>
      ) : !report ? (
        <div className="card flex min-h-[200px] items-center justify-center" aria-busy="true">
          <span className="h-6 w-6 animate-spin rounded-full border-2 border-line-strong border-t-accent motion-reduce:animate-none" aria-hidden="true" />
          <span className="sr-only">Reading the file…</span>
        </div>
      ) : (
        <>
          {report.alerts?.map((a, i) => {
            const t = TONE[a.tone];
            return (
              <div key={i} role={a.tone === "warn" ? "alert" : undefined} className={cn("flex gap-3 rounded-xl border px-4 py-3 text-[14px] leading-relaxed text-fg", t.cls)}>
                <t.icon className={cn("mt-0.5 h-4 w-4 shrink-0", t.iconCls)} aria-hidden="true" />
                <div className="min-w-0">{a.text}</div>
              </div>
            );
          })}
          {report.actions && <div className="flex flex-wrap gap-2">{report.actions}</div>}
          <div className="grid gap-4 lg:grid-cols-2">
            {report.sections
              .filter((s) => s.rows.length)
              .map((s) =>
                s.collapsed ? (
                  <details key={s.title} className="card group lg:col-span-2">
                    <summary className="cursor-pointer list-none px-4 py-3 text-[14px] font-semibold text-fg marker:hidden">
                      {s.title} <span className="font-normal text-fg-subtle">({s.rows.length})</span>
                    </summary>
                    <div className="border-t border-line px-4 py-2">
                      <KeyValues rows={s.rows} mono={s.mono} />
                    </div>
                  </details>
                ) : (
                  <Panel key={s.title} title={s.title} bodyClassName="py-1">
                    <KeyValues rows={s.rows} mono={s.mono} />
                  </Panel>
                ),
              )}
          </div>
        </>
      )}
    </div>
  );
}

"use client";

/**
 * Layout for generators (passwords, IDs, sample data): options on the left,
 * results on the right with copy, copy-all and download. Values are made in
 * the browser after the page loads, never on the server, so they're never
 * part of the page's HTML.
 */
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { RefreshCw } from "lucide-react";
import { CopyButton, DownloadButton, Panel } from "./parts";
import { cn } from "@/lib/cn";

export interface GeneratorSpec<O> {
  defaults: O;
  Options: (p: { options: O; set: (patch: Partial<O>) => void }) => ReactNode;
  generate: (options: O) => string[];
  /** Shown under each result, e.g. a strength meter. */
  Detail?: (p: { value: string; options: O }) => ReactNode;
  /** Shown once above the results (e.g. why something can't be generated). */
  problem?: (options: O) => string | null;
  action?: string;
  filename: string;
  /** Large monospaced text for each result. */
  mono?: boolean;
  /** Results are paragraphs of text (normal size, wrapped at words). */
  prose?: boolean;
  /** Joins results for "Copy all" and Download. Default: one per line. */
  separator?: string;
}

export function GeneratorShell<O>({ spec }: { spec: GeneratorSpec<O> }) {
  const [options, setOptions] = useState<O>(spec.defaults);
  const [items, setItems] = useState<string[] | null>(null);
  const problem = spec.problem?.(options) ?? null;

  const run = useCallback((o: O) => setItems(spec.generate(o)), [spec]);
  // Make a fresh set whenever the options change (and on first load, in the browser).
  useEffect(() => run(options), [options, run]);

  const set = (patch: Partial<O>) => setOptions((o) => ({ ...o, ...patch }));
  const all = (items ?? []).join(spec.separator ?? "\n");

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <Panel title="Options" bodyClassName="space-y-5">
        <spec.Options options={options} set={set} />
      </Panel>
      <Panel
        title={items && items.length > 1 ? `${items.length} results` : "Result"}
        actions={
          <>
            <button type="button" onClick={() => run(options)} disabled={!!problem} className="btn btn-primary btn-sm">
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> {spec.action ?? "Generate new"}
            </button>
            {items && items.length > 1 && <CopyButton text={all} label="Copy all" />}
            <DownloadButton data={all} filename={spec.filename} disabled={!items?.length} />
          </>
        }
      >
        {problem ? (
          <p role="alert" className="text-[14px] text-fg-muted">
            {problem}
          </p>
        ) : !items ? (
          <div className="h-14 animate-pulse rounded-lg bg-sunken motion-reduce:animate-none" aria-busy="true" />
        ) : (
          <ul className="space-y-2.5" aria-live="polite">
            {items.map((v, i) => (
              <li key={`${i}-${v}`} className="rounded-xl border border-line bg-sunken px-3.5 py-3">
                <div className={cn("flex gap-3", spec.prose ? "items-start" : "items-center")}>
                  <output className={cn("min-w-0 flex-1 text-fg", spec.prose ? "whitespace-pre-wrap break-words text-[15px] leading-relaxed" : cn("select-all break-all", spec.mono !== false && "font-mono", items.length === 1 ? "text-[20px] leading-snug" : "text-[15px]"))}>{v}</output>
                  <CopyButton text={v} />
                </div>
                {spec.Detail && <spec.Detail value={v} options={options} />}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

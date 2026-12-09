"use client";

/**
 * Layout for form-to-code builders (.gitignore, robots.txt, commit messages,
 * cURL from a form): fields on the left, the generated file on the right,
 * with tabs when there's more than one output.
 */
import { useState, type ReactNode } from "react";
import { CircleAlert, CircleCheck } from "lucide-react";
import { CopyButton, DownloadButton, Panel } from "./parts";
import { cn } from "@/lib/cn";

export interface BuilderOutput {
  label: string;
  code: string;
  filename: string;
  type?: string;
}

export function BuilderShell({
  controls,
  outputs,
  warnings,
  ok,
  below,
  title = "Options",
  wide,
}: {
  controls: ReactNode;
  outputs: BuilderOutput[];
  warnings?: string[];
  /** Shown when there are no warnings ("Looks good"). */
  ok?: string;
  below?: ReactNode;
  title?: string;
  /** Give the form more room (forms with many fields). */
  wide?: boolean;
}) {
  const [tab, setTab] = useState(0);
  const current = outputs[Math.min(tab, outputs.length - 1)];
  return (
    <div className="space-y-4">
      <div className={cn("grid gap-4", wide ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]" : "lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)]")}>
        <Panel title={title} bodyClassName="space-y-4">
          {controls}
        </Panel>
        <div className="min-w-0 space-y-3">
          <Panel
            title={
              outputs.length > 1 ? (
                <span role="tablist" aria-label="Output" className="flex flex-wrap gap-1">
                  {outputs.map((o, i) => (
                    <button
                      key={o.label}
                      type="button"
                      role="tab"
                      aria-selected={i === tab}
                      onClick={() => setTab(i)}
                      className={cn("rounded-md px-2.5 py-1 text-[13px] font-medium", i === tab ? "bg-raised text-fg ring-1 ring-inset ring-line-strong" : "text-fg-muted hover:text-fg")}
                    >
                      {o.label}
                    </button>
                  ))}
                </span>
              ) : (
                current?.label
              )
            }
            actions={
              current && (
                <>
                  <CopyButton text={current.code} disabled={!current.code} />
                  <DownloadButton data={current.code} filename={current.filename} type={current.type} disabled={!current.code} />
                </>
              )
            }
          >
            <pre role={outputs.length > 1 ? "tabpanel" : undefined} className="thin-scroll max-h-[clamp(320px,62vh,720px)] overflow-auto whitespace-pre-wrap break-words rounded-lg bg-sunken px-4 py-3 font-mono text-[13px] leading-relaxed text-fg">
              {current?.code || " "}
            </pre>
          </Panel>
          {warnings && warnings.length > 0 ? (
            <ul className="space-y-1.5 rounded-xl border border-amber-400/30 bg-amber-400/[0.07] px-4 py-3 text-[13.5px] leading-relaxed text-fg" aria-live="polite">
              {warnings.map((w) => (
                <li key={w} className="flex gap-2">
                  <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                  <span>{w}</span>
                </li>
              ))}
            </ul>
          ) : (
            ok && (
              <p className="flex items-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-400/[0.07] px-4 py-2.5 text-[13.5px] text-fg" aria-live="polite">
                <CircleCheck className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" /> {ok}
              </p>
            )
          )}
        </div>
      </div>
      {below}
    </div>
  );
}

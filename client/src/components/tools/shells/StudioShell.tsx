"use client";

/**
 * Layout for visual designers (CSS generators, social images, mock-ups):
 * controls on the left, a live preview, and the code or file to take away.
 */
import { useState, type ReactNode } from "react";
import { CopyButton, Panel } from "./parts";
import { cn } from "@/lib/cn";

export interface CodeTab {
  label: string;
  code: string;
}

export function StudioShell({ controls, preview, tabs, exports }: { controls: ReactNode; preview: ReactNode; tabs: CodeTab[]; exports?: ReactNode }) {
  const [tab, setTab] = useState(0);
  const current = tabs[Math.min(tab, tabs.length - 1)];
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <Panel title="Design" bodyClassName="space-y-5">
        {controls}
      </Panel>
      <div className="min-w-0 space-y-4">
        <Panel title="Preview" actions={exports}>
          {preview}
        </Panel>
        <Panel
          title={
            <span role="tablist" aria-label="Code" className="flex gap-1">
              {tabs.map((t, i) => (
                <button
                  key={t.label}
                  type="button"
                  role="tab"
                  aria-selected={i === tab}
                  onClick={() => setTab(i)}
                  className={cn("rounded-md px-2.5 py-1 text-[13px] font-medium", i === tab ? "bg-raised text-fg ring-1 ring-inset ring-line-strong" : "text-fg-muted hover:text-fg")}
                >
                  {t.label}
                </button>
              ))}
            </span>
          }
          actions={<CopyButton text={current.code} />}
        >
          <pre role="tabpanel" className="overflow-x-auto whitespace-pre-wrap break-all rounded-lg bg-sunken px-4 py-3 font-mono text-[13px] leading-relaxed text-fg">
            {current.code}
          </pre>
        </Panel>
      </div>
    </div>
  );
}

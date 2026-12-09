"use client";

/** Searchable references. HTTP status codes first; MIME types, headers and the rest reuse this module. */
import { HTTP_STATUS, STATUS_CLASSES, classOf, type HttpStatus } from "@/lib/tools/data/httpStatus";
import type { ToolDef } from "@/lib/tools/registry";
import { ReferenceShell, type ReferenceSpec } from "../shells/ReferenceShell";
import { CopyButton } from "../shells/parts";
import { cn } from "@/lib/cn";

const TINT: Record<string, string> = {
  "1xx": "bg-sky-500/10 text-sky-300",
  "2xx": "bg-emerald-500/10 text-emerald-300",
  "3xx": "bg-violet-500/10 text-violet-300",
  "4xx": "bg-amber-500/10 text-amber-300",
  "5xx": "bg-rose-500/10 text-rose-300",
};

const httpStatus: ReferenceSpec<HttpStatus> = {
  rows: HTTP_STATUS,
  id: (s) => String(s.code),
  group: (s) => classOf(s.code),
  groups: STATUS_CLASSES,
  placeholder: "Search a code or word, like 404, redirect or timeout",
  haystack: (s) => `${s.code} ${s.name} ${s.meaning} ${s.tip ?? ""}`,
  Row: ({ row: s }) => (
    <div className="flex gap-4">
      <a href={`#${s.code}`} className={cn("flex h-9 w-14 shrink-0 items-center justify-center rounded-lg font-mono text-[15px] font-semibold", TINT[classOf(s.code)])} aria-label={`Link to ${s.code}`}>
        {s.code}
      </a>
      <div className="min-w-0 flex-1">
        <h3 className="text-[15px] font-semibold text-fg">
          {s.code} {s.name}
        </h3>
        <p className="mt-0.5 text-[14px] leading-relaxed text-fg-muted">{s.meaning}</p>
        {s.tip && <p className="mt-1 text-[13.5px] leading-relaxed text-fg">{s.tip}</p>}
        {s.spec && <p className="mt-1 text-[12px] text-fg-subtle">Defined in {s.spec}</p>}
      </div>
      <CopyButton text={`${s.code} ${s.name}`} label="Copy" className="hidden self-start sm:inline-flex" />
    </div>
  ),
};

const REFERENCES: Record<string, ReferenceSpec<never>> = {
  "http-status": httpStatus as unknown as ReferenceSpec<never>,
};

export default function ReferenceTools({ tool }: { tool: ToolDef }) {
  const spec = REFERENCES[tool.slug];
  return spec ? <ReferenceShell spec={spec} /> : null;
}

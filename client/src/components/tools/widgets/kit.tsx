"use client";

/** Small pieces shared by the text and developer widget modules. */
import type { ReactNode } from "react";
import type { ToolDef } from "@/lib/tools/registry";
import { Toggle } from "../controls";
import { TextShell, type TextToolSpec } from "../shells/TextShell";
import { cn } from "@/lib/cn";

/** A module's default export: shows the preset for the tool page it's on. */
export function textWidget(presets: Record<string, TextToolSpec<never>>) {
  return function TextWidget({ tool }: { tool: ToolDef }) {
    const spec = presets[tool.slug];
    return spec ? <TextShell spec={spec} /> : null;
  };
}

/** Narrows a typed spec into the preset map (each tool page has its own options type). */
export const preset = <O,>(spec: TextToolSpec<O>) => spec as unknown as TextToolSpec<never>;

/** A checkbox that lines up with the labelled controls next to it. */
export function Check(p: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <div className="self-center pt-5">
      <Toggle {...p} />
    </div>
  );
}

export const n = (v: number) => v.toLocaleString("en-IN");
export const plural = (count: number, one: string, many = `${one}s`) => `${n(count)} ${count === 1 ? one : many}`;

/** Big numbers in a grid, for counters and reports. */
export function StatGrid({ items, className }: { items: { label: string; value: ReactNode; hint?: ReactNode; strong?: boolean }[]; className?: string }) {
  return (
    <dl className={cn("grid grid-cols-2 gap-2.5 sm:grid-cols-3", className)}>
      {items.map((s) => (
        <div key={s.label} className={cn("rounded-xl border border-line bg-surface px-3.5 py-3", s.strong && "border-accent/30 bg-accent/[0.06]")}>
          <dt className="text-[12px] text-fg-muted">{s.label}</dt>
          <dd className={cn("mt-0.5 font-display font-bold tabular-nums tracking-[-0.02em] text-fg", s.strong ? "text-[26px]" : "text-[20px]")}>{s.value}</dd>
          {s.hint && <dd className="mt-0.5 text-[11.5px] text-fg-subtle">{s.hint}</dd>}
        </div>
      ))}
    </dl>
  );
}

/** A heading inside a report view. */
export const ReportHeading = ({ children }: { children: ReactNode }) => <h3 className="mb-2 mt-5 text-[13px] font-semibold uppercase tracking-[0.08em] text-fg-subtle first:mt-0">{children}</h3>;

/** Rows of label → value, with optional counts, for found items and frequencies. */
export function ItemTable({ rows, empty, mono = true }: { rows: { key: string; cells: ReactNode[] }[]; empty: string; mono?: boolean }) {
  if (!rows.length) return <p className="text-[14px] text-fg-muted">{empty}</p>;
  return (
    <table className={cn("w-full text-left text-[13px]", mono && "font-mono")}>
      <tbody className="divide-y divide-line">
        {rows.map((r) => (
          <tr key={r.key} className="align-top">
            {r.cells.map((c, i) => (
              <td key={i} className={cn("py-1.5 pr-3 text-fg", i > 0 && "text-fg-muted", i === r.cells.length - 1 && "pr-0 text-right tabular-nums")}>
                {c}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Shows a found item list as text (for Copy and Download) with a count. */
export function listOutput(items: string[], noun: [string, string], total = items.length) {
  return {
    output: items.join("\n"),
    stats: [total === items.length ? plural(items.length, noun[0], noun[1]) : `${n(items.length)} unique of ${plural(total, noun[0], noun[1])}`],
  };
}

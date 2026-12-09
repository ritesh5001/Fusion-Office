"use client";

/**
 * Layout for calculators: inputs on the left, headline results on the right,
 * then the breakdown (charts, schedule, formula) across the full width. Values
 * live in the page link (useHashState), so a result can be shared.
 */
import { useId, useState, type ReactNode } from "react";
import { RotateCcw } from "lucide-react";
import { Label } from "../controls";
import { CopyButton, Panel } from "./parts";
import { cn } from "@/lib/cn";

export function CalcShell({ inputs, results, children, onReset }: { inputs: ReactNode; results: ReactNode; children?: ReactNode; onReset: () => void }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)]">
        <Panel
          title="Your numbers"
          actions={
            <button type="button" onClick={onReset} className="btn btn-ghost btn-sm">
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Reset
            </button>
          }
          bodyClassName="space-y-5"
        >
          {inputs}
        </Panel>
        <Panel
          title="Result"
          // The link is read when copying: it changes as the inputs do.
          actions={<CopyButton text={() => window.location.href} label="Copy link" />}
          bodyClassName="space-y-5"
        >
          <div aria-live="polite">{results}</div>
        </Panel>
      </div>
      {children}
    </div>
  );
}

/**
 * A number with a slider underneath. While typing it shows the raw number;
 * otherwise it's grouped the Indian way (12,34,567). Out-of-range values are
 * allowed in the box (the slider just pins at its end).
 */
export function NumberInput({
  label,
  hint,
  value,
  onChange,
  min,
  max,
  step = 1,
  prefix,
  suffix,
  slider,
  decimals = 2,
}: {
  label: string;
  hint?: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  prefix?: string;
  suffix?: ReactNode;
  /** Slider range when it differs from min/max (e.g. typing allows more). */
  slider?: { min: number; max: number; step?: number } | false;
  decimals?: number;
}) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? (Number.isFinite(value) ? value.toLocaleString("en-IN", { maximumFractionDigits: decimals }) : "");
  const range = slider === false ? null : (slider ?? (min != null && max != null ? { min, max, step } : null));
  const commit = (raw: string) => {
    const n = Number(raw.replace(/[,\s₹%]/g, ""));
    if (raw.trim() && Number.isFinite(n)) onChange(min != null && n < min ? min : n);
  };
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block">
        <Label hint={hint}>{label}</Label>
      </label>
      <div className="relative flex h-11 items-center rounded-lg bg-sunken ring-1 ring-line-strong focus-within:ring-2 focus-within:ring-brand-500">
        {prefix && <span className="pl-3 text-[15px] text-fg-muted">{prefix}</span>}
        <input
          id={id}
          type="text"
          inputMode="decimal"
          value={shown}
          onFocus={() => setDraft(Number.isFinite(value) ? String(value) : "")}
          onChange={(e) => {
            setDraft(e.target.value);
            commit(e.target.value);
          }}
          onBlur={() => setDraft(null)}
          className={cn("h-full min-w-0 flex-1 bg-transparent px-3 text-[16px] font-semibold tabular-nums text-fg outline-none", prefix && "pl-1.5")}
        />
        {suffix && <span className="pr-3 text-[13px] text-fg-muted">{suffix}</span>}
      </div>
      {range && (
        <input
          type="range"
          aria-label={`${label} slider`}
          min={range.min}
          max={range.max}
          step={range.step ?? step}
          value={Math.min(range.max, Math.max(range.min, value))}
          onChange={(e) => onChange(Number(e.target.value))}
          className="w-full accent-brand-500"
        />
      )}
    </div>
  );
}

/** Quick-fill buttons ("Home loan", "Car loan"). */
export function PresetChips<T>({ label, items, onPick }: { label: string; items: { label: string; value: T }[]; onPick: (v: T) => void }) {
  return (
    <div>
      <p className="mb-1.5 text-[12.5px] font-medium text-fg-muted">{label}</p>
      <div className="flex flex-wrap gap-1.5">
        {items.map((i) => (
          <button key={i.label} type="button" onClick={() => onPick(i.value)} className="rounded-full px-3 py-1 text-[12.5px] text-fg-muted ring-1 ring-inset ring-line-strong hover:bg-raised hover:text-fg">
            {i.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** The formula with the user's numbers in it. */
export function Formula({ children, note }: { children: ReactNode; note?: ReactNode }) {
  return (
    <Panel title="How it's calculated">
      <div className="overflow-x-auto rounded-lg bg-sunken px-4 py-3 font-mono text-[13px] leading-relaxed text-fg">{children}</div>
      {note && <div className="mt-3 space-y-1.5 text-[13px] leading-relaxed text-fg-muted">{note}</div>}
    </Panel>
  );
}

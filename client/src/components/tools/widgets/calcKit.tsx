"use client";

/**
 * Declarative calculators. A spec lists its fields and a pure `compute`; the
 * kit draws the inputs, keeps them in the page link (shareable), and shows
 * the headline result, the breakdown and the formula. Most of the
 * calculator pages are one spec each.
 */
import { useEffect, useId, useState, type ReactNode } from "react";
import type { ToolDef } from "@/lib/tools/registry";
import { CURRENCIES, currencySymbol } from "@/lib/tools/engines/finance";
import { Label, Segmented, Select, Toggle } from "../controls";
import { CalcShell, Formula, NumberInput, PresetChips } from "../shells/CalcShell";
import { useHashState } from "../shells/hashState";
import { CopyButton, KeyValues, Panel, ResultCard } from "../shells/parts";
import { cn } from "@/lib/cn";

export type V = string | number | boolean;
export type State = Record<string, V>;
type Fn<S, T> = T | ((s: S) => T);
const val = <S, T>(x: Fn<S, T> | undefined, s: S): T | undefined => (typeof x === "function" ? (x as (s: S) => T)(s) : x);

interface Base<S> {
  /** Hide the field unless this returns true. */
  show?: (s: S) => boolean;
}

export type Field<S extends State> = Base<S> &
  (
    | { type?: "number"; k: keyof S & string; label: Fn<S, string>; prefix?: Fn<S, string | undefined>; suffix?: Fn<S, ReactNode>; min?: number; slider?: Fn<S, { min: number; max: number; step?: number } | false>; decimals?: number; hint?: (s: S) => string | undefined }
    | { type: "choice"; k: keyof S & string; label: string; options: Fn<S, { value: string | number; label: string; group?: string }[]>; select?: boolean }
    | { type: "toggle"; k: keyof S & string; label: string; hint?: string }
    | { type: "text"; k: keyof S & string; label: string; placeholder?: string; rows?: number; mono?: boolean; hint?: Fn<S, string | undefined> }
    | { type: "date"; k: keyof S & string; label: string; time?: boolean; hint?: string }
    | { type: "currency"; k: keyof S & string }
    | { type: "row"; fields: Field<S>[] }
    | { type: "custom"; render: (s: S, set: (p: Partial<S>) => void) => ReactNode }
  );

export interface Out {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  /** Text for a copy button next to the value. */
  copy?: string;
}

export interface Computed {
  /** Shown instead of results (e.g. "Enter a price"). */
  error?: string | null;
  main?: Out;
  cards?: Out[];
  rows?: [ReactNode, ReactNode][];
  /** More content in the result panel, under the cards. */
  extra?: ReactNode;
  /** Full-width panels under the calculator (tables, charts). */
  below?: ReactNode;
  formula?: ReactNode;
  note?: ReactNode;
}

/** `now` is null on the server and the first render, so static HTML never holds the build date. */
export interface Ctx {
  now: number | null;
}

export interface CalcSpec<S extends State> {
  defaults: S;
  fields: Field<S>[];
  presets?: { label: string; value: Partial<S> }[];
  presetLabel?: string;
  compute: (s: S, ctx: Ctx) => Computed;
}

/** The current time, after the page has loaded. Ticks every `every` ms if given. */
export function useNow(every?: number): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    if (!every) return;
    const id = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(id);
  }, [every]);
  return now;
}

export function DateField({ label, value, onChange, time, hint }: { label: string; value: string; onChange: (v: string) => void; time?: boolean; hint?: string }) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block">
        <Label hint={hint}>{label}</Label>
      </label>
      <input
        id={id}
        type={time ? "datetime-local" : "date"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-11 w-full rounded-lg bg-sunken px-3 text-[15px] tabular-nums text-fg ring-1 ring-line-strong outline-none [color-scheme:dark] focus:ring-2 focus:ring-brand-500"
      />
    </div>
  );
}

export function TextBox({ label, value, onChange, placeholder, rows, mono, hint }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; rows?: number; mono?: boolean; hint?: string }) {
  const id = useId();
  const cls = cn("w-full rounded-lg bg-sunken px-3 text-[15px] text-fg ring-1 ring-line-strong outline-none placeholder:text-fg-subtle focus:ring-2 focus:ring-brand-500", mono && "font-mono text-[14px]");
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block">
        <Label hint={hint}>{label}</Label>
      </label>
      {rows ? (
        <textarea id={id} value={value} rows={rows} placeholder={placeholder} spellCheck={false} onChange={(e) => onChange(e.target.value)} className={cn(cls, "py-2.5 leading-relaxed")} />
      ) : (
        <input id={id} type="text" value={value} placeholder={placeholder} spellCheck={false} autoComplete="off" onChange={(e) => onChange(e.target.value)} className={cn(cls, "h-11")} />
      )}
    </div>
  );
}

function FieldView<S extends State>({ f, s, set }: { f: Field<S>; s: S; set: (p: Partial<S>) => void }) {
  if (f.show && !f.show(s)) return null;
  const patch = (k: string, v: V) => set({ [k]: v } as Partial<S>);
  switch (f.type) {
    case "row":
      return (
        <div className="grid gap-4 sm:grid-cols-2">
          {f.fields.map((x, i) => (
            <FieldView key={i} f={x} s={s} set={set} />
          ))}
        </div>
      );
    case "custom":
      return <>{f.render(s, set)}</>;
    case "toggle":
      return <Toggle label={f.label} hint={f.hint} checked={!!s[f.k]} onChange={(v) => patch(f.k, v)} />;
    case "text":
      return <TextBox label={f.label} value={String(s[f.k])} onChange={(v) => patch(f.k, v)} placeholder={f.placeholder} rows={f.rows} mono={f.mono} hint={val(f.hint, s)} />;
    case "date":
      return <DateField label={f.label} value={String(s[f.k])} onChange={(v) => patch(f.k, v)} time={f.time} hint={f.hint} />;
    case "currency":
      return <Select label="Currency" value={String(s[f.k])} onChange={(v) => patch(f.k, v)} options={CURRENCIES.map((c) => ({ value: c.code, label: c.label }))} />;
    case "choice": {
      const options = val(f.options, s)!;
      const typed = typeof s[f.k] === "number";
      if (f.select || options.length > 4)
        return <Select label={f.label} value={String(s[f.k])} onChange={(v) => patch(f.k, typed ? Number(v) : v)} options={options.map((o) => ({ value: String(o.value), label: o.label, group: o.group }))} />;
      return <Segmented label={f.label} value={s[f.k] as string | number} onChange={(v) => patch(f.k, v)} options={options.map((o) => ({ value: o.value, label: o.label }))} />;
    }
    default:
      return (
        <NumberInput
          label={val(f.label, s)!}
          value={Number(s[f.k])}
          onChange={(v) => patch(f.k, v)}
          min={f.min}
          prefix={val(f.prefix, s)}
          suffix={val(f.suffix, s)}
          slider={val(f.slider, s) ?? false}
          decimals={f.decimals}
          hint={f.hint?.(s)}
        />
      );
  }
}

function Card({ o, emphasis }: { o: Out; emphasis?: boolean }) {
  return (
    <div className="relative">
      <ResultCard emphasis={emphasis} label={o.label} value={o.value} hint={o.hint} />
      {o.copy && (
        <div className="absolute right-2 top-2">
          <CopyButton text={o.copy} />
        </div>
      )}
    </div>
  );
}

/** Renders a computed result: headline, cards, rows and extra content. */
export function ResultView({ r }: { r: Computed }) {
  if (r.error) return <p className="text-[14px] leading-relaxed text-fg-muted">{r.error}</p>;
  return (
    <div className="space-y-4">
      {r.main && <Card o={r.main} emphasis />}
      {r.cards && r.cards.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          {r.cards.map((c) => (
            <Card key={c.label} o={c} />
          ))}
        </div>
      )}
      {r.rows && r.rows.length > 0 && <KeyValues rows={r.rows} />}
      {r.extra}
    </div>
  );
}

export function SimpleCalc<S extends State>({ spec }: { spec: CalcSpec<S> }) {
  const [s, set, reset] = useHashState(spec.defaults);
  const now = useNow();
  let r: Computed;
  try {
    r = spec.compute(s, { now });
  } catch (e) {
    r = { error: e instanceof Error ? e.message : "Those values can't be worked out." };
  }
  return (
    <CalcShell
      onReset={reset}
      inputs={
        <>
          {spec.fields.map((f, i) => (
            <FieldView key={i} f={f} s={s} set={set} />
          ))}
          {spec.presets && <PresetChips label={spec.presetLabel ?? "Try an example"} items={spec.presets} onPick={(v) => set(v)} />}
        </>
      }
      results={<ResultView r={r} />}
    >
      {!r.error && r.below}
      {!r.error && r.formula && <Formula note={r.note}>{r.formula}</Formula>}
      {!r.error && !r.formula && r.note && (
        <Panel title="Good to know">
          <div className="space-y-1.5 text-[13px] leading-relaxed text-fg-muted">{r.note}</div>
        </Panel>
      )}
    </CalcShell>
  );
}

/** Narrows a typed spec into a module's map. */
export const calc = <S extends State>(spec: CalcSpec<S>) => spec as unknown as CalcSpec<State>;

/** A module's default export: a spec or a custom component per slug. */
export function calcWidget(map: Record<string, CalcSpec<State> | (() => React.JSX.Element)>) {
  return function CalcWidget({ tool }: { tool: ToolDef }) {
    const entry = map[tool.slug];
    if (!entry) return null;
    if (typeof entry === "function") {
      const C = entry;
      return <C />;
    }
    return <SimpleCalc spec={entry} />;
  };
}

/** Input prefix for a currency field. */
export const curPrefix = (s: { cur?: V }) => currencySymbol(String(s.cur ?? "INR"));

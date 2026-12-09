"use client";

/** Unit converters (lib/tools/engines/units.ts) and the CSS px ⇄ rem tools. */
import { ArrowLeftRight } from "lucide-react";
import { conversionRule, convert, QUANTITIES, quantity } from "@/lib/tools/engines/units";
import type { ToolDef } from "@/lib/tools/registry";
import { Select } from "../controls";
import { CalcShell, NumberInput } from "../shells/CalcShell";
import { useHashState } from "../shells/hashState";
import { CopyButton, DataTable, Panel } from "../shells/parts";
import { calc, SimpleCalc, type Computed } from "./calcKit";

/** Up to 10 significant digits, grouped; scientific for extremes. */
function show(x: number): string {
  if (!Number.isFinite(x)) return "—";
  const a = Math.abs(x);
  if (a !== 0 && (a >= 1e15 || a < 1e-6)) return x.toExponential(6).replace(/\.?0+e/, "e");
  return Number.parseFloat(x.toPrecision(10)).toLocaleString("en-IN", { maximumFractionDigits: 10 });
}

const START: Record<string, [string, string, number]> = {
  length: ["cm", "in", 100],
  weight: ["kg", "lb", 70],
  temperature: ["c", "f", 37],
  speed: ["kmh", "mph", 100],
  area: ["sqft", "sqm", 1000],
  volume: ["l", "gal", 10],
  data: ["gb", "gib", 500],
  time: ["h", "min", 2.5],
  pressure: ["psi", "bar", 32],
  energy: ["kcal", "kj", 500],
};

function UnitConverter({ fixed }: { fixed?: string }) {
  const q0 = fixed ?? "length";
  const [s, set, reset] = useHashState({ q: q0, from: START[q0][0], to: START[q0][1], v: START[q0][2] });
  const q = quantity(fixed ?? s.q);
  const from = q.units.some((u) => u.id === s.from) ? s.from : START[q.id][0];
  const to = q.units.some((u) => u.id === s.to) ? s.to : START[q.id][1];
  const out = convert(s.v, q, from, to);
  const fromU = q.units.find((u) => u.id === from)!;
  const toU = q.units.find((u) => u.id === to)!;
  const options = q.units.map((u) => ({ value: u.id, label: `${u.name} (${u.symbol})`, group: u.group }));
  const tableUnits = [...q.common.map((id) => q.units.find((u) => u.id === id)!).filter(Boolean), ...q.units.filter((u) => !q.common.includes(u.id))].filter((u) => u.id !== from);

  return (
    <CalcShell
      onReset={reset}
      inputs={
        <>
          {!fixed && (
            <Select
              label="Convert"
              value={q.id}
              onChange={(id) => set({ q: id, from: START[id][0], to: START[id][1], v: START[id][2] })}
              options={QUANTITIES.map((x) => ({ value: x.id, label: x.name }))}
            />
          )}
          <NumberInput label="Value" value={s.v} onChange={(v) => set({ v })} decimals={10} slider={false} suffix={fromU.symbol} />
          <Select label="From" value={from} onChange={(v) => set({ from: v })} options={options} />
          <div className="flex justify-center">
            <button type="button" onClick={() => set({ from: to, to: from, v: Number.parseFloat(out.toPrecision(12)) })} className="btn btn-ghost btn-sm" aria-label="Swap units">
              <ArrowLeftRight className="h-4 w-4 rotate-90" aria-hidden="true" /> Swap
            </button>
          </div>
          <Select label="To" value={to} onChange={(v) => set({ to: v })} options={options} />
        </>
      }
      results={
        <div className="space-y-3">
          <div className="rounded-xl border border-accent/30 bg-accent/[0.06] px-4 py-3">
            <p className="text-[12.5px] font-medium text-fg-muted">
              {show(s.v)} {fromU.symbol} ({fromU.name.toLowerCase()}) in {toU.name.toLowerCase()}
            </p>
            <div className="mt-0.5 flex items-start justify-between gap-3">
              <p className="break-all font-display text-[28px] font-bold tabular-nums tracking-[-0.02em] text-fg">
                {show(out)} <span className="text-[18px] font-semibold text-fg-muted">{toU.symbol}</span>
              </p>
              <CopyButton text={String(Number.parseFloat(out.toPrecision(12)))} />
            </div>
          </div>
          <p className="rounded-lg bg-sunken px-3 py-2 font-mono text-[13px] text-fg-muted">{conversionRule(q, from, to)}</p>
        </div>
      }
    >
      <Panel title={`${show(s.v)} ${fromU.symbol} in every ${q.name.toLowerCase()} unit`}>
        <DataTable
          rows={tableUnits}
          initialRows={10}
          columns={[
            { label: "Unit", value: (u) => `${u.name} (${u.symbol})` },
            { label: "Value", value: (u) => Number.parseFloat(convert(s.v, q, from, u.id).toPrecision(12)), render: (u) => show(convert(s.v, q, from, u.id)), align: "right" },
          ]}
        />
      </Panel>
    </CalcShell>
  );
}

const pxRem = calc({
  defaults: { px: 24, root: 16, parent: 16 },
  fields: [
    { k: "px", label: "Pixels", suffix: "px", min: 0, decimals: 3, slider: { min: 0, max: 128, step: 1 } },
    { type: "row", fields: [{ k: "root", label: "Root font size", suffix: "px", min: 1, decimals: 2, hint: () => "The <html> font size. Browsers default to 16." }, { k: "parent", label: "Parent font size (for em)", suffix: "px", min: 1, decimals: 2 }] },
  ],
  compute: (s): Computed => {
    if (!(s.root > 0) || !(s.parent > 0)) return { error: "Font sizes must be above zero." };
    const rem = s.px / s.root;
    const em = s.px / s.parent;
    const scale = [10, 12, 14, 16, 18, 20, 24, 32, 40, 48, 64];
    return {
      main: { label: `${show(s.px)}px in rem`, value: `${show(rem)}rem`, copy: `${Number.parseFloat(rem.toFixed(4))}rem` },
      cards: [
        { label: "In em (relative to the parent)", value: `${show(em)}em`, copy: `${Number.parseFloat(em.toFixed(4))}em` },
        { label: "Percent of root", value: `${show(rem * 100)}%` },
      ],
      below: (
        <Panel title={`Common sizes with a ${show(s.root)}px root`}>
          <DataTable rows={scale} columns={[{ label: "px", value: (p) => p }, { label: "rem", value: (p) => Number.parseFloat((p / s.root).toFixed(4)), align: "right" }]} />
        </Panel>
      ),
      formula: <p>rem = px ÷ root font size = {show(s.px)} ÷ {show(s.root)} = {show(rem)}</p>,
      note: <p>rem sizes follow the reader&apos;s browser font setting, which is why they&apos;re better for accessibility than fixed px. To go back, multiply: 1.5rem × 16 = 24px.</p>,
    };
  },
});

const spacing = calc({
  defaults: { base: 4, steps: 12, root: 16, prefix: "space", ratio: 0 },
  fields: [
    { k: "base", label: "Base unit", suffix: "px", min: 1, decimals: 2, slider: { min: 2, max: 16, step: 1 } },
    { k: "steps", label: "Steps", min: 1, decimals: 0, slider: { min: 4, max: 24, step: 1 } },
    { type: "choice", k: "ratio", label: "Scale", options: [{ value: 0, label: "Linear (× 1, 2, 3…)" }, { value: 1.5, label: "× 1.5" }, { value: 2, label: "Doubling" }] },
    { k: "root", label: "Root font size", suffix: "px", min: 1, decimals: 2, slider: false },
    { type: "text", k: "prefix", label: "Token name", mono: true },
  ],
  compute: (s): Computed => {
    const n = Math.min(40, Math.max(1, Math.round(s.steps)));
    const name = s.prefix.trim().replace(/[^\w-]/g, "") || "space";
    const vals = Array.from({ length: n }, (_, i) => (s.ratio ? s.base * s.ratio ** i : s.base * (i + 1))).map((px) => Number.parseFloat(px.toFixed(3)));
    const css = `:root {\n${vals.map((px, i) => `  --${name}-${i + 1}: ${Number.parseFloat((px / s.root).toFixed(4))}rem; /* ${px}px */`).join("\n")}\n}`;
    const tw = `spacing: {\n${vals.map((px, i) => `  "${i + 1}": "${Number.parseFloat((px / s.root).toFixed(4))}rem",`).join("\n")}\n}`;
    return {
      main: { label: "Scale", value: `${vals.length} steps`, hint: `${vals[0]}px to ${vals[vals.length - 1]}px` },
      extra: (
        <div className="space-y-1.5">
          {vals.slice(0, 16).map((px, i) => (
            <div key={i} className="flex items-center gap-3 text-[12.5px] tabular-nums">
              <span className="w-8 text-fg-subtle">{i + 1}</span>
              <span className="h-3 rounded-sm bg-brand-400/70" style={{ width: Math.min(px, 220) }} aria-hidden="true" />
              <span className="text-fg-muted">
                {px}px · {Number.parseFloat((px / s.root).toFixed(4))}rem
              </span>
            </div>
          ))}
        </div>
      ),
      below: (
        <>
          <Panel title="CSS custom properties" actions={<CopyButton text={css} />}>
            <pre className="overflow-x-auto font-mono text-[12.5px] leading-relaxed text-fg">{css}</pre>
          </Panel>
          <Panel title="Tailwind theme" actions={<CopyButton text={tw} />}>
            <pre className="overflow-x-auto font-mono text-[12.5px] leading-relaxed text-fg">{tw}</pre>
          </Panel>
        </>
      ),
    };
  },
});

const FIXED: Record<string, string> = {
  "length-converter": "length",
  "weight-converter": "weight",
  "temperature-converter": "temperature",
  "speed-converter": "speed",
  "area-converter": "area",
  "volume-converter": "volume",
  "bytes-converter": "data",
};

export default function UnitTools({ tool }: { tool: ToolDef }) {
  if (tool.slug === "unit-converter") return <UnitConverter />;
  if (FIXED[tool.slug]) return <UnitConverter fixed={FIXED[tool.slug]} />;
  if (tool.slug === "px-to-rem") return <SimpleCalc spec={pxRem} />;
  if (tool.slug === "spacing-calculator") return <SimpleCalc spec={spacing} />;
  return null;
}

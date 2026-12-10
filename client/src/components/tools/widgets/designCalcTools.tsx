"use client";

/**
 * Sizing calculators for CSS (lib/tools/engines/fluid.ts): clamp() for fluid
 * sizes, responsive font sizes, viewport units, 8-point grid snapping, the
 * golden ratio and modular type scales.
 */
import { fmt } from "@/lib/tools/engines/math";
import { DEVICES, PHI, RATIOS, clampAt, fluidClamp, goldenSplit, numbersIn, scaleCss, snap, typeScale, viewportUnits, zoomSafe } from "@/lib/tools/engines/fluid";
import { calc, calcWidget, type Computed } from "./calcKit";
import { CopyButton, Panel } from "../shells/parts";

const n = (v: number, d = 2) => fmt(v, d);

const unitChoice = { type: "choice" as const, k: "unit" as const, label: "Output unit", options: [{ value: "rem", label: "rem (respects the reader's font size)" }, { value: "px", label: "px" }] };

/** A row of sizes across common screen widths. */
function Across({ at, label }: { at: (vw: number) => number; label: string }) {
  const widths = [320, 375, 768, 1024, 1280, 1440, 1920];
  return (
    <Panel title={label}>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-7">
        {widths.map((w) => (
          <div key={w} className="rounded-lg bg-sunken px-3 py-2 ring-1 ring-line">
            <span className="block text-[11.5px] text-fg-muted">{w}px screen</span>
            <span className="block text-[15px] font-semibold tabular-nums text-fg">{n(at(w), 1)}px</span>
          </div>
        ))}
      </div>
    </Panel>
  );
}

// ── clamp() ─────────────────────────────────────────────────────────────────

const clampGen = calc({
  defaults: { prop: "padding", min: 16, max: 48, minVw: 375, maxVw: 1440, unit: "rem", root: 16 },
  fields: [
    { type: "text", k: "prop", label: "CSS property", placeholder: "padding, gap, margin-block, font-size…" },
    { type: "row", fields: [{ k: "min", label: "Smallest size", suffix: "px", min: 0, decimals: 2, slider: false }, { k: "max", label: "Largest size", suffix: "px", min: 0, decimals: 2, slider: false }] },
    { type: "row", fields: [{ k: "minVw", label: "From screen width", suffix: "px", min: 1, decimals: 0, slider: false }, { k: "maxVw", label: "To screen width", suffix: "px", min: 1, decimals: 0, slider: false }] },
    unitChoice,
    { k: "root", label: "Root font size", suffix: "px", min: 1, decimals: 0, slider: false, show: (s) => s.unit === "rem" },
  ],
  presets: [
    { label: "Section padding", value: { prop: "padding-block", min: 48, max: 128, minVw: 375, maxVw: 1440 } },
    { label: "Card gap", value: { prop: "gap", min: 12, max: 32, minVw: 375, maxVw: 1280 } },
    { label: "Container margin", value: { prop: "margin-inline", min: 16, max: 80, minVw: 375, maxVw: 1600 } },
  ],
  compute: (s): Computed => {
    const i = { min: s.min, max: s.max, minVw: s.minVw, maxVw: s.maxVw, unit: s.unit as "rem" | "px", root: s.root || 16 };
    const r = fluidClamp(i);
    const line = `${String(s.prop).trim() || "padding"}: ${r.css};`;
    return {
      main: { label: "CSS", value: <code className="break-all font-mono text-[15px]">{line}</code>, copy: line },
      cards: [
        { label: "Grows by", value: `${n(r.slope * 100, 3)}px`, hint: "for every 100px of screen width" },
        { label: "Preferred value", value: <code className="font-mono text-[13px]">{r.preferred}</code>, copy: r.preferred },
      ],
      below: <Across label="Size on common screens" at={(w) => clampAt(i, w)} />,
      formula: (
        <>
          <p>slope = (largest − smallest) ÷ (to width − from width) = ({n(s.max)} − {n(s.min)}) ÷ ({s.maxVw} − {s.minVw}) = {n(r.slope, 5)}</p>
          <p className="mt-1">intercept = smallest − slope × from width = {n(r.intercept, 3)}px; preferred = intercept + slope × 100vw</p>
        </>
      ),
      note: "Between the two screen widths the size scales smoothly; outside them it stays at the smallest or largest. Using rem for the fixed part keeps it growing when people raise their browser's font size.",
    };
  },
});

// ── Responsive font size ────────────────────────────────────────────────────

const fontCalc = calc({
  defaults: { min: 18, max: 22, minVw: 375, maxVw: 1280, unit: "rem", root: 16, sample: "The quick brown fox jumps over the lazy dog" },
  fields: [
    { type: "row", fields: [{ k: "min", label: "Font size on phones", suffix: "px", min: 1, decimals: 1, slider: { min: 10, max: 64, step: 0.5 } }, { k: "max", label: "Font size on desktops", suffix: "px", min: 1, decimals: 1, slider: { min: 10, max: 120, step: 0.5 } }] },
    { type: "row", fields: [{ k: "minVw", label: "Phone width", suffix: "px", min: 1, decimals: 0, slider: false }, { k: "maxVw", label: "Desktop width", suffix: "px", min: 1, decimals: 0, slider: false }] },
    unitChoice,
    { k: "root", label: "Root font size", suffix: "px", min: 1, decimals: 0, slider: false, show: (s) => s.unit === "rem" },
    { type: "text", k: "sample", label: "Sample text" },
  ],
  presets: [
    { label: "Body text", value: { min: 16, max: 18 } },
    { label: "Heading (h2)", value: { min: 26, max: 40 } },
    { label: "Hero title", value: { min: 36, max: 72 } },
  ],
  compute: (s): Computed => {
    const i = { min: s.min, max: s.max, minVw: s.minVw, maxVw: s.maxVw, unit: s.unit as "rem" | "px", root: s.root || 16 };
    const r = fluidClamp(i);
    const line = `font-size: ${r.css};`;
    const safe = zoomSafe(s.min, s.max);
    return {
      main: { label: "CSS", value: <code className="break-all font-mono text-[15px]">{line}</code>, copy: line },
      cards: [
        { label: "At 768px (tablet)", value: `${n(clampAt(i, 768), 1)}px` },
        { label: "Zoom check (WCAG 1.4.4)", value: safe ? "Passes" : "Risky", hint: safe ? "Largest is no more than 2.5× the smallest" : "Largest is over 2.5× the smallest: zooming may not reach 200%" },
      ],
      below: (
        <>
          <Panel title="Preview">
            <div className="space-y-4">
              {[375, 768, 1280].map((w) => (
                <div key={w}>
                  <span className="block text-[11.5px] text-fg-muted">
                    {w}px screen · {n(clampAt(i, w), 1)}px
                  </span>
                  <p className="leading-snug text-fg" style={{ fontSize: clampAt(i, w) }}>
                    {String(s.sample) || "Sample"}
                  </p>
                </div>
              ))}
            </div>
          </Panel>
          <Across label="Font size on common screens" at={(w) => clampAt(i, w)} />
        </>
      ),
      note: "A fluid size made only of vw can't be zoomed; mixing rem and vw in clamp() keeps zoom working. Keep the largest size within 2.5× the smallest.",
    };
  },
});

// ── Viewport units ──────────────────────────────────────────────────────────

const viewport = calc({
  defaults: { value: 50, unit: "vw", w: 1440, h: 900, device: "" },
  fields: [
    { type: "row", fields: [{ k: "value", label: "Value", min: -100000, decimals: 3, slider: false }, { type: "choice", k: "unit", label: "Unit", select: true, options: [{ value: "px", label: "px" }, { value: "vw", label: "vw" }, { value: "vh", label: "vh" }, { value: "vmin", label: "vmin" }, { value: "vmax", label: "vmax" }, { value: "%w", label: "% of width" }] }] },
    { type: "row", fields: [{ k: "w", label: "Screen width", suffix: "px", min: 1, decimals: 0, slider: false }, { k: "h", label: "Screen height", suffix: "px", min: 1, decimals: 0, slider: false }] },
  ],
  presetLabel: "Screen",
  presets: DEVICES.map((d) => ({ label: d.label, value: { w: d.w, h: d.h } })),
  compute: (s): Computed => {
    const u = viewportUnits(s.value, s.unit as "px", { w: s.w, h: s.h });
    return {
      main: { label: "In pixels", value: `${n(u.px)}px`, copy: `${n(u.px)}px` },
      cards: (["vw", "vh", "vmin", "vmax"] as const).map((k) => ({ label: k, value: `${n(u[k], 3)}${k}`, copy: `${n(u[k], 3)}${k}` })),
      below: (
        <Panel title={`${n(s.value, 3)}${s.unit === "%w" ? "% of width" : s.unit} on common screens`}>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {DEVICES.map((d) => (
              <div key={d.label} className="rounded-lg bg-sunken px-3 py-2 ring-1 ring-line">
                <span className="block truncate text-[11.5px] text-fg-muted">
                  {d.label} · {d.w}×{d.h}
                </span>
                <span className="block text-[15px] font-semibold tabular-nums text-fg">{n(viewportUnits(s.value, s.unit as "px", d).px, 1)}px</span>
              </div>
            ))}
          </div>
        </Panel>
      ),
      note: "1vw is 1% of the viewport width, 1vh 1% of its height; vmin and vmax use the smaller and larger side. On phones, 100vh includes the area behind the address bar: use svh, lvh or dvh for small, large or dynamic heights.",
    };
  },
});

// ── 8-point grid ────────────────────────────────────────────────────────────

const grid = calc({
  defaults: { base: 8, value: 13, list: "12, 18, 22, 30, 45, 61" },
  fields: [
    { type: "choice", k: "base", label: "Grid step", options: [{ value: 4, label: "4 pt" }, { value: 8, label: "8 pt" }, { value: 10, label: "10" }, { value: 12, label: "12" }, { value: 16, label: "16" }] },
    { k: "value", label: "Size to snap", suffix: "px", min: 0, decimals: 2, slider: { min: 0, max: 200, step: 1 } },
    { type: "text", k: "list", label: "Or snap a whole list", placeholder: "12, 18, 22, 30", rows: 2 },
  ],
  compute: (s): Computed => {
    const base = Number(s.base) || 8;
    const r = snap(s.value, base);
    const list = numbersIn(String(s.list));
    const snapped = list.map((v) => snap(v, base).nearest);
    const scale = Array.from({ length: 12 }, (_, i) => (i + 1) * base);
    return {
      main: { label: `Nearest on the ${base}px grid`, value: `${n(r.nearest)}px`, hint: r.off === 0 ? "Already on the grid" : `${n(Math.abs(r.off))}px ${r.off > 0 ? "smaller" : "bigger"} than you had` },
      cards: [
        { label: "Round down", value: `${n(r.down)}px` },
        { label: "Round up", value: `${n(r.up)}px` },
      ],
      extra: list.length ? (
        <div className="rounded-lg bg-sunken px-3 py-2.5 ring-1 ring-line">
          <div className="flex items-center justify-between">
            <span className="text-[12.5px] text-fg-muted">Your list, snapped</span>
            <CopyButton text={snapped.join(", ")} />
          </div>
          <p className="mt-1 font-mono text-[14px] text-fg">{snapped.join(", ")}</p>
        </div>
      ) : undefined,
      below: (
        <Panel title={`${base}px scale`}>
          <div className="flex flex-wrap items-end gap-3">
            {scale.map((v) => (
              <div key={v} className="text-center">
                <div className="mx-auto rounded-sm bg-brand-500/70" style={{ width: Math.min(v, 96), height: Math.min(v, 96) }} />
                <span className="mt-1 block text-[12px] tabular-nums text-fg-muted">{v}</span>
              </div>
            ))}
          </div>
        </Panel>
      ),
      note: "Sizes that are multiples of 8 divide evenly at 1.5× and 2× screen densities, which keeps edges crisp, and give layouts a steady rhythm. Use 4 for small gaps and icon padding.",
    };
  },
});

// ── Golden ratio ────────────────────────────────────────────────────────────

const golden = calc({
  defaults: { size: 1200, base: 16 },
  fields: [
    { k: "size", label: "Size to split", suffix: "px", min: 0, decimals: 2, slider: false },
    { k: "base", label: "Base font size for a type scale", suffix: "px", min: 1, decimals: 1, slider: false },
  ],
  presets: [
    { label: "1200px layout", value: { size: 1200 } },
    { label: "960px layout", value: { size: 960 } },
    { label: "Photo 1080px", value: { size: 1080 } },
  ],
  compute: (s): Computed => {
    const g = goldenSplit(s.size);
    const steps = typeScale({ base: s.base, ratio: PHI, up: 4, down: 1, unit: "px", root: 16 });
    return {
      main: { label: "Golden split", value: `${n(g.large)} + ${n(g.small)}`, hint: "Content and sidebar, or two halves of an image" },
      cards: [
        { label: "Larger (× φ)", value: `${n(g.larger)}px` },
        { label: "Smaller (÷ φ)", value: `${n(g.smaller)}px` },
      ],
      below: (
        <>
          <Panel title="Split">
            <div className="flex h-16 overflow-hidden rounded-lg ring-1 ring-line">
              <div className="flex items-center justify-center bg-brand-500/70 text-[13px] font-semibold text-white" style={{ width: `${(100 / PHI).toFixed(3)}%` }}>
                {n(g.large, 1)}
              </div>
              <div className="flex flex-1 items-center justify-center bg-emerald-500/60 text-[13px] font-semibold text-white">{n(g.small, 1)}</div>
            </div>
          </Panel>
          <Panel title="Golden type scale">
            <ul className="space-y-1">
              {steps.map((t) => (
                <li key={t.step} className="flex items-baseline gap-4">
                  <span className="w-16 shrink-0 text-[12px] tabular-nums text-fg-muted">{n(t.px, 1)}px</span>
                  <span className="truncate leading-tight text-fg" style={{ fontSize: Math.min(t.px, 110) }}>
                    Golden
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
        </>
      ),
      formula: (
        <p>
          φ = (1 + √5) ÷ 2 ≈ 1.618034 · larger part = size ÷ φ = {n(s.size)} ÷ 1.618 = {n(g.large)}
        </p>
      ),
    };
  },
});

// ── Type scale ──────────────────────────────────────────────────────────────

const typeScaleCalc = calc({
  defaults: { base: 16, ratio: 1.25, up: 5, down: 2, unit: "rem", root: 16, fluid: false, maxBase: 18, maxRatio: 1.333, minVw: 375, maxVw: 1280, prefix: "text" },
  fields: [
    { type: "row", fields: [{ k: "base", label: "Base size", suffix: "px", min: 1, decimals: 1, slider: false }, { type: "choice", k: "ratio", label: "Ratio", select: true, options: RATIOS }] },
    { type: "row", fields: [{ k: "up", label: "Steps up", min: 0, decimals: 0, slider: { min: 0, max: 8 } }, { k: "down", label: "Steps down", min: 0, decimals: 0, slider: { min: 0, max: 3 } }] },
    unitChoice,
    { type: "toggle", k: "fluid", label: "Fluid: a second base and ratio for large screens" },
    { type: "row", show: (s) => !!s.fluid, fields: [{ k: "maxBase", label: "Base on desktops", suffix: "px", min: 1, decimals: 1, slider: false }, { type: "choice", k: "maxRatio", label: "Ratio on desktops", select: true, options: RATIOS }] },
    { type: "row", show: (s) => !!s.fluid, fields: [{ k: "minVw", label: "Phone width", suffix: "px", min: 1, decimals: 0, slider: false }, { k: "maxVw", label: "Desktop width", suffix: "px", min: 1, decimals: 0, slider: false }] },
    { type: "text", k: "prefix", label: "Variable prefix" },
  ],
  compute: (s): Computed => {
    const steps = typeScale({ base: s.base, ratio: Number(s.ratio), up: s.up, down: s.down, unit: s.unit as "rem" | "px", root: s.root || 16, fluid: s.fluid ? { maxBase: s.maxBase, maxRatio: Number(s.maxRatio), minVw: s.minVw, maxVw: s.maxVw } : undefined });
    const prefix = String(s.prefix).trim().replace(/[^a-z0-9-]/gi, "") || "text";
    const css = scaleCss(steps, prefix);
    const tw = `@theme {\n${steps.map((t) => `  --text-${t.name}: ${t.css};`).join("\n")}\n}`;
    return {
      main: { label: "Sizes", value: steps.map((t) => `${n(t.px, 1)}${t.maxPx ? `→${n(t.maxPx, 1)}` : ""}`).join(" · "), hint: "px, largest first" },
      below: (
        <>
          <Panel title="Preview">
            <ul className="space-y-2">
              {steps.map((t) => (
                <li key={t.step} className="flex items-baseline gap-4">
                  <span className="w-20 shrink-0 font-mono text-[12px] text-fg-muted">
                    {t.name} · {n(t.px, 1)}
                  </span>
                  <span className="truncate leading-tight text-fg" style={{ fontSize: t.px }}>
                    Almost before we knew it
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title="CSS custom properties" actions={<CopyButton text={css} />}>
            <pre className="overflow-x-auto rounded-lg bg-sunken px-4 py-3 font-mono text-[13px] leading-relaxed text-fg">{css}</pre>
          </Panel>
          <Panel title="Tailwind v4" actions={<CopyButton text={tw} />}>
            <pre className="overflow-x-auto rounded-lg bg-sunken px-4 py-3 font-mono text-[13px] leading-relaxed text-fg">{tw}</pre>
          </Panel>
        </>
      ),
      note: "Each step is the one below it times the ratio. Small ratios (1.125–1.2) suit dense interfaces; large ones (1.333–1.618) suit editorial pages with few heading levels.",
    };
  },
});

export default calcWidget({
  "clamp-generator": clampGen,
  "responsive-font-calculator": fontCalc,
  "viewport-calculator": viewport,
  "grid-calculator": grid,
  "golden-ratio": golden,
  "type-scale": typeScaleCalc,
});

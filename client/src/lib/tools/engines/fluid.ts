/**
 * Responsive sizing maths: clamp() between two viewport widths, viewport
 * units, grid snapping, golden ratio splits and modular type scales.
 */

export const PHI = (1 + Math.sqrt(5)) / 2;

const r = (v: number, d = 4) => {
  const f = 10 ** d;
  return Math.round(v * f) / f;
};

export interface ClampInput {
  /** Size at the small viewport, px. */
  min: number;
  /** Size at the large viewport, px. */
  max: number;
  /** Viewport widths, px. */
  minVw: number;
  maxVw: number;
  unit: "rem" | "px";
  root: number;
}

export interface ClampResult {
  css: string;
  /** Size in px grows by this much per px of viewport. */
  slope: number;
  /** px added to the vw part. */
  intercept: number;
  preferred: string;
}

/**
 * clamp(min, intercept + slope·100vw, max). Works when the size shrinks as the
 * screen grows too (the bounds are swapped so clamp() stays valid).
 */
export function fluidClamp(i: ClampInput): ClampResult {
  if (!(i.maxVw > i.minVw)) throw new Error("The large viewport must be wider than the small one.");
  const slope = (i.max - i.min) / (i.maxVw - i.minVw);
  const intercept = i.min - slope * i.minVw;
  const u = (v: number) => (i.unit === "rem" ? `${r(v / i.root)}rem` : `${r(v, 2)}px`);
  const vw = r(slope * 100, 4);
  const preferred = vw === 0 ? u(intercept) : intercept === 0 ? `${vw}vw` : `${u(intercept)} ${vw < 0 ? "-" : "+"} ${Math.abs(vw)}vw`;
  const lo = Math.min(i.min, i.max);
  const hi = Math.max(i.min, i.max);
  return { css: lo === hi ? u(lo) : `clamp(${u(lo)}, ${preferred}, ${u(hi)})`, slope, intercept, preferred };
}

/** The size clamp() gives at a viewport width, px. */
export function clampAt(i: ClampInput, vw: number): number {
  const { slope, intercept } = fluidClamp(i);
  return Math.min(Math.max(i.min, i.max), Math.max(Math.min(i.min, i.max), intercept + slope * vw));
}

/**
 * WCAG 1.4.4 asks that text can be zoomed to 200%. With vw-based sizes, zoom
 * only scales the rem part, so if the largest size is more than 2.5× the
 * smallest, zooming in may not reach 200%.
 */
export const zoomSafe = (min: number, max: number) => Math.max(min, max) <= 2.5 * Math.min(min, max);

// ── Viewport units ──────────────────────────────────────────────────────────

export interface Viewport {
  w: number;
  h: number;
}

export function viewportUnits(value: number, unit: "px" | "vw" | "vh" | "vmin" | "vmax" | "%w", v: Viewport): Record<"px" | "vw" | "vh" | "vmin" | "vmax", number> {
  const base = { vw: v.w / 100, vh: v.h / 100, vmin: Math.min(v.w, v.h) / 100, vmax: Math.max(v.w, v.h) / 100 };
  const pxVal = unit === "px" ? value : unit === "%w" ? (value * v.w) / 100 : value * base[unit];
  return { px: r(pxVal, 2), vw: r(pxVal / base.vw, 3), vh: r(pxVal / base.vh, 3), vmin: r(pxVal / base.vmin, 3), vmax: r(pxVal / base.vmax, 3) };
}

export const DEVICES: { label: string; w: number; h: number }[] = [
  { label: "iPhone SE", w: 375, h: 667 },
  { label: "iPhone 15 / 16", w: 393, h: 852 },
  { label: "iPhone Pro Max", w: 430, h: 932 },
  { label: "Android (common)", w: 412, h: 915 },
  { label: "iPad mini", w: 768, h: 1024 },
  { label: "iPad Pro 11″", w: 834, h: 1194 },
  { label: "Laptop", w: 1366, h: 768 },
  { label: "MacBook Air", w: 1440, h: 900 },
  { label: "Full HD", w: 1920, h: 1080 },
  { label: "QHD", w: 2560, h: 1440 },
];

// ── Grid snapping ───────────────────────────────────────────────────────────

export function snap(value: number, base: number): { down: number; up: number; nearest: number; off: number } {
  if (!(base > 0)) throw new Error("The grid step must be more than zero.");
  const down = Math.floor(value / base + 1e-9) * base;
  const up = Math.ceil(value / base - 1e-9) * base;
  const nearest = value - down <= up - value ? down : up;
  return { down: r(down, 3), up: r(up, 3), nearest: r(nearest, 3), off: r(value - nearest, 3) };
}

/** Pulls numbers out of text ("12, 18px 23") for snapping a whole list. */
export const numbersIn = (text: string) => (text.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);

// ── Golden ratio ────────────────────────────────────────────────────────────

export function goldenSplit(total: number) {
  const large = total / PHI;
  return { larger: r(total * PHI, 2), smaller: r(total / PHI, 2), large: r(large, 2), small: r(total - large, 2) };
}

// ── Type scales ─────────────────────────────────────────────────────────────

export const RATIOS: { value: number; label: string }[] = [
  { value: 1.067, label: "Minor second · 1.067" },
  { value: 1.125, label: "Major second · 1.125" },
  { value: 1.2, label: "Minor third · 1.2" },
  { value: 1.25, label: "Major third · 1.25" },
  { value: 1.333, label: "Perfect fourth · 1.333" },
  { value: 1.414, label: "Augmented fourth · 1.414" },
  { value: 1.5, label: "Perfect fifth · 1.5" },
  { value: 1.6, label: "Minor sixth · 1.6" },
  { value: PHI, label: "Golden ratio · 1.618" },
];

export const STEP_NAMES = ["xs", "sm", "base", "lg", "xl", "2xl", "3xl", "4xl", "5xl", "6xl", "7xl"];

export interface ScaleStep {
  step: number;
  name: string;
  px: number;
  /** Fluid scales: size at the large viewport. */
  maxPx?: number;
  css: string;
}

/** Names steps around "base": −2 → xs, −1 → sm, 0 → base, 1 → lg … */
export const stepName = (step: number) => STEP_NAMES[step + 2] ?? (step < 0 ? `${-step}xs-down` : `step-${step}`);

export function typeScale(o: { base: number; ratio: number; up: number; down: number; unit: "rem" | "px"; root: number; fluid?: { maxBase: number; maxRatio: number; minVw: number; maxVw: number } }): ScaleStep[] {
  const out: ScaleStep[] = [];
  for (let s = o.up; s >= -o.down; s--) {
    const size = o.base * o.ratio ** s;
    if (o.fluid) {
      const maxSize = o.fluid.maxBase * o.fluid.maxRatio ** s;
      out.push({ step: s, name: stepName(s), px: r(size, 2), maxPx: r(maxSize, 2), css: fluidClamp({ min: size, max: maxSize, minVw: o.fluid.minVw, maxVw: o.fluid.maxVw, unit: o.unit, root: o.root }).css });
    } else out.push({ step: s, name: stepName(s), px: r(size, 2), css: o.unit === "rem" ? `${r(size / o.root)}rem` : `${r(size, 2)}px` });
  }
  return out;
}

export function scaleCss(steps: ScaleStep[], prefix = "text"): string {
  return `:root {\n${steps.map((s) => `  --${prefix}-${s.name}: ${s.css};`).join("\n")}\n}`;
}

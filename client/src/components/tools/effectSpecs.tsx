"use client";

/** Whole-image pixel effects (lib/image/effects.ts). Each effect is one preset of the same run loop. */
import type { ReactNode } from "react";
import { formatFor, outputName, type Format } from "@/lib/image/encode";
import { GRAY_METHODS, VISION, type GrayMethod, type VisionType } from "@/lib/image/effects";
import { FILTERS } from "@/lib/image/pixels";
import type { ToolSpec } from "./ToolRunner";
import { ColorField, Segmented, Select, Slider, Toggle } from "./controls";
import { FORMAT_OPTIONS, eachImage } from "./imageSpecs";

type OutFormat = "keep" | Format;

type GrayOpts = { method: GrayMethod; amount: number; format: OutFormat };

const grayscaleImage: ToolSpec<GrayOpts> = {
  action: "Make black and white",
  defaults: { method: "luma", amount: 100, format: "keep" },
  Options: ({ options: o, set }) => (
    <>
      <Segmented label="Grey tones" value={o.method} onChange={(method) => set({ method })} options={GRAY_METHODS} />
      <Slider label="Strength" value={o.amount} onChange={(amount) => set({ amount })} min={10} max={100} step={5} format={(v) => (v === 100 ? "Full black and white" : `${v}%, keeps some colour`)} />
      <Segmented label="Save as" value={o.format} onChange={(format) => set({ format })} options={FORMAT_OPTIONS()} />
    </>
  ),
  run: async (files, o, progress) => {
    const [{ render, exportCanvas, EMPTY_EDIT }, { grayscale }] = await Promise.all([import("@/lib/image/canvas"), import("@/lib/image/effects")]);
    return eachImage(files, progress, async (img, f) => {
      const canvas = render(img, EMPTY_EDIT);
      const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
      grayscale(pixels.data, o.method, o.amount / 100);
      ctx.putImageData(pixels, 0, 0);
      const format = o.format === "keep" ? formatFor(f.type) : o.format;
      return exportCanvas(canvas, outputName(f.name, format, "bw"), { format, quality: 0.92 });
    });
  },
};

// ─── One-effect tools (Phase 4) ─────────────────────────────────────

type Fx = typeof import("@/lib/image/effects");
type Px = typeof import("@/lib/image/pixels");
type Out = { format: OutFormat };
type Edit = (fn: (data: Uint8ClampedArray, w: number, h: number) => void) => void;
type Apply<O> = (c: { canvas: HTMLCanvasElement; edit: Edit; side: number }, o: O, fx: Fx, px: Px) => HTMLCanvasElement | void;

const Note = ({ children }: { children: ReactNode }) => <p className="text-[12px] leading-relaxed text-fg-muted">{children}</p>;

/**
 * An upload → options → result tool for one pixel effect. `apply` edits the
 * full-size canvas (via `edit` for raw pixels) or returns a new one. Sizes in
 * the options are relative (`side` = the shorter side), so a phone photo and a
 * thumbnail look the same.
 */
function fxTool<O extends object>(cfg: {
  action: string;
  suffix: string;
  defaults: O;
  Options?: (p: { options: O; set: (patch: Partial<O>) => void }) => ReactNode;
  note?: string;
  /** Default output: "png" for effects that add transparency or hard edges. */
  format?: OutFormat;
  apply: Apply<O>;
}): ToolSpec<O & Out> {
  return {
    action: cfg.action,
    defaults: { ...cfg.defaults, format: cfg.format ?? "keep" },
    Options: ({ options: o, set }) => (
      <>
        {cfg.Options?.({ options: o, set: set as (p: Partial<O>) => void })}
        <Segmented label="Save as" value={o.format} onChange={(format) => set({ format } as Partial<O & Out>)} options={FORMAT_OPTIONS()} />
        {cfg.note && <Note>{cfg.note}</Note>}
      </>
    ),
    run: async (files, o, progress) => {
      const [{ render, exportCanvas, EMPTY_EDIT }, fx, px] = await Promise.all([import("@/lib/image/canvas"), import("@/lib/image/effects"), import("@/lib/image/pixels")]);
      return eachImage(files, progress, async (img, f) => {
        const canvas = render(img, EMPTY_EDIT);
        const edit: Edit = (fn) => {
          const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
          const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
          fn(pixels.data, canvas.width, canvas.height);
          ctx.putImageData(pixels, 0, 0);
        };
        const out = cfg.apply({ canvas, edit, side: Math.min(canvas.width, canvas.height) }, o, fx, px) ?? canvas;
        const format = o.format === "keep" ? formatFor(f.type) : o.format;
        return exportCanvas(out, outputName(f.name, format, cfg.suffix), { format, quality: 0.92 });
      });
    },
  };
}

const pct = (v: number) => `${v}%`;

/** Blend `after` over `before` by `amount` 0–1 (for strength sliders on effects that have none of their own). */
function mix(before: Uint8ClampedArray, after: Uint8ClampedArray, amount: number) {
  if (amount >= 1) return;
  for (let i = 0; i < after.length; i++) if ((i & 3) !== 3) after[i] = before[i] + (after[i] - before[i]) * amount;
}

const sepiaFilter = fxTool({
  action: "Apply sepia",
  suffix: "sepia",
  defaults: { amount: 100 },
  Options: ({ options: o, set }) => <Slider label="Strength" value={o.amount} onChange={(amount) => set({ amount })} min={10} max={100} step={5} format={pct} />,
  apply: ({ edit }, o, fx) => edit((d) => fx.sepia(d, o.amount / 100)),
});

const invertImage = fxTool({
  action: "Invert colours",
  suffix: "inverted",
  defaults: {},
  note: "Each colour becomes its opposite: black turns white, blue turns orange. Transparent areas stay transparent. Invert again to get the original back.",
  apply: ({ edit }, _o, fx) => edit((d) => fx.invert(d)),
});

const DUOTONES: { label: string; dark: string; light: string }[] = [
  { label: "Midnight", dark: "#1b1464", light: "#ff6ec7" },
  { label: "Ocean", dark: "#06283d", light: "#47b5ff" },
  { label: "Sunset", dark: "#5f0f40", light: "#fb8b24" },
  { label: "Forest", dark: "#0b3d20", light: "#c9f2a1" },
  { label: "Newsprint", dark: "#1c1c1c", light: "#f1e9d2" },
];

const duotoneGenerator = fxTool({
  action: "Apply duotone",
  suffix: "duotone",
  defaults: { dark: "#1b1464", light: "#ff6ec7", contrast: 110 },
  Options: ({ options: o, set }) => (
    <>
      <div className="flex flex-wrap gap-1.5">
        {DUOTONES.map((p) => (
          <button key={p.label} type="button" onClick={() => set({ dark: p.dark, light: p.light })} className="flex items-center gap-1.5 rounded-full bg-sunken px-2.5 py-1 text-[12px] text-fg ring-1 ring-line-strong hover:ring-brand-500">
            <span className="h-3 w-6 rounded-full" style={{ background: `linear-gradient(90deg, ${p.dark}, ${p.light})` }} aria-hidden="true" />
            {p.label}
          </button>
        ))}
      </div>
      <ColorField label="Shadows" value={o.dark} onChange={(dark) => set({ dark })} />
      <ColorField label="Highlights" value={o.light} onChange={(light) => set({ light })} />
      <Slider label="Contrast" value={o.contrast} onChange={(contrast) => set({ contrast })} min={50} max={200} step={5} format={pct} />
    </>
  ),
  apply: ({ edit }, o, fx) => edit((d) => fx.duotone(d, fx.hexToRgb(o.dark), fx.hexToRgb(o.light), o.contrast / 100)),
});

const posterizeImage = fxTool({
  action: "Posterize",
  suffix: "posterized",
  defaults: { levels: 4 },
  Options: ({ options: o, set }) => <Slider label="Levels per colour" value={o.levels} onChange={(levels) => set({ levels })} min={2} max={16} format={(v) => `${v} levels (${v ** 3} colours at most)`} />,
  apply: ({ edit }, o, fx) => edit((d) => fx.posterize(d, o.levels)),
});

const thresholdImage = fxTool({
  action: "Make black and white",
  suffix: "threshold",
  format: "png",
  defaults: { cutoff: 128, dark: "#000000", light: "#ffffff" },
  Options: ({ options: o, set }) => (
    <>
      <Slider label="Cutoff" value={o.cutoff} onChange={(cutoff) => set({ cutoff })} min={10} max={245} format={(v) => `${v} (lower = more white)`} />
      <ColorField label="Dark colour" value={o.dark} onChange={(dark) => set({ dark })} />
      <ColorField label="Light colour" value={o.light} onChange={(light) => set({ light })} />
    </>
  ),
  note: "Good for scanned signatures, stencils, line art and documents. PNG keeps the edges crisp.",
  apply: ({ edit }, o, fx) => edit((d) => fx.threshold(d, o.cutoff, fx.hexToRgb(o.dark), fx.hexToRgb(o.light))),
});

const embossImage = fxTool({
  action: "Emboss",
  suffix: "emboss",
  defaults: { strength: 100, colour: false },
  Options: ({ options: o, set }) => (
    <>
      <Slider label="Depth" value={o.strength} onChange={(strength) => set({ strength })} min={30} max={300} step={10} format={pct} />
      <Toggle label="Keep the colours" hint="Raised relief over the original colours instead of grey stone" checked={o.colour} onChange={(colour) => set({ colour })} />
    </>
  ),
  apply: ({ edit }, o, fx) => edit((d, w, h) => fx.emboss(d, w, h, o.strength / 100, o.colour)),
});

const edgeDetection = fxTool({
  action: "Find edges",
  suffix: "edges",
  format: "png",
  defaults: { style: "light" as "light" | "dark", boost: 200 },
  Options: ({ options: o, set }) => (
    <>
      <Segmented label="Style" value={o.style} onChange={(style) => set({ style })} options={[{ value: "light", label: "White on black", hint: "Glowing outlines" }, { value: "dark", label: "Black on white", hint: "Line drawing, colouring page" }]} />
      <Slider label="Sensitivity" value={o.boost} onChange={(boost) => set({ boost })} min={50} max={600} step={25} format={pct} />
    </>
  ),
  note: "Uses the Sobel operator, the standard edge detector in computer vision. Raise sensitivity to pick up faint edges.",
  apply: ({ edit }, o, fx) => edit((d, w, h) => fx.edges(d, w, h, o.style === "dark", o.boost / 100)),
});

const photoToSketch = fxTool({
  action: "Make a sketch",
  suffix: "sketch",
  defaults: { width: 40, darkness: 35, colour: false },
  Options: ({ options: o, set }) => (
    <>
      <Slider label="Line width" value={o.width} onChange={(width) => set({ width })} min={10} max={100} step={5} format={(v) => (v < 30 ? "Fine" : v < 65 ? "Medium" : "Broad")} />
      <Slider label="Darkness" value={o.darkness} onChange={(darkness) => set({ darkness })} min={0} max={100} step={5} format={pct} />
      <Toggle label="Coloured pencil" hint="Keep soft colour under the lines" checked={o.colour} onChange={(colour) => set({ colour })} />
    </>
  ),
  apply: ({ edit, side }, o, fx) => edit((d, w, h) => fx.sketch(d, w, h, Math.max(1, (side * o.width) / 4000), o.darkness / 100, o.colour)),
});

/** Comic dots: one dot per grid cell, sized by how dark the cell is, on a rotated screen. */
function drawHalftone(src: HTMLCanvasElement, cells: number, angle: number, ink: string | null, paper: string): HTMLCanvasElement {
  const W = src.width, H = src.height;
  const cell = Math.max(2, Math.max(W, H) / cells);
  const out = document.createElement("canvas");
  out.width = W;
  out.height = H;
  const c = out.getContext("2d")!;
  c.fillStyle = paper;
  c.fillRect(0, 0, W, H);
  const data = src.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, W, H).data;
  const a = (angle * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a);
  const reach = Math.hypot(W, H) / 2 + cell;
  const cx = W / 2, cy = H / 2;
  const sample = (x: number, y: number) => {
    // Average a few points in the cell.
    let r = 0, g = 0, b = 0, n = 0;
    for (const [ox, oy] of [[0, 0], [-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) {
      const sx = Math.round(x + ox * cell), sy = Math.round(y + oy * cell);
      if (sx < 0 || sy < 0 || sx >= W || sy >= H) continue;
      const i = (sy * W + sx) * 4;
      if (data[i + 3] < 30) continue;
      r += data[i]; g += data[i + 1]; b += data[i + 2]; n++;
    }
    return n ? [r / n, g / n, b / n] : null;
  };
  for (let v = -reach; v <= reach; v += cell) {
    for (let u = -reach; u <= reach; u += cell) {
      const x = cx + u * cos - v * sin, y = cy + u * sin + v * cos;
      if (x < -cell || y < -cell || x > W + cell || y > H + cell) continue;
      const rgb = sample(x, y);
      if (!rgb) continue;
      const dark = 1 - (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
      const r = Math.sqrt(dark) * cell * 0.62;
      if (r < 0.3) continue;
      c.fillStyle = ink ?? `rgb(${rgb.map((n) => Math.round(n * 0.85)).join(",")})`;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    }
  }
  return out;
}

const halftoneGenerator = fxTool({
  action: "Make halftone",
  suffix: "halftone",
  format: "png",
  defaults: { cells: 90, angle: 45, mode: "ink" as "ink" | "colour", ink: "#111111", paper: "#ffffff" },
  Options: ({ options: o, set }) => (
    <>
      <Slider label="Dots across" value={o.cells} onChange={(cells) => set({ cells })} min={20} max={240} step={5} format={(v) => `${v} dots`} />
      <Slider label="Screen angle" value={o.angle} onChange={(angle) => set({ angle })} min={0} max={90} step={5} format={(v) => `${v}°`} />
      <Segmented label="Dots" value={o.mode} onChange={(mode) => set({ mode })} options={[{ value: "ink", label: "One ink", hint: "Classic comic or newspaper" }, { value: "colour", label: "Photo colours", hint: "Each dot keeps its colour" }]} />
      {o.mode === "ink" && <ColorField label="Ink" value={o.ink} onChange={(ink) => set({ ink })} />}
      <ColorField label="Paper" value={o.paper} onChange={(paper) => set({ paper })} />
    </>
  ),
  apply: ({ canvas }, o) => drawHalftone(canvas, o.cells, o.angle, o.mode === "ink" ? o.ink : null, o.paper),
});

const pixelArtMaker = fxTool({
  action: "Pixelate",
  suffix: "pixelated",
  format: "png",
  defaults: { blocks: 64, levels: 0 },
  Options: ({ options: o, set }) => (
    <>
      <Slider label="Blocks across" value={o.blocks} onChange={(blocks) => set({ blocks })} min={8} max={256} step={4} format={(v) => `${v} blocks`} />
      <Slider label="Fewer colours" value={o.levels} onChange={(levels) => set({ levels })} min={0} max={8} format={(v) => (v === 0 ? "Off" : `${10 - v} levels per channel`)} />
    </>
  ),
  note: "For blurring only part of a photo, such as a face or a number plate, use Blur image instead.",
  apply: ({ edit }, o, fx) =>
    edit((d, w, h) => {
      fx.pixelate(d, w, h, Math.max(1, Math.max(w, h) / o.blocks));
      if (o.levels) fx.posterize(d, 10 - o.levels);
    }),
});

const colorizeImage = fxTool({
  action: "Colorize",
  suffix: "tinted",
  defaults: { color: "#2f80ed", amount: 80 },
  Options: ({ options: o, set }) => (
    <>
      <ColorField label="Tint colour" value={o.color} onChange={(color) => set({ color })} />
      <Slider label="Strength" value={o.amount} onChange={(amount) => set({ amount })} min={10} max={100} step={5} format={pct} />
    </>
  ),
  apply: ({ edit }, o, fx) => edit((d) => fx.colorize(d, fx.hexToRgb(o.color), o.amount / 100)),
});

const vignetteEffect = fxTool({
  action: "Add vignette",
  suffix: "vignette",
  defaults: { amount: 55, size: 55, light: false, color: "#000000" },
  Options: ({ options: o, set }) => (
    <>
      <Slider label="Strength" value={o.amount} onChange={(amount) => set({ amount })} min={5} max={100} step={5} format={pct} />
      <Slider label="Reach" value={o.size} onChange={(size) => set({ size })} min={10} max={100} step={5} format={(v) => (v < 40 ? "Corners only" : v < 75 ? "Edges" : "Most of the image")} />
      <Toggle label="White vignette" hint="Fade the edges to white, for a soft dreamy look" checked={o.light} onChange={(light) => set({ light })} />
      {!o.light && <ColorField label="Colour" value={o.color} onChange={(color) => set({ color })} />}
    </>
  ),
  apply: ({ edit }, o, fx) => edit((d, w, h) => fx.vignette(d, w, h, (o.light ? -1 : 1) * (o.amount / 100), o.size / 100, fx.hexToRgb(o.color))),
});

const filmGrain = fxTool({
  action: "Add grain",
  suffix: "grain",
  defaults: { amount: 30, colour: false, seed: 7 },
  Options: ({ options: o, set }) => (
    <>
      <Slider label="Amount" value={o.amount} onChange={(amount) => set({ amount })} min={5} max={100} step={5} format={pct} />
      <Toggle label="Colour noise" hint="Speckles of colour, like high-ISO digital, instead of film's grey grain" checked={o.colour} onChange={(colour) => set({ colour })} />
      <button type="button" onClick={() => set({ seed: (o.seed % 997) + 13 })} className="btn btn-secondary btn-sm">
        Shuffle the grain
      </button>
    </>
  ),
  note: "Save as PNG to keep every grain; JPG and WEBP smooth some of it away.",
  apply: ({ edit }, o, fx) => edit((d) => fx.grain(d, o.amount / 100, !o.colour, o.seed)),
});

const sharpenImage = fxTool({
  action: "Sharpen",
  suffix: "sharpened",
  defaults: { amount: 50, passes: 1 },
  Options: ({ options: o, set }) => (
    <>
      <Slider label="Amount" value={o.amount} onChange={(amount) => set({ amount })} min={5} max={100} step={5} format={pct} />
      <Segmented label="Strength" value={o.passes} onChange={(passes) => set({ passes })} options={[{ value: 1, label: "Normal" }, { value: 2, label: "Strong", hint: "For soft or slightly blurry photos" }]} />
    </>
  ),
  note: "Sharpening adds contrast along edges. It can't recover detail that was never captured, so very blurry photos stay blurry.",
  apply: ({ edit }, o, _fx, px) => edit((d, w, h) => {
    for (let k = 0; k < o.passes; k++) px.sharpen(d, w, h, o.amount / 100);
  }),
});

const gammaCorrection = fxTool({
  action: "Apply gamma",
  suffix: "gamma",
  defaults: { gamma: 140 },
  Options: ({ options: o, set }) => (
    <Slider label="Gamma" value={o.gamma} onChange={(gamma) => set({ gamma })} min={30} max={300} step={5} format={(v) => `${(v / 100).toFixed(2)} ${v > 100 ? "(brighter mid-tones)" : v < 100 ? "(darker mid-tones)" : "(unchanged)"}`} />
  ),
  note: "Gamma changes the mid-tones only: pure black and pure white stay where they are, so shadows open up without washing out the sky.",
  apply: ({ edit }, o, fx) => edit((d) => fx.gamma(d, o.gamma / 100)),
});

const hueShiftTool = fxTool({
  action: "Shift hue",
  suffix: "hue",
  defaults: { degrees: 90 },
  Options: ({ options: o, set }) => (
    <>
      <Slider label="Rotate colours" value={o.degrees} onChange={(degrees) => set({ degrees })} min={-180} max={180} step={5} format={(v) => `${v}°`} />
      <div className="h-3 rounded-full" style={{ background: "linear-gradient(90deg, red, yellow, lime, cyan, blue, magenta, red)", filter: `hue-rotate(${o.degrees}deg)` }} aria-hidden="true" />
    </>
  ),
  note: "Same maths as CSS hue-rotate(), so you can match the result on a web page.",
  apply: ({ edit }, o, fx) => edit((d) => fx.hueShift(d, o.degrees)),
});

const solarizeImage = fxTool({
  action: "Solarize",
  suffix: "solarized",
  defaults: { cutoff: 128 },
  Options: ({ options: o, set }) => <Slider label="Invert tones above" value={o.cutoff} onChange={(cutoff) => set({ cutoff })} min={30} max={230} format={(v) => `${v} of 255`} />,
  apply: ({ edit }, o, fx) => edit((d) => fx.solarize(d, o.cutoff)),
});

const imageFilters = fxTool({
  action: "Apply filter",
  suffix: "filtered",
  defaults: { filter: "vivid", amount: 100 },
  Options: ({ options: o, set }) => (
    <>
      <Segmented label="Filter" value={o.filter} onChange={(filter) => set({ filter })} options={FILTERS.filter((f) => f.id !== "none").map((f) => ({ value: f.id, label: f.label }))} />
      <Slider label="Strength" value={o.amount} onChange={(amount) => set({ amount })} min={10} max={100} step={5} format={pct} />
    </>
  ),
  note: "The same looks as the image editor, applied to every photo at once. To fine-tune one photo, open it in the image editor.",
  apply: ({ edit }, o, _fx, px) =>
    edit((d, w, h) => {
      const before = o.amount < 100 ? new Uint8ClampedArray(d) : d;
      px.applyAdjustments(d, w, h, px.NO_ADJUSTMENTS, o.filter);
      mix(before, d, o.amount / 100);
    }),
});

/** Image Effects: 21 effects in one tool, each with one strength slider (0–100). */
const EFFECTS: { id: string; label: string; group: string; run: (c: { canvas: HTMLCanvasElement; edit: Edit; side: number }, s: number, fx: Fx, px: Px) => HTMLCanvasElement | void }[] = [
  { id: "grayscale", label: "Black and white", group: "Colour", run: ({ edit }, s, fx) => edit((d) => fx.grayscale(d, "luma", s)) },
  { id: "sepia", label: "Sepia", group: "Colour", run: ({ edit }, s, fx) => edit((d) => fx.sepia(d, s)) },
  { id: "invert", label: "Invert", group: "Colour", run: ({ edit }, s, fx) => edit((d) => { const b = new Uint8ClampedArray(d); fx.invert(d); mix(b, d, s); }) },
  { id: "duotone", label: "Duotone (purple and pink)", group: "Colour", run: ({ edit }, s, fx) => edit((d) => { const b = new Uint8ClampedArray(d); fx.duotone(d, [27, 20, 100], [255, 110, 199], 1.1); mix(b, d, s); }) },
  { id: "colorize", label: "Blue tint", group: "Colour", run: ({ edit }, s, fx) => edit((d) => fx.colorize(d, [47, 128, 237], s)) },
  { id: "hue", label: "Hue shift", group: "Colour", run: ({ edit }, s, fx) => edit((d) => fx.hueShift(d, s * 180)) },
  { id: "posterize", label: "Posterize", group: "Colour", run: ({ edit }, s, fx) => edit((d) => fx.posterize(d, Math.round(12 - s * 10))) },
  { id: "solarize", label: "Solarize", group: "Colour", run: ({ edit }, s, fx) => edit((d) => fx.solarize(d, Math.round(230 - s * 150))) },
  { id: "gamma", label: "Brighten mid-tones", group: "Light", run: ({ edit }, s, fx) => edit((d) => fx.gamma(d, 1 + s * 1.2)) },
  { id: "vignette", label: "Vignette", group: "Light", run: ({ edit }, s, fx) => edit((d, w, h) => fx.vignette(d, w, h, s, 0.55)) },
  { id: "threshold", label: "Threshold (pure black and white)", group: "Light", run: ({ edit }, s, fx) => edit((d) => fx.threshold(d, Math.round(60 + s * 140))) },
  { id: "blur", label: "Blur", group: "Detail", run: ({ edit, side }, s, _fx, px) => edit((d, w, h) => px.boxBlur(d, w, h, Math.max(1, Math.round(side * 0.02 * s)))) },
  { id: "sharpen", label: "Sharpen", group: "Detail", run: ({ edit }, s, _fx, px) => edit((d, w, h) => px.sharpen(d, w, h, s)) },
  { id: "grain", label: "Film grain", group: "Detail", run: ({ edit }, s, fx) => edit((d) => fx.grain(d, s * 0.6)) },
  { id: "pixelate", label: "Pixelate", group: "Detail", run: ({ edit }, s, fx) => edit((d, w, h) => fx.pixelate(d, w, h, Math.max(2, (Math.max(w, h) / 160) * (0.5 + s * 4)))) },
  { id: "emboss", label: "Emboss", group: "Artistic", run: ({ edit }, s, fx) => edit((d, w, h) => fx.emboss(d, w, h, 0.4 + s * 2)) },
  { id: "edges", label: "Edges (glowing outlines)", group: "Artistic", run: ({ edit }, s, fx) => edit((d, w, h) => fx.edges(d, w, h, false, 1 + s * 4)) },
  { id: "outline", label: "Line drawing", group: "Artistic", run: ({ edit }, s, fx) => edit((d, w, h) => fx.edges(d, w, h, true, 1 + s * 4)) },
  { id: "sketch", label: "Pencil sketch", group: "Artistic", run: ({ edit, side }, s, fx) => edit((d, w, h) => fx.sketch(d, w, h, Math.max(1, side / 160), s * 0.8)) },
  { id: "pencil", label: "Coloured pencil", group: "Artistic", run: ({ edit, side }, s, fx) => edit((d, w, h) => fx.sketch(d, w, h, Math.max(1, side / 160), s * 0.8, true)) },
  { id: "halftone", label: "Halftone dots", group: "Artistic", run: ({ canvas }, s) => drawHalftone(canvas, Math.round(160 - s * 120), 45, "#111111", "#ffffff") },
];

const imageEffects = fxTool({
  action: "Apply effect",
  suffix: "effect",
  defaults: { effect: "duotone", strength: 70 },
  Options: ({ options: o, set }) => (
    <>
      <Select label="Effect" value={o.effect} onChange={(effect) => set({ effect })} options={EFFECTS.map((e) => ({ value: e.id, label: e.label, group: e.group }))} />
      <Slider label="Strength" value={o.strength} onChange={(strength) => set({ strength })} min={5} max={100} step={5} format={pct} />
    </>
  ),
  note: "Each effect also has its own tool with more settings, such as your own duotone colours or halftone dot size.",
  apply: (c, o, fx, px) => (EFFECTS.find((e) => e.id === o.effect) ?? EFFECTS[0]).run(c, o.strength / 100, fx, px),
});

/** How a picture looks to people with colour blindness: one chosen type, or a sheet of all four. */
const visionOptions = (Object.keys(VISION) as VisionType[]).map((v) => ({ value: v, label: VISION[v].label, hint: VISION[v].hint }));

const imageColorBlindness = fxTool({
  action: "Simulate",
  suffix: "vision",
  defaults: { type: "deuteranopia" as VisionType, severity: 100 },
  Options: ({ options: o, set }) => (
    <>
      <Segmented label="Colour vision" value={o.type} onChange={(type) => set({ type })} options={visionOptions} />
      <Slider label="Severity" value={o.severity} onChange={(severity) => set({ severity })} min={10} max={100} step={10} format={(v) => (v === 100 ? "Full (-anopia)" : `${v}%, a weaker form (-anomaly)`)} />
    </>
  ),
  note: "Use it to check charts, maps and buttons: if two things you need to tell apart look the same here, add a label, a pattern or a stronger contrast.",
  apply: ({ edit }, o, fx) => edit((d) => fx.simulateVision(d, o.type, o.severity / 100)),
});

const colorBlindnessSimulator = fxTool({
  action: "Show all four",
  suffix: "colour-vision",
  format: "png",
  defaults: { labels: true },
  Options: ({ options: o, set }) => <Toggle label="Label each view" checked={o.labels} onChange={(labels) => set({ labels })} />,
  note: "Makes one sheet: the original and how it looks with protanopia, deuteranopia, tritanopia and achromatopsia, side by side.",
  apply: ({ canvas }, o, fx) => {
    const W = canvas.width, H = canvas.height;
    const scale = Math.min(1, 1600 / Math.max(W, H));
    const w = Math.round(W * scale), h = Math.round(H * scale);
    const gap = Math.round(Math.max(8, w * 0.02));
    const label = o.labels ? Math.round(Math.max(22, w * 0.06)) : 0;
    const types: (VisionType | null)[] = [null, "protanopia", "deuteranopia", "tritanopia", "achromatopsia"];
    const cols = 3;
    const out = document.createElement("canvas");
    out.width = cols * w + (cols + 1) * gap;
    out.height = 2 * (h + label) + 3 * gap;
    const c = out.getContext("2d", { willReadFrequently: true })!;
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, out.width, out.height);
    types.forEach((t, k) => {
      const x = gap + (k % cols) * (w + gap), y = gap + Math.floor(k / cols) * (h + label + gap);
      c.drawImage(canvas, x, y + label, w, h);
      if (t) {
        const img = c.getImageData(x, y + label, w, h);
        fx.simulateVision(img.data, t);
        c.putImageData(img, x, y + label);
      }
      if (label) {
        c.fillStyle = "#111111";
        c.font = `600 ${Math.round(label * 0.6)}px system-ui, sans-serif`;
        c.textBaseline = "middle";
        c.fillText(t ? VISION[t].label : "Original", x, y + label / 2);
      }
    });
    return out;
  },
});

export const EFFECT_SPECS = {
  "grayscale-image": grayscaleImage,
  "image-filters": imageFilters,
  "image-effects": imageEffects,
  "sepia-filter": sepiaFilter,
  "invert-image": invertImage,
  "duotone-generator": duotoneGenerator,
  "posterize-image": posterizeImage,
  "threshold-image": thresholdImage,
  "emboss-image": embossImage,
  "edge-detection": edgeDetection,
  "photo-to-sketch": photoToSketch,
  "halftone-generator": halftoneGenerator,
  "pixel-art-maker": pixelArtMaker,
  "colorize-image": colorizeImage,
  "vignette-effect": vignetteEffect,
  "film-grain": filmGrain,
  "sharpen-image": sharpenImage,
  "gamma-correction": gammaCorrection,
  "hue-shift": hueShiftTool,
  "solarize-image": solarizeImage,
  "image-color-blindness": imageColorBlindness,
  "color-blindness-simulator": colorBlindnessSimulator,
} as unknown as Record<string, ToolSpec<never>>;


"use client";

/**
 * Image generators: placeholders, backgrounds and wallpapers, mesh gradients,
 * repeating patterns, noise textures and letter or emoji favicons. Each one
 * draws a canvas (downloadable as PNG, JPG or WEBP) and shows the CSS or SVG
 * that makes the same thing on a web page.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Download, Shuffle } from "lucide-react";
import type { ToolDef } from "@/lib/tools/registry";
import { StudioShell, type CodeTab } from "../shells/StudioShell";
import { ColorField, NumberField, Segmented, Select, Slider, TextInput, Toggle } from "../controls";

type Size = { w: number; h: number };

const SIZES: { value: string; label: string; group: string }[] = [
  { value: "1920x1080", label: "1920 × 1080 (Full HD)", group: "Screens" },
  { value: "2560x1440", label: "2560 × 1440 (QHD)", group: "Screens" },
  { value: "3840x2160", label: "3840 × 2160 (4K)", group: "Screens" },
  { value: "2880x1800", label: "2880 × 1800 (MacBook)", group: "Screens" },
  { value: "1170x2532", label: "1170 × 2532 (iPhone)", group: "Phones" },
  { value: "1080x2400", label: "1080 × 2400 (Android)", group: "Phones" },
  { value: "1080x1080", label: "1080 × 1080 (Instagram post)", group: "Social" },
  { value: "1080x1920", label: "1080 × 1920 (Stories, Reels)", group: "Social" },
  { value: "1200x630", label: "1200 × 630 (link preview)", group: "Social" },
  { value: "1500x500", label: "1500 × 500 (X header)", group: "Social" },
  { value: "1920x1080s", label: "Slide 16:9 (1920 × 1080)", group: "Social" },
  { value: "custom", label: "Custom size", group: "Other" },
];

function SizePicker({ preset, w, h, set }: { preset: string; w: number; h: number; set: (p: { preset?: string; w?: number; h?: number }) => void }) {
  return (
    <>
      <Select
        label="Size"
        value={preset}
        onChange={(v) => {
          if (v === "custom") return set({ preset: v });
          const [W, H] = v.replace(/s$/, "").split("x").map(Number);
          set({ preset: v, w: W, h: H });
        }}
        options={SIZES}
      />
      {preset === "custom" && (
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="Width" value={w} onChange={(v) => set({ w: v })} min={1} max={8000} suffix="px" />
          <NumberField label="Height" value={h} onChange={(v) => set({ h: v })} min={1} max={8000} suffix="px" />
        </div>
      )}
    </>
  );
}

const clampSize = ({ w, h }: Size): Size => ({ w: Math.max(1, Math.min(8000, Math.round(w) || 1)), h: Math.max(1, Math.min(8000, Math.round(h) || 1)) });

function canvasOf(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

/** Draw an SVG string into a canvas of size w×h (img-src allows data: URLs). */
async function svgCanvas(svg: string, w: number, h: number): Promise<HTMLCanvasElement> {
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  const c = canvasOf(w, h);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const svgUrl = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(svg).replace(/%20/g, " ").replace(/%3D/g, "=").replace(/%3A/g, ":").replace(/%2F/g, "/").replace(/%22/g, "'")}")`;

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

async function saveCanvas(c: HTMLCanvasElement, name: string, type: "image/png" | "image/jpeg" | "image/webp") {
  let src = c;
  if (type === "image/jpeg") {
    src = canvasOf(c.width, c.height);
    const x = src.getContext("2d")!;
    x.fillStyle = "#ffffff";
    x.fillRect(0, 0, c.width, c.height);
    x.drawImage(c, 0, 0);
  }
  const blob = await new Promise<Blob | null>((r) => src.toBlob(r, type, 0.92));
  if (!blob || blob.type !== type) throw new Error(type === "image/webp" ? "This browser can't save WEBP. Choose PNG." : "This image is too large for the browser to save.");
  download(blob, name);
}

// ─── Generic generator studio ───────────────────────────────────────

interface Gen<O> {
  initial: O;
  Controls: (p: { o: O; set: (p: Partial<O>) => void }) => ReactNode;
  size: (o: O) => Size;
  /** Draw at `scale` of the full size. */
  draw: (o: O, scale: number) => Promise<HTMLCanvasElement> | HTMLCanvasElement;
  code: (o: O) => CodeTab[];
  filename: string;
  /** Extra downloads (SVG, ICO). */
  extra?: (o: O) => { label: string; run: () => Promise<void> | void }[];
  shuffle?: (o: O) => Partial<O>;
}

function GenStudio<O>({ gen }: { gen: Gen<O> }) {
  const [o, setO] = useState<O>(gen.initial);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const view = useRef<HTMLCanvasElement>(null);
  const set = (p: Partial<O>) => setO((cur) => ({ ...cur, ...p }));
  const size = clampSize(gen.size(o));
  const scale = Math.min(1, 720 / Math.max(size.w, size.h));

  useEffect(() => {
    let live = true;
    Promise.resolve(gen.draw(o, scale))
      .then((c) => {
        const t = view.current;
        if (!live || !t) return;
        t.width = c.width;
        t.height = c.height;
        t.getContext("2d")!.drawImage(c, 0, 0);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [o, scale, gen]);

  const run = async (label: string, fn: () => Promise<void> | void) => {
    setBusy(label);
    setErr("");
    try {
      await fn();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy("");
    }
  };
  const save = (type: "image/png" | "image/jpeg" | "image/webp", ext: string) => run(ext, async () => saveCanvas(await gen.draw(o, 1), `${gen.filename}.${ext}`, type));

  return (
    <StudioShell
      controls={
        <>
          {gen.shuffle && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => set(gen.shuffle!(o))}>
              <Shuffle className="h-3.5 w-3.5" aria-hidden="true" /> Shuffle
            </button>
          )}
          <gen.Controls o={o} set={set} />
        </>
      }
      preview={
        <div className="space-y-2">
          <div className="flex justify-center rounded-xl bg-[repeating-conic-gradient(#1a1e27_0%_25%,#12151c_0%_50%)] bg-[length:16px_16px] p-3 ring-1 ring-line">
            <canvas ref={view} className="h-auto max-h-[60vh] max-w-full" role="img" aria-label="Preview" />
          </div>
          <p className="text-center text-[12px] text-fg-muted">
            {size.w} × {size.h} pixels{err && <span className="ml-2 text-red-300">{err}</span>}
          </p>
        </div>
      }
      exports={
        <>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => save("image/png", "png")} disabled={!!busy}>
            <Download className="h-3.5 w-3.5" aria-hidden="true" /> {busy === "png" ? "Saving…" : "PNG"}
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => save("image/jpeg", "jpg")} disabled={!!busy}>
            JPG
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => save("image/webp", "webp")} disabled={!!busy}>
            WEBP
          </button>
          {gen.extra?.(o).map((x) => (
            <button key={x.label} type="button" className="btn btn-secondary btn-sm" onClick={() => run(x.label, x.run)} disabled={!!busy}>
              {busy === x.label ? "Saving…" : x.label}
            </button>
          ))}
        </>
      }
      tabs={gen.code(o)}
    />
  );
}

// ─── Placeholder image ──────────────────────────────────────────────

type PlaceholderOpts = { preset: string; w: number; h: number; bg: string; fg: string; label: string; size: number };

const placeholderSvg = (o: PlaceholderOpts) => {
  const { w, h } = clampSize(o);
  const text = o.label.trim() || `${w} × ${h}`;
  const fs = Math.max(8, Math.round((Math.min(w, h) * o.size) / 100));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" fill="${o.bg}"/><text x="50%" y="50%" fill="${o.fg}" font-family="system-ui, Arial, sans-serif" font-size="${fs}" font-weight="600" text-anchor="middle" dominant-baseline="central">${esc(text)}</text></svg>`;
};

const placeholder: Gen<PlaceholderOpts> = {
  initial: { preset: "custom", w: 800, h: 450, bg: "#cbd5e1", fg: "#475569", label: "", size: 10 },
  filename: "placeholder",
  size: (o) => ({ w: o.w, h: o.h }),
  Controls: ({ o, set }) => (
    <>
      <div className="flex flex-wrap gap-1.5">
        {["300x250", "728x90", "1200x630", "800x450", "600x600", "1920x1080"].map((p) => (
          <button key={p} type="button" onClick={() => { const [w, h] = p.split("x").map(Number); set({ w, h, preset: "custom" }); }} className="rounded-full bg-sunken px-2.5 py-1 font-mono text-[12px] text-fg ring-1 ring-line-strong hover:ring-brand-500">
            {p.replace("x", "×")}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <NumberField label="Width" value={o.w} onChange={(w) => set({ w })} min={1} max={8000} suffix="px" />
        <NumberField label="Height" value={o.h} onChange={(h) => set({ h })} min={1} max={8000} suffix="px" />
      </div>
      <TextInput label="Text" value={o.label} onChange={(label) => set({ label })} placeholder={`${o.w} × ${o.h}`} />
      <Slider label="Text size" value={o.size} onChange={(size) => set({ size })} min={3} max={40} format={(v) => `${v}%`} />
      <ColorField label="Background" value={o.bg} onChange={(bg) => set({ bg })} />
      <ColorField label="Text colour" value={o.fg} onChange={(fg) => set({ fg })} />
    </>
  ),
  draw: (o, scale) => svgCanvas(placeholderSvg(o), clampSize(o).w * scale, clampSize(o).h * scale),
  code: (o) => {
    const svg = placeholderSvg(o);
    return [
      { label: "SVG", code: svg },
      { label: "HTML", code: `<img src="data:image/svg+xml,${encodeURIComponent(svg)}" width="${clampSize(o).w}" height="${clampSize(o).h}" alt="Placeholder">` },
    ];
  },
  extra: (o) => [{ label: "SVG", run: () => download(new Blob([placeholderSvg(o)], { type: "image/svg+xml" }), "placeholder.svg") }],
};

// ─── Gradients and mesh ─────────────────────────────────────────────

type Stop = string;

/** CSS linear-gradient angles: 0deg points up, 90deg to the right. The canvas line matches CSS's length. */
function linear(ctx: CanvasRenderingContext2D, w: number, h: number, angle: number, stops: Stop[]) {
  const a = (angle * Math.PI) / 180;
  const len = Math.abs(w * Math.sin(a)) + Math.abs(h * Math.cos(a));
  const dx = (Math.sin(a) * len) / 2, dy = (-Math.cos(a) * len) / 2;
  const g = ctx.createLinearGradient(w / 2 - dx, h / 2 - dy, w / 2 + dx, h / 2 + dy);
  stops.forEach((c, i) => g.addColorStop(i / Math.max(1, stops.length - 1), c));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function alpha0(hex: string) {
  const n = parseInt(hex.slice(1, 7), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},0)`;
}

interface Blob2 {
  x: number;
  y: number;
  color: string;
}

/** One CSS `radial-gradient(at x% y%, c 0px, transparent 50%)` layer: an ellipse sized to the farthest corner. */
function meshLayer(ctx: CanvasRenderingContext2D, w: number, h: number, b: Blob2, reach: number) {
  const cx = (b.x / 100) * w, cy = (b.y / 100) * h;
  const rx = Math.max(cx, w - cx) * Math.SQRT2, ry = Math.max(cy, h - cy) * Math.SQRT2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx * (reach / 100));
  g.addColorStop(0, b.color);
  g.addColorStop(1, alpha0(b.color));
  ctx.fillStyle = g;
  // The canvas, in this layer's scaled coordinates (y is stretched by rx / ry).
  const k = rx / ry;
  ctx.fillRect(-cx - 1, (-cy - 1) * k, w + 2, (h + 2) * k);
  ctx.restore();
}

const meshCss = (base: string, blobs: Blob2[], reach: number) =>
  `background-color: ${base};\nbackground-image:\n${blobs.map((b) => `  radial-gradient(at ${Math.round(b.x)}% ${Math.round(b.y)}%, ${b.color} 0px, transparent ${reach}%)`).join(",\n")};`;

const PALETTES = [
  ["#ff9a8b", "#ff6a88", "#ff99ac", "#fcd5ce", "#ffe8d6"],
  ["#7f5af0", "#2cb67d", "#72757e", "#16161a", "#94a1b2"],
  ["#00c6ff", "#0072ff", "#8e2de2", "#4a00e0", "#a1c4fd"],
  ["#f6d365", "#fda085", "#fbc2eb", "#a6c1ee", "#84fab0"],
  ["#0f2027", "#203a43", "#2c5364", "#56ab2f", "#a8e063"],
  ["#ffecd2", "#fcb69f", "#ff8177", "#b12a5b", "#cf556c"],
];

function randomBlobs(seed: number, colors: string[]): Blob2[] {
  let s = seed >>> 0;
  const rnd = () => ((s = (Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9) >>> 0) / 4294967296);
  return colors.map((color) => ({ x: Math.round(rnd() * 100), y: Math.round(rnd() * 100), color }));
}

type MeshOpts = { preset: string; w: number; h: number; base: string; colors: string[]; seed: number; reach: number; grain: number };

async function drawMesh(o: MeshOpts, scale: number) {
  const { w, h } = clampSize(o);
  const c = canvasOf(w * scale, h * scale);
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = o.base;
  ctx.fillRect(0, 0, c.width, c.height);
  for (const b of randomBlobs(o.seed, o.colors)) meshLayer(ctx, c.width, c.height, b, o.reach);
  if (o.grain) await addGrain(c, o.grain / 100, true, 11);
  return c;
}

async function addGrain(c: HTMLCanvasElement, amount: number, mono: boolean, seed: number) {
  const { grain } = await import("@/lib/image/effects");
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  const img = ctx.getImageData(0, 0, c.width, c.height);
  grain(img.data, amount, mono, seed);
  ctx.putImageData(img, 0, 0);
}

function ColorList({ colors, set, min = 2, max = 6 }: { colors: string[]; set: (c: string[]) => void; min?: number; max?: number }) {
  return (
    <div className="space-y-2">
      {colors.map((c, i) => (
        <div key={i} className="flex items-end gap-2">
          <div className="flex-1">
            <ColorField label={`Colour ${i + 1}`} value={c} onChange={(v) => set(colors.map((x, j) => (j === i ? v : x)))} />
          </div>
          {colors.length > min && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => set(colors.filter((_, j) => j !== i))} aria-label={`Remove colour ${i + 1}`}>
              Remove
            </button>
          )}
        </div>
      ))}
      {colors.length < max && (
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => set([...colors, colors[colors.length - 1]])}>
          Add colour
        </button>
      )}
    </div>
  );
}

const meshGradient: Gen<MeshOpts> = {
  initial: { preset: "1920x1080", w: 1920, h: 1080, base: "#ffe8d6", colors: PALETTES[0].slice(0, 4), seed: 42, reach: 50, grain: 0 },
  filename: "mesh-gradient",
  size: (o) => ({ w: o.w, h: o.h }),
  shuffle: (o) => {
    const p = PALETTES[(o.seed + 1) % PALETTES.length];
    return { seed: (o.seed * 7 + 13) % 100_000, colors: p.slice(0, o.colors.length), base: p[p.length - 1] };
  },
  Controls: ({ o, set }) => (
    <>
      <div className="flex flex-wrap gap-1.5">
        {PALETTES.map((p, i) => (
          <button key={i} type="button" aria-label={`Palette ${i + 1}`} onClick={() => set({ colors: p.slice(0, o.colors.length), base: p[p.length - 1] })} className="h-7 w-12 rounded-md ring-1 ring-line-strong" style={{ background: `linear-gradient(90deg, ${p.join(", ")})` }} />
        ))}
      </div>
      <ColorField label="Base colour" value={o.base} onChange={(base) => set({ base })} />
      <ColorList colors={o.colors} set={(colors) => set({ colors })} max={7} />
      <Slider label="Blend" value={o.reach} onChange={(reach) => set({ reach })} min={20} max={90} step={5} format={(v) => `${v}%`} />
      <Slider label="Grain" value={o.grain} onChange={(grain) => set({ grain })} min={0} max={40} format={(v) => (v ? `${v}%` : "None")} />
      <SizePicker preset={o.preset} w={o.w} h={o.h} set={set} />
    </>
  ),
  draw: drawMesh,
  code: (o) => [{ label: "CSS", code: meshCss(o.base, randomBlobs(o.seed, o.colors), o.reach) }],
};

type BgKind = "linear" | "radial" | "conic" | "mesh" | "dots" | "grid" | "noise";
type BgOpts = { preset: string; w: number; h: number; kind: BgKind; colors: string[]; angle: number; seed: number; grain: number; spacing: number };

function bgCss(o: BgOpts): string {
  const [a, b] = o.colors;
  const list = o.colors.join(", ");
  switch (o.kind) {
    case "linear":
      return `background: linear-gradient(${o.angle}deg, ${list});`;
    case "radial":
      return `background: radial-gradient(circle at center, ${list});`;
    case "conic":
      return `background: conic-gradient(from ${o.angle}deg at 50% 50%, ${list}, ${o.colors[0]});`;
    case "mesh":
      return meshCss(o.colors[o.colors.length - 1], randomBlobs(o.seed, o.colors.slice(0, -1)), 55);
    case "dots":
      return `background-color: ${a};\nbackground-image: radial-gradient(${b} 1.5px, transparent 1.5px);\nbackground-size: ${o.spacing}px ${o.spacing}px;`;
    case "grid":
      return `background-color: ${a};\nbackground-image:\n  linear-gradient(${b} 1px, transparent 1px),\n  linear-gradient(90deg, ${b} 1px, transparent 1px);\nbackground-size: ${o.spacing}px ${o.spacing}px;`;
    default:
      return `background: linear-gradient(${o.angle}deg, ${list});\n/* Grain is baked into the image; for CSS, layer the Noise texture generator's SVG on top. */`;
  }
}

async function drawBackground(o: BgOpts, scale: number) {
  const { w, h } = clampSize(o);
  const c = canvasOf(w * scale, h * scale);
  const ctx = c.getContext("2d")!;
  const W = c.width, H = c.height;
  const cols = o.colors;
  if (o.kind === "linear" || o.kind === "noise") linear(ctx, W, H, o.angle, cols);
  else if (o.kind === "radial") {
    const r = Math.hypot(W, H) / 2;
    const g = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, r);
    cols.forEach((col, i) => g.addColorStop(i / Math.max(1, cols.length - 1), col));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  } else if (o.kind === "conic") {
    const g = ctx.createConicGradient(((o.angle - 90) * Math.PI) / 180, W / 2, H / 2);
    [...cols, cols[0]].forEach((col, i) => g.addColorStop(i / cols.length, col));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  } else if (o.kind === "mesh") {
    ctx.fillStyle = cols[cols.length - 1];
    ctx.fillRect(0, 0, W, H);
    for (const b of randomBlobs(o.seed, cols.slice(0, -1))) meshLayer(ctx, W, H, b, 55);
  } else {
    ctx.fillStyle = cols[0];
    ctx.fillRect(0, 0, W, H);
    const s = Math.max(2, o.spacing * scale);
    ctx.fillStyle = cols[1];
    ctx.strokeStyle = cols[1];
    if (o.kind === "dots") {
      for (let y = s / 2; y < H + s; y += s) for (let x = s / 2; x < W + s; x += s) {
        ctx.beginPath();
        ctx.arc(x, y, Math.max(0.5, 1.5 * scale), 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      for (let x = 0; x < W; x += s) ctx.fillRect(x, 0, Math.max(1, scale), H);
      for (let y = 0; y < H; y += s) ctx.fillRect(0, y, W, Math.max(1, scale));
    }
  }
  const g = o.kind === "noise" ? Math.max(o.grain, 15) : o.grain;
  if (g) await addGrain(c, g / 100, true, 5);
  return c;
}

const background: Gen<BgOpts> = {
  initial: { preset: "1920x1080", w: 1920, h: 1080, kind: "mesh", colors: ["#7f5af0", "#2cb67d", "#00c6ff", "#16161a"], angle: 135, seed: 7, grain: 0, spacing: 24 },
  filename: "background",
  size: (o) => ({ w: o.w, h: o.h }),
  shuffle: (o) => {
    const p = PALETTES[(o.seed + 2) % PALETTES.length];
    return { seed: (o.seed * 7 + 13) % 100_000, colors: o.kind === "dots" || o.kind === "grid" ? [p[3], p[0]] : p.slice(0, Math.max(2, o.colors.length)), angle: (o.angle + 45) % 360 };
  },
  Controls: ({ o, set }) => (
    <>
      <Select
        label="Style"
        value={o.kind}
        onChange={(kind) => set({ kind, colors: kind === "dots" || kind === "grid" ? ["#0f172a", "#334155"] : o.colors.length < 2 ? ["#7f5af0", "#2cb67d"] : o.colors })}
        options={[
          { value: "mesh", label: "Mesh gradient" },
          { value: "linear", label: "Linear gradient" },
          { value: "radial", label: "Radial gradient" },
          { value: "conic", label: "Conic gradient" },
          { value: "noise", label: "Grainy gradient" },
          { value: "dots", label: "Dot grid" },
          { value: "grid", label: "Graph paper grid" },
        ]}
      />
      {o.kind === "dots" || o.kind === "grid" ? (
        <>
          <ColorField label="Background" value={o.colors[0]} onChange={(v) => set({ colors: [v, o.colors[1]] })} />
          <ColorField label={o.kind === "dots" ? "Dots" : "Lines"} value={o.colors[1]} onChange={(v) => set({ colors: [o.colors[0], v] })} />
          <Slider label="Spacing" value={o.spacing} onChange={(spacing) => set({ spacing })} min={8} max={120} format={(v) => `${v} px`} />
        </>
      ) : (
        <>
          <ColorList colors={o.colors} set={(colors) => set({ colors })} />
          {(o.kind === "linear" || o.kind === "conic" || o.kind === "noise") && <Slider label="Angle" value={o.angle} onChange={(angle) => set({ angle })} min={0} max={360} step={5} format={(v) => `${v}°`} />}
          {o.kind === "mesh" && <p className="text-[12px] text-fg-muted">The last colour is the base; the others are soft blobs. Shuffle moves them.</p>}
        </>
      )}
      <Slider label="Grain" value={o.grain} onChange={(grain) => set({ grain })} min={0} max={40} format={(v) => (v ? `${v}%` : "None")} />
      <SizePicker preset={o.preset} w={o.w} h={o.h} set={set} />
    </>
  ),
  draw: drawBackground,
  code: (o) => [{ label: "CSS", code: bgCss(o) }],
};

// ─── Patterns ───────────────────────────────────────────────────────

type PatternKind = "dots" | "grid" | "stripes" | "checks" | "waves" | "zigzag" | "triangles" | "plus" | "diamonds";
type PatternOpts = { preset: string; w: number; h: number; kind: PatternKind; fg: string; bg: string; size: number; stroke: number };

/** One repeating SVG tile of `s` pixels. */
function patternTile(o: PatternOpts): string {
  const s = Math.max(4, Math.round(o.size));
  const t = Math.max(0.5, o.stroke);
  const fg = o.fg;
  const body: Record<PatternKind, string> = {
    dots: `<circle cx="${s / 2}" cy="${s / 2}" r="${(s * t) / 20}" fill="${fg}"/>`,
    grid: `<path d="M ${s} 0 L 0 0 0 ${s}" fill="none" stroke="${fg}" stroke-width="${t}"/>`,
    stripes: `<path d="M -1 1 L 1 -1 M 0 ${s} L ${s} 0 M ${s - 1} ${s + 1} L ${s + 1} ${s - 1}" stroke="${fg}" stroke-width="${t * 2}"/>`,
    checks: `<rect width="${s / 2}" height="${s / 2}" fill="${fg}"/><rect x="${s / 2}" y="${s / 2}" width="${s / 2}" height="${s / 2}" fill="${fg}"/>`,
    waves: `<path d="M 0 ${s / 2} Q ${s / 4} ${s / 4} ${s / 2} ${s / 2} T ${s} ${s / 2}" fill="none" stroke="${fg}" stroke-width="${t}"/>`,
    zigzag: `<path d="M 0 ${s * 0.65} L ${s / 2} ${s * 0.35} L ${s} ${s * 0.65}" fill="none" stroke="${fg}" stroke-width="${t}" stroke-linejoin="miter"/>`,
    triangles: `<path d="M 0 ${s} L ${s / 2} 0 L ${s} ${s} Z" fill="${fg}"/>`,
    plus: `<path d="M ${s / 2} ${s * 0.3} V ${s * 0.7} M ${s * 0.3} ${s / 2} H ${s * 0.7}" stroke="${fg}" stroke-width="${t}" stroke-linecap="round"/>`,
    diamonds: `<path d="M ${s / 2} 0 L ${s} ${s / 2} L ${s / 2} ${s} L 0 ${s / 2} Z" fill="none" stroke="${fg}" stroke-width="${t}"/>`,
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}"><rect width="${s}" height="${s}" fill="${o.bg}"/>${body[o.kind]}</svg>`;
}

async function drawPattern(o: PatternOpts, scale: number) {
  const { w, h } = clampSize(o);
  const tileSize = Math.max(4, Math.round(o.size));
  const tile = await svgCanvas(patternTile(o), tileSize * scale, tileSize * scale);
  const c = canvasOf(w * scale, h * scale);
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = ctx.createPattern(tile, "repeat")!;
  ctx.fillRect(0, 0, c.width, c.height);
  return c;
}

const pattern: Gen<PatternOpts> = {
  initial: { preset: "1920x1080", w: 1920, h: 1080, kind: "dots", fg: "#6366f1", bg: "#eef2ff", size: 32, stroke: 2 },
  filename: "pattern",
  size: (o) => ({ w: o.w, h: o.h }),
  Controls: ({ o, set }) => (
    <>
      <Select
        label="Pattern"
        value={o.kind}
        onChange={(kind) => set({ kind })}
        options={[
          { value: "dots", label: "Polka dots" },
          { value: "grid", label: "Grid" },
          { value: "stripes", label: "Diagonal stripes" },
          { value: "checks", label: "Checkerboard" },
          { value: "waves", label: "Waves" },
          { value: "zigzag", label: "Zigzag" },
          { value: "triangles", label: "Triangles" },
          { value: "plus", label: "Plus signs" },
          { value: "diamonds", label: "Diamonds" },
        ]}
      />
      <ColorField label="Pattern colour" value={o.fg} onChange={(fg) => set({ fg })} />
      <ColorField label="Background" value={o.bg} onChange={(bg) => set({ bg })} />
      <Slider label="Tile size" value={o.size} onChange={(size) => set({ size })} min={8} max={160} format={(v) => `${v} px`} />
      {o.kind !== "checks" && o.kind !== "triangles" && <Slider label={o.kind === "dots" ? "Dot size" : "Line width"} value={o.stroke} onChange={(stroke) => set({ stroke })} min={0.5} max={8} step={0.5} format={(v) => `${v}`} />}
      <SizePicker preset={o.preset} w={o.w} h={o.h} set={set} />
    </>
  ),
  draw: drawPattern,
  code: (o) => {
    const svg = patternTile(o);
    return [
      { label: "CSS", code: `background-color: ${o.bg};\nbackground-image: ${svgUrl(svg)};\nbackground-size: ${Math.round(o.size)}px ${Math.round(o.size)}px;` },
      { label: "SVG tile", code: svg },
    ];
  },
  extra: (o) => [{ label: "SVG tile", run: () => download(new Blob([patternTile(o)], { type: "image/svg+xml" }), "pattern-tile.svg") }],
};

// ─── Noise ──────────────────────────────────────────────────────────

type NoiseOpts = { preset: string; w: number; h: number; base: string; amount: number; colour: boolean; transparent: boolean; seed: number; frequency: number };

async function drawNoise(o: NoiseOpts, scale: number) {
  const { w, h } = clampSize(o);
  const c = canvasOf(w * scale, h * scale);
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  const { mulberry32 } = await import("@/lib/image/effects");
  const img = ctx.createImageData(c.width, c.height);
  const rnd = mulberry32(o.seed);
  const base = parseInt(o.base.slice(1, 7), 16);
  const br = (base >> 16) & 255, bg = (base >> 8) & 255, bb = base & 255;
  const k = (o.amount / 100) * 255;
  for (let i = 0; i < img.data.length; i += 4) {
    if (o.transparent) {
      const v = rnd() > 0.5 ? 255 : 0;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = rnd() * k;
    } else if (o.colour) {
      img.data[i] = br + (rnd() - 0.5) * k;
      img.data[i + 1] = bg + (rnd() - 0.5) * k;
      img.data[i + 2] = bb + (rnd() - 0.5) * k;
      img.data[i + 3] = 255;
    } else {
      const n = (rnd() - 0.5) * k;
      img.data[i] = br + n;
      img.data[i + 1] = bg + n;
      img.data[i + 2] = bb + n;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

const noiseSvg = (o: NoiseOpts) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="${(o.frequency / 100).toFixed(2)}" numOctaves="3" stitchTiles="stitch"/><feColorMatrix type="saturate" values="${o.colour ? 1 : 0}"/></filter><rect width="100%" height="100%" filter="url(#n)" opacity="${(o.amount / 100).toFixed(2)}"/></svg>`;

const noise: Gen<NoiseOpts> = {
  initial: { preset: "custom", w: 512, h: 512, base: "#808080", amount: 40, colour: false, transparent: false, seed: 1, frequency: 80 },
  filename: "noise",
  size: (o) => ({ w: o.w, h: o.h }),
  shuffle: (o) => ({ seed: (o.seed * 31 + 7) % 100_000 }),
  Controls: ({ o, set }) => (
    <>
      <Toggle label="Transparent overlay" hint="Black and white specks on transparency, to lay over designs" checked={o.transparent} onChange={(transparent) => set({ transparent })} />
      {!o.transparent && <ColorField label="Base colour" value={o.base} onChange={(base) => set({ base })} />}
      <Slider label="Strength" value={o.amount} onChange={(amount) => set({ amount })} min={5} max={100} step={5} format={(v) => `${v}%`} />
      {!o.transparent && <Toggle label="Colour noise" checked={o.colour} onChange={(colour) => set({ colour })} />}
      <Slider label="CSS noise frequency" value={o.frequency} onChange={(frequency) => set({ frequency })} min={20} max={200} step={5} format={(v) => (v / 100).toFixed(2)} />
      <SizePicker preset={o.preset} w={o.w} h={o.h} set={set} />
      <p className="text-[12px] text-fg-muted">The PNG is random per pixel, so it tiles seamlessly. The CSS tab is a lightweight SVG noise filter for web pages.</p>
    </>
  ),
  draw: drawNoise,
  code: (o) => [
    { label: "CSS", code: `.grainy {\n  background-color: ${o.base};\n  background-image: ${svgUrl(noiseSvg(o))};\n}` },
    { label: "SVG", code: noiseSvg(o) },
  ],
};

// ─── Letter or emoji favicon ────────────────────────────────────────

type FavOpts = { text: string; bg: string; fg: string; shape: "square" | "rounded" | "circle"; weight: 400 | 700 | 900; font: "sans" | "serif" | "mono"; size: number };
const FAV_FONTS = { sans: "system-ui, -apple-system, 'Segoe UI', Arial, sans-serif", serif: "Georgia, 'Times New Roman', serif", mono: "ui-monospace, Menlo, Consolas, monospace" };

const favSvg = (o: FavOpts) => {
  const r = o.shape === "circle" ? 50 : o.shape === "rounded" ? 22 : 0;
  const fs = Math.round(o.size * (([...o.text].length > 2 ? 0.45 : [...o.text].length === 2 ? 0.6 : 0.78)));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="${r}" fill="${o.bg}"/><text x="50" y="50" dy=".35em" text-anchor="middle" font-family="${FAV_FONTS[o.font].replace(/'/g, "")}" font-weight="${o.weight}" font-size="${fs}" fill="${o.fg}">${esc(o.text)}</text></svg>`;
};

function drawFav(o: FavOpts, px: number): HTMLCanvasElement {
  const c = canvasOf(px, px);
  const ctx = c.getContext("2d")!;
  const r = o.shape === "circle" ? px / 2 : o.shape === "rounded" ? px * 0.22 : 0;
  ctx.beginPath();
  ctx.roundRect(0, 0, px, px, r);
  ctx.fillStyle = o.bg;
  ctx.fill();
  const n = [...o.text].length;
  const fs = (px * o.size * (n > 2 ? 0.45 : n === 2 ? 0.6 : 0.78)) / 100;
  ctx.font = `${o.weight} ${fs}px ${FAV_FONTS[o.font]}`;
  ctx.fillStyle = o.fg;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const m = ctx.measureText(o.text);
  // Centre on the glyph box, not the baseline, so letters and emoji sit in the middle.
  const dy = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
  ctx.textBaseline = "alphabetic";
  ctx.fillText(o.text, px / 2, px / 2 + dy, px * 0.92);
  return c;
}

const pngBytes = async (c: HTMLCanvasElement) => new Uint8Array(await (await new Promise<Blob>((r) => c.toBlob((b) => r(b!), "image/png"))).arrayBuffer());

const textFavicon: Gen<FavOpts> = {
  initial: { text: "F", bg: "#5b5bf7", fg: "#ffffff", shape: "rounded", weight: 700, font: "sans", size: 100 },
  filename: "favicon",
  size: () => ({ w: 512, h: 512 }),
  Controls: ({ o, set }) => (
    <>
      <TextInput label="Letter, initials or emoji" value={o.text} onChange={(text) => set({ text: [...text].slice(0, 3).join("") })} placeholder="F" />
      <div className="flex flex-wrap gap-1.5">
        {["🚀", "⚡", "🔥", "🌱", "💡", "🎯", "📦", "🐙"].map((e) => (
          <button key={e} type="button" onClick={() => set({ text: e })} className="h-9 w-9 rounded-lg bg-sunken text-[18px] ring-1 ring-line-strong hover:ring-brand-500" aria-label={`Use ${e}`}>
            {e}
          </button>
        ))}
      </div>
      <Segmented label="Shape" value={o.shape} onChange={(shape) => set({ shape })} options={[{ value: "square", label: "Square" }, { value: "rounded", label: "Rounded" }, { value: "circle", label: "Circle" }]} />
      <ColorField label="Background" value={o.bg} onChange={(bg) => set({ bg })} />
      <ColorField label="Text colour" value={o.fg} onChange={(fg) => set({ fg })} />
      <Segmented label="Font" value={o.font} onChange={(font) => set({ font })} options={[{ value: "sans", label: "Sans" }, { value: "serif", label: "Serif" }, { value: "mono", label: "Mono" }]} />
      <Segmented label="Weight" value={o.weight} onChange={(weight) => set({ weight })} options={[{ value: 400, label: "Regular" }, { value: 700, label: "Bold" }, { value: 900, label: "Black" }]} />
      <Slider label="Size" value={o.size} onChange={(size) => set({ size })} min={50} max={130} step={5} format={(v) => `${v}%`} />
      <div className="flex items-end gap-3 rounded-lg bg-sunken p-3 ring-1 ring-line">
        {[16, 32, 48].map((s) => (
          <FavThumb key={s} o={o} size={s} />
        ))}
        <span className="text-[12px] text-fg-muted">Real sizes in a browser tab</span>
      </div>
    </>
  ),
  draw: (o, scale) => drawFav(o, 512 * scale),
  code: (o) => [
    { label: "SVG favicon", code: favSvg(o) },
    { label: "HTML", code: `<link rel="icon" href="/favicon.ico" sizes="48x48">\n<link rel="icon" href="/favicon.svg" type="image/svg+xml">\n<link rel="apple-touch-icon" href="/apple-touch-icon.png">` },
  ],
  extra: (o) => [
    {
      label: "favicon.ico",
      run: async () => {
        const { buildIco } = await import("@/lib/image/ico");
        const ico = buildIco(await Promise.all([16, 32, 48].map(async (size) => ({ size, png: await pngBytes(drawFav(o, size)) }))));
        download(new Blob([ico as BlobPart], { type: "image/x-icon" }), "favicon.ico");
      },
    },
    { label: "SVG", run: () => download(new Blob([favSvg(o)], { type: "image/svg+xml" }), "favicon.svg") },
    { label: "Apple 180", run: async () => saveCanvas(drawFav({ ...o, shape: "square" }, 180), "apple-touch-icon.png", "image/png") },
  ],
};

function FavThumb({ o, size }: { o: FavOpts; size: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const t = ref.current;
    if (!t) return;
    const c = drawFav(o, size);
    t.width = size;
    t.height = size;
    t.getContext("2d")!.drawImage(c, 0, 0);
  }, [o, size]);
  return <canvas ref={ref} style={{ width: size, height: size }} aria-hidden="true" />;
}

const GENS: Record<string, Gen<never>> = {
  "placeholder-image": placeholder as unknown as Gen<never>,
  "background-generator": background as unknown as Gen<never>,
  "mesh-gradient-generator": meshGradient as unknown as Gen<never>,
  "pattern-generator": pattern as unknown as Gen<never>,
  "noise-texture-generator": noise as unknown as Gen<never>,
  "text-favicon": textFavicon as unknown as Gen<never>,
};

export default function TextureTools({ tool }: { tool: ToolDef }) {
  const gen = useMemo(() => GENS[tool.slug], [tool.slug]);
  return gen ? <GenStudio gen={gen} /> : null;
}

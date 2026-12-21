"use client";

/**
 * Phase 4 batch image tools: format presets, rotate / flip / crop to a ratio,
 * borders and shapes, one-click web optimisation, metadata removal without
 * re-encoding, and colour keying (green screens, signatures).
 */
import type { ReactNode } from "react";
import { FORMAT_INFO, formatFor, outputName, type Format } from "@/lib/image/encode";
import type { Decoded } from "@/lib/image/canvas";
import { formatBytes } from "@/lib/tools/files";
import type { LoadedFile, ToolSpec } from "./ToolRunner";
import { ColorField, NumberField, Segmented, Select, Slider, Toggle } from "./controls";
import { FORMAT_OPTIONS, eachImage } from "./imageSpecs";

type OutFormat = "keep" | Format;
const canvasLib = () => import("@/lib/image/canvas");
const Note = ({ children }: { children: ReactNode }) => <p className="text-[12px] leading-relaxed text-fg-muted">{children}</p>;
const pct = (v: number) => `${v}%`;
const resolve = (f: LoadedFile, o: OutFormat): Format => (o === "keep" ? formatFor(f.type) : o);

// ─── Format presets ─────────────────────────────────────────────────

type ConvertOpts = { quality: number; background: string };

/** A converter with the target fixed, e.g. PNG to WebP. */
const convertTo = (format: Format, from: string, note?: string): ToolSpec<ConvertOpts> => ({
  action: `Convert to ${FORMAT_INFO[format].label}`,
  defaults: { quality: format === "webp" ? 82 : 92, background: "#ffffff" },
  Options: ({ options: o, set }) => (
    <>
      {FORMAT_INFO[format].lossy && <Slider label="Quality" value={o.quality} onChange={(quality) => set({ quality })} min={40} max={100} format={pct} />}
      {format === "jpeg" && <ColorField label="Fill transparent areas with" value={o.background} onChange={(background) => set({ background })} />}
      <Note>{note ?? (format === "png" ? `PNG keeps every pixel of your ${from} exactly (lossless), and keeps transparency.` : `Converts ${from} images on your device. Nothing is uploaded.`)}</Note>
    </>
  ),
  run: async (files, o, progress) => {
    const { render, exportCanvas, EMPTY_EDIT } = await canvasLib();
    return eachImage(files, progress, async (img, f) => exportCanvas(render(img, EMPTY_EDIT), outputName(f.name, format), { format, quality: o.quality / 100, background: o.background }));
  },
});

type SvgOpts = { width: number; scale: "width" | "2x" | "4x"; background: string; transparent: boolean };

const svgToPng: ToolSpec<SvgOpts> = {
  action: "Convert to PNG",
  defaults: { width: 1024, scale: "width", background: "#ffffff", transparent: true },
  Options: ({ options: o, set }) => (
    <>
      <Segmented label="Size" value={o.scale} onChange={(scale) => set({ scale })} options={[{ value: "width", label: "Exact width" }, { value: "2x", label: "2× its size", hint: "Retina" }, { value: "4x", label: "4× its size" }]} />
      {o.scale === "width" && <NumberField label="Width" value={o.width} onChange={(width) => set({ width })} min={16} max={8192} suffix="px" />}
      <Toggle label="Transparent background" checked={o.transparent} onChange={(transparent) => set({ transparent })} />
      {!o.transparent && <ColorField label="Background" value={o.background} onChange={(background) => set({ background })} />}
      <Note>SVG is drawn fresh at the size you choose, so the PNG is sharp at any size. Fonts the SVG links to online aren&apos;t loaded.</Note>
    </>
  ),
  validate: (_f, o) => (o.scale === "width" && !(o.width >= 16 && o.width <= 8192) ? "Choose a width between 16 and 8192 pixels." : null),
  run: async (files, o, progress) => {
    const { newCanvas, exportCanvas } = await canvasLib();
    return eachImage(files, progress, async (img, f) => {
      const k = o.scale === "2x" ? 2 : o.scale === "4x" ? 4 : o.width / img.width;
      const c = newCanvas(img.width * k, img.height * k);
      const ctx = c.getContext("2d")!;
      if (!o.transparent) {
        ctx.fillStyle = o.background;
        ctx.fillRect(0, 0, c.width, c.height);
      }
      ctx.drawImage(img.source, 0, 0, c.width, c.height);
      return exportCanvas(c, outputName(f.name, "png"), { format: "png", quality: 1 });
    });
  },
};

// ─── Image to Base64 (text result) ──────────────────────────────────

type B64Opts = { output: "uri" | "css" | "html" | "markdown" | "raw" };

function base64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

const imageToBase64: ToolSpec<B64Opts> = {
  action: "Encode",
  defaults: { output: "uri" },
  Options: ({ options: o, set, files }) => (
    <>
      <Segmented
        label="Output"
        value={o.output}
        onChange={(output) => set({ output })}
        options={[
          { value: "uri", label: "Data URI", hint: "data:image/…;base64," },
          { value: "html", label: "HTML <img>" },
          { value: "css", label: "CSS background" },
          { value: "markdown", label: "Markdown" },
          { value: "raw", label: "Base64 only" },
        ]}
      />
      {files.some((f) => f.bytes.length > 100_000) && <Note>Base64 is about a third larger than the file. Inlining images over 10 to 20 KB usually slows a page down; link to the file instead.</Note>}
    </>
  ),
  run: async (files, o) => {
    const parts = files.map((f) => {
      const b64 = base64(f.bytes);
      const uri = `data:${f.type || "image/png"};base64,${b64}`;
      const alt = f.name.replace(/\.[^.]+$/, "").replace(/"/g, "");
      const text: Record<B64Opts["output"], string> = {
        uri,
        raw: b64,
        html: `<img src="${uri}" alt="${alt}"${f.width ? ` width="${f.width}" height="${f.height}"` : ""}>`,
        css: `.image {\n  background-image: url("${uri}");\n}`,
        markdown: `![${alt}](${uri})`,
      };
      return { name: f.name, code: text[o.output], size: b64.length };
    });
    const content = parts.map((p) => (parts.length > 1 ? `${o.output === "css" ? `/* ${p.name} */` : `${p.name}:`}\n${p.code}` : p.code)).join("\n\n");
    const ext = o.output === "css" ? "css" : o.output === "html" ? "html" : "txt";
    return { files: [], summary: <>{parts.map((p) => `${p.name}: ${formatBytes(p.size)} of Base64`).join(" · ")}</>, text: { content, filename: `base64.${ext}` } };
  },
};

// ─── Optimise for the web ───────────────────────────────────────────

type OptimizeOpts = { maxSide: number; quality: number; format: "webp" | "jpeg" };

const imageOptimizer: ToolSpec<OptimizeOpts> = {
  action: "Optimize",
  defaults: { maxSide: 2560, quality: 80, format: "webp" },
  Options: ({ options: o, set }) => (
    <>
      <Segmented label="Save as" value={o.format} onChange={(format) => set({ format })} options={[{ value: "webp", label: "WEBP", hint: "Smallest, every modern browser" }, { value: "jpeg", label: "JPG", hint: "Works everywhere" }]} />
      <Select
        label="Largest side"
        value={String(o.maxSide)}
        onChange={(v) => set({ maxSide: Number(v) })}
        options={[
          { value: "0", label: "Keep the original size" },
          { value: "3840", label: "3840 px (4K screens)" },
          { value: "2560", label: "2560 px (recommended for full-width images)" },
          { value: "1920", label: "1920 px (Full HD)" },
          { value: "1280", label: "1280 px (blog and article images)" },
          { value: "800", label: "800 px (thumbnails and cards)" },
        ]}
      />
      <Slider label="Quality" value={o.quality} onChange={(quality) => set({ quality })} min={50} max={95} format={(v) => `${v}%${v === 80 ? " (recommended)" : ""}`} />
      <Note>If a result would be bigger than the original, the original is kept.</Note>
    </>
  ),
  run: async (files, o, progress) => {
    const { render, exportCanvas, EMPTY_EDIT } = await canvasLib();
    return eachImage(files, progress, async (img, f) => {
      const big = Math.max(img.width, img.height);
      const k = o.maxSide && big > o.maxSide ? o.maxSide / big : 1;
      const canvas = render(img, EMPTY_EDIT, k < 1 ? { size: { width: Math.round(img.width * k), height: Math.round(img.height * k) } } : {});
      const r = await exportCanvas(canvas, outputName(f.name, o.format, "optimized"), { format: o.format, quality: o.quality / 100 });
      if (k === 1 && r.bytes.length >= f.bytes.length) return { ...r, bytes: f.bytes, type: f.type, name: f.name, note: "Already well optimised, so the original was kept." };
      return r;
    });
  },
};

// ─── Rotate, flip, crop ─────────────────────────────────────────────

const RATIOS = [
  { value: "none", label: "No crop" },
  { value: "1:1", label: "1:1 square (Instagram, avatars)" },
  { value: "4:5", label: "4:5 portrait (Instagram feed)" },
  { value: "3:2", label: "3:2 (camera prints)" },
  { value: "4:3", label: "4:3 (slides, tablets)" },
  { value: "16:9", label: "16:9 (YouTube, widescreen)" },
  { value: "9:16", label: "9:16 (Stories, Reels, Shorts)" },
  { value: "2:3", label: "2:3 (Pinterest, posters)" },
  { value: "1.91:1", label: "1.91:1 (link previews)" },
  { value: "3:1", label: "3:1 (Twitter / X header)" },
];
const ratioValue = (r: string) => {
  const [a, b] = r.split(":").map(Number);
  return a && b ? a / b : 0;
};

type Anchor = "center" | "top" | "bottom" | "left" | "right";
type TransformOpts = { turn: 0 | 1 | 2 | 3; flipH: boolean; flipV: boolean; ratio: string; anchor: Anchor; format: OutFormat };

async function transformCanvas(img: Decoded, o: Pick<TransformOpts, "turn" | "flipH" | "flipV" | "ratio" | "anchor">) {
  const { render, EMPTY_EDIT, NO_TRANSFORM, editedSize } = await canvasLib();
  const { centeredCrop } = await import("@/lib/image/geometry");
  const t = { ...NO_TRANSFORM, quarter: o.turn, flipH: o.flipH, flipV: o.flipV };
  const ratio = ratioValue(o.ratio);
  let crop = null;
  if (ratio) {
    const size = editedSize(img, t);
    const r = centeredCrop(size, ratio, 1);
    if (o.anchor === "top") r.y = 0;
    if (o.anchor === "bottom") r.y = 1 - r.h;
    if (o.anchor === "left") r.x = 0;
    if (o.anchor === "right") r.x = 1 - r.w;
    crop = r;
  }
  return render(img, { ...EMPTY_EDIT, transform: { ...t, crop } });
}

const TurnPicker = ({ value, onChange }: { value: TransformOpts["turn"]; onChange: (v: TransformOpts["turn"]) => void }) => (
  <Segmented label="Rotate" value={value} onChange={onChange} options={[{ value: 0, label: "None" }, { value: 1, label: "90° right" }, { value: 2, label: "180°" }, { value: 3, label: "90° left" }]} />
);
const AnchorPicker = ({ value, onChange }: { value: Anchor; onChange: (v: Anchor) => void }) => (
  <Segmented label="Keep" value={value} onChange={onChange} options={[{ value: "center", label: "Centre" }, { value: "top", label: "Top" }, { value: "bottom", label: "Bottom" }, { value: "left", label: "Left" }, { value: "right", label: "Right" }]} />
);

const transformRun = (suffix: string): ToolSpec<TransformOpts>["run"] => async (files, o, progress) => {
  const { exportCanvas } = await canvasLib();
  return eachImage(files, progress, async (img, f) => {
    const format = resolve(f, o.format);
    return exportCanvas(await transformCanvas(img, o), outputName(f.name, format, suffix), { format, quality: 0.92 });
  });
};

const TRANSFORM_DEFAULTS: TransformOpts = { turn: 0, flipH: false, flipV: false, ratio: "none", anchor: "center", format: "keep" };

const imageTransform: ToolSpec<TransformOpts> = {
  action: "Apply to all",
  defaults: TRANSFORM_DEFAULTS,
  Options: ({ options: o, set }) => (
    <>
      <TurnPicker value={o.turn} onChange={(turn) => set({ turn })} />
      <Toggle label="Flip left to right (mirror)" checked={o.flipH} onChange={(flipH) => set({ flipH })} />
      <Toggle label="Flip upside down" checked={o.flipV} onChange={(flipV) => set({ flipV })} />
      <Select label="Crop to" value={o.ratio} onChange={(ratio) => set({ ratio })} options={RATIOS} />
      {o.ratio !== "none" && <AnchorPicker value={o.anchor} onChange={(anchor) => set({ anchor })} />}
      <Segmented label="Save as" value={o.format} onChange={(format) => set({ format })} options={FORMAT_OPTIONS()} />
    </>
  ),
  validate: (_f, o) => (!o.turn && !o.flipH && !o.flipV && o.ratio === "none" ? "Choose a rotation, a flip or a crop first." : null),
  run: transformRun("edited"),
};

type FlipOpts = { direction: "h" | "v" | "both"; format: OutFormat };
const imageFlip: ToolSpec<FlipOpts> = {
  action: "Flip",
  defaults: { direction: "h", format: "keep" },
  Options: ({ options: o, set }) => (
    <>
      <Segmented label="Flip" value={o.direction} onChange={(direction) => set({ direction })} options={[{ value: "h", label: "Horizontal", hint: "Mirror left to right (selfies)" }, { value: "v", label: "Vertical", hint: "Upside down" }, { value: "both", label: "Both" }]} />
      <Segmented label="Save as" value={o.format} onChange={(format) => set({ format })} options={FORMAT_OPTIONS()} />
    </>
  ),
  run: (files, o, progress) => transformRun("flipped")(files, { ...TRANSFORM_DEFAULTS, format: o.format, flipH: o.direction !== "v", flipV: o.direction !== "h" }, progress),
};

const batchRotate: ToolSpec<TransformOpts> = {
  action: "Rotate all",
  defaults: { ...TRANSFORM_DEFAULTS, turn: 1 },
  Options: ({ options: o, set }) => (
    <>
      <TurnPicker value={o.turn} onChange={(turn) => set({ turn })} />
      <Toggle label="Also mirror left to right" checked={o.flipH} onChange={(flipH) => set({ flipH })} />
      <Segmented label="Save as" value={o.format} onChange={(format) => set({ format })} options={FORMAT_OPTIONS()} />
      <Note>Photos are first turned the way the camera recorded (EXIF orientation), so the rotation is applied to what you see.</Note>
    </>
  ),
  validate: (_f, o) => (!o.turn && !o.flipH ? "Choose a rotation." : null),
  run: transformRun("rotated"),
};

const batchCrop: ToolSpec<TransformOpts> = {
  action: "Crop all",
  defaults: { ...TRANSFORM_DEFAULTS, ratio: "1:1" },
  Options: ({ options: o, set }) => (
    <>
      <Select label="Aspect ratio" value={o.ratio} onChange={(ratio) => set({ ratio })} options={RATIOS.filter((r) => r.value !== "none")} />
      <AnchorPicker value={o.anchor} onChange={(anchor) => set({ anchor })} />
      <Segmented label="Save as" value={o.format} onChange={(format) => set({ format })} options={FORMAT_OPTIONS()} />
      <Note>Each image is cropped as little as possible to reach the ratio. To choose the crop by hand, use Crop image.</Note>
    </>
  ),
  run: transformRun("cropped"),
};

// ─── Borders and shapes ─────────────────────────────────────────────

type BorderOpts = { border: number; color: string; padding: number; background: string; radius: number; shadow: boolean; format: "png" | "jpeg" };

const imageBorder: ToolSpec<BorderOpts> = {
  action: "Add border",
  defaults: { border: 3, color: "#ffffff", padding: 0, background: "#f1f2f6", radius: 0, shadow: false, format: "png" },
  Options: ({ options: o, set }) => (
    <>
      <Slider label="Border width" value={o.border} onChange={(border) => set({ border })} min={0} max={20} step={0.5} format={(v) => `${v}% of the shorter side`} />
      <ColorField label="Border colour" value={o.color} onChange={(color) => set({ color })} />
      <Slider label="Corner radius" value={o.radius} onChange={(radius) => set({ radius })} min={0} max={30} format={pct} />
      <Slider label="Outer space" value={o.padding} onChange={(padding) => set({ padding })} min={0} max={25} format={(v) => (v ? `${v}%` : "None")} />
      {(o.padding > 0 || o.radius > 0 || o.shadow) && <ColorField label="Background" value={o.background} onChange={(background) => set({ background })} />}
      <Toggle label="Drop shadow" checked={o.shadow} onChange={(shadow) => set({ shadow })} />
      <Segmented label="Save as" value={o.format} onChange={(format) => set({ format })} options={[{ value: "png", label: "PNG" }, { value: "jpeg", label: "JPG" }]} />
    </>
  ),
  run: async (files, o, progress) => {
    const { render, exportCanvas, newCanvas, EMPTY_EDIT } = await canvasLib();
    return eachImage(files, progress, async (img, f) => {
      const src = render(img, EMPTY_EDIT);
      const side = Math.min(src.width, src.height);
      const b = Math.round((side * o.border) / 100);
      const pad = Math.round((side * o.padding) / 100) + (o.shadow ? Math.round(side * 0.04) : 0);
      const iw = src.width + 2 * b, ih = src.height + 2 * b;
      const out = newCanvas(iw + 2 * pad, ih + 2 * pad);
      const c = out.getContext("2d")!;
      if (pad || o.radius || o.format === "jpeg") {
        c.fillStyle = o.background;
        c.fillRect(0, 0, out.width, out.height);
      }
      const r = (Math.min(iw, ih) * o.radius) / 100;
      c.save();
      if (o.shadow) {
        c.shadowColor = "rgba(0,0,0,0.35)";
        c.shadowBlur = side * 0.04;
        c.shadowOffsetY = side * 0.015;
      }
      c.beginPath();
      c.roundRect(pad, pad, iw, ih, r);
      c.fillStyle = o.color;
      c.fill();
      c.restore();
      c.save();
      c.beginPath();
      c.roundRect(pad + b, pad + b, src.width, src.height, Math.max(0, r - b));
      c.clip();
      c.drawImage(src, pad + b, pad + b);
      c.restore();
      return exportCanvas(out, outputName(f.name, o.format, "border"), { format: o.format, quality: 0.92, background: o.background });
    });
  },
};

type RoundOpts = { radius: number };
const roundedCorners: ToolSpec<RoundOpts> = {
  action: "Round corners",
  defaults: { radius: 8 },
  Options: ({ options: o, set }) => (
    <>
      <Slider label="Corner radius" value={o.radius} onChange={(radius) => set({ radius })} min={1} max={50} format={(v) => (v === 50 ? "50% (pill or circle)" : `${v}% of the shorter side`)} />
      <Note>Saved as PNG so the corners are see-through on any background.</Note>
    </>
  ),
  run: async (files, o, progress) => {
    const { render, exportCanvas, newCanvas, EMPTY_EDIT } = await canvasLib();
    return eachImage(files, progress, async (img, f) => {
      const src = render(img, EMPTY_EDIT);
      const out = newCanvas(src.width, src.height);
      const c = out.getContext("2d")!;
      c.beginPath();
      c.roundRect(0, 0, src.width, src.height, (Math.min(src.width, src.height) * o.radius) / 100);
      c.clip();
      c.drawImage(src, 0, 0);
      return exportCanvas(out, outputName(f.name, "png", "rounded"), { format: "png", quality: 1 });
    });
  },
};

type CircleOpts = { size: number; ring: number; ringColor: string; zoom: number };
const circleCrop: ToolSpec<CircleOpts> = {
  action: "Crop to circle",
  defaults: { size: 0, ring: 0, ringColor: "#5b8cff", zoom: 100 },
  Options: ({ options: o, set }) => (
    <>
      <Select label="Size" value={String(o.size)} onChange={(v) => set({ size: Number(v) })} options={[{ value: "0", label: "As large as the photo allows" }, { value: "1024", label: "1024 × 1024" }, { value: "512", label: "512 × 512" }, { value: "400", label: "400 × 400 (LinkedIn, X)" }, { value: "320", label: "320 × 320 (Instagram)" }, { value: "180", label: "180 × 180" }]} />
      <Slider label="Zoom" value={o.zoom} onChange={(zoom) => set({ zoom })} min={100} max={250} step={5} format={pct} />
      <Slider label="Ring" value={o.ring} onChange={(ring) => set({ ring })} min={0} max={10} step={0.5} format={(v) => (v ? `${v}%` : "None")} />
      {o.ring > 0 && <ColorField label="Ring colour" value={o.ringColor} onChange={(ringColor) => set({ ringColor })} />}
      <Note>The circle is centred on the photo. Saved as PNG with a transparent outside.</Note>
    </>
  ),
  run: async (files, o, progress) => {
    const { render, exportCanvas, newCanvas, EMPTY_EDIT } = await canvasLib();
    return eachImage(files, progress, async (img, f) => {
      const src = render(img, EMPTY_EDIT);
      const crop = Math.min(src.width, src.height) / (o.zoom / 100);
      const size = o.size || Math.round(crop);
      const out = newCanvas(size, size);
      const c = out.getContext("2d")!;
      c.imageSmoothingQuality = "high";
      const ring = (size * o.ring) / 100;
      c.save();
      c.beginPath();
      c.arc(size / 2, size / 2, size / 2 - ring, 0, Math.PI * 2);
      c.clip();
      c.drawImage(src, (src.width - crop) / 2, (src.height - crop) / 2, crop, crop, 0, 0, size, size);
      c.restore();
      if (ring) {
        c.beginPath();
        c.arc(size / 2, size / 2, size / 2 - ring / 2, 0, Math.PI * 2);
        c.lineWidth = ring;
        c.strokeStyle = o.ringColor;
        c.stroke();
      }
      return exportCanvas(out, outputName(f.name, "png", "circle"), { format: "png", quality: 1 });
    });
  },
};

// ─── Batch processor ────────────────────────────────────────────────

type BatchOpts = { maxSide: number; format: OutFormat; quality: number; rename: string };
const batchImages: ToolSpec<BatchOpts> = {
  action: "Process all",
  defaults: { maxSide: 1920, format: "webp", quality: 82, rename: "" },
  Options: ({ options: o, set }) => (
    <>
      <Select
        label="Resize (largest side)"
        value={String(o.maxSide)}
        onChange={(v) => set({ maxSide: Number(v) })}
        options={[{ value: "0", label: "Keep the size" }, { value: "3840", label: "3840 px" }, { value: "2560", label: "2560 px" }, { value: "1920", label: "1920 px" }, { value: "1280", label: "1280 px" }, { value: "1080", label: "1080 px (social posts)" }, { value: "800", label: "800 px" }, { value: "400", label: "400 px (thumbnails)" }]}
      />
      <Segmented label="Convert to" value={o.format} onChange={(format) => set({ format })} options={FORMAT_OPTIONS()} />
      <Slider label="Quality" value={o.quality} onChange={(quality) => set({ quality })} min={40} max={100} format={pct} />
      <label className="block space-y-1.5">
        <span className="text-[13px] font-medium text-fg">Rename (optional)</span>
        <input value={o.rename} onChange={(e) => set({ rename: e.target.value })} placeholder="holiday → holiday-01, holiday-02…" className="h-10 w-full rounded-lg bg-sunken px-3 text-[14px] text-fg ring-1 ring-line-strong outline-none focus:ring-2 focus:ring-brand-500" />
      </label>
      <Note>Every image is resized, converted and compressed in one go, then you get a single ZIP. Images smaller than the size are never enlarged.</Note>
    </>
  ),
  run: async (files, o, progress) => {
    const { render, exportCanvas, EMPTY_EDIT } = await canvasLib();
    const digits = String(files.length).length < 2 ? 2 : String(files.length).length;
    let n = 0;
    return eachImage(files, progress, async (img, f) => {
      const format = resolve(f, o.format);
      const big = Math.max(img.width, img.height);
      const k = o.maxSide && big > o.maxSide ? o.maxSide / big : 1;
      const canvas = render(img, EMPTY_EDIT, k < 1 ? { size: { width: Math.round(img.width * k), height: Math.round(img.height * k) } } : {});
      const base = o.rename.trim().replace(/[\\/:*?"<>|]+/g, "-");
      const name = base ? `${base}-${String(++n).padStart(digits, "0")}.${FORMAT_INFO[format].ext}` : outputName(f.name, format);
      return exportCanvas(canvas, name, { format, quality: o.quality / 100 });
    });
  },
};

// ─── Metadata removal (no re-encoding) ──────────────────────────────

type StripOpts = { fallback: boolean };

const removeMetadata = (privacy: boolean): ToolSpec<StripOpts> => ({
  action: privacy ? "Remove location and camera data" : "Remove metadata",
  defaults: { fallback: true },
  Options: ({ options: o, set }) => (
    <>
      <Toggle label="Re-save other formats" hint="HEIC, TIFF, AVIF and others can't be cleaned in place, so they are saved again as JPG or PNG, which drops everything" checked={o.fallback} onChange={(fallback) => set({ fallback })} />
      <Note>
        {privacy
          ? "Removes GPS location, camera model and serial number, dates, the editing app and any names, without re-compressing the photo. The colour profile and the photo's orientation are kept."
          : "JPG, PNG and WEBP are cleaned by dropping the metadata blocks; the picture data is copied byte for byte, so quality doesn't change. The colour profile and orientation are kept."}
      </Note>
    </>
  ),
  run: async (files, o, progress) => {
    const { stripMetadata } = await import("@/lib/image/metadata");
    const out = [];
    const rows: string[] = [];
    for (const [i, f] of files.entries()) {
      progress(files.length > 1 ? `Image ${i + 1} of ${files.length}…` : "Cleaning…", i / files.length);
      const r = stripMetadata(f.bytes);
      if (r) {
        out.push({ name: f.name.replace(/(\.[^.]+)?$/, "-clean$1"), bytes: r.bytes, type: f.type || FORMAT_INFO[r.format].mime });
        rows.push(r.removed.length ? `${f.name}: removed ${r.removed.join(", ").toLowerCase()} (${formatBytes(f.bytes.length - r.bytes.length)} smaller)` : `${f.name}: no metadata found, nothing to remove`);
      } else if (o.fallback) {
        const { decodeImage, render, exportCanvas, EMPTY_EDIT } = await canvasLib();
        const img = await decodeImage(f);
        try {
          const format: Format = f.type === "image/png" || /\.(png|gif|bmp)$/i.test(f.name) ? "png" : "jpeg";
          out.push(await exportCanvas(render(img, EMPTY_EDIT), outputName(f.name, format, "clean"), { format, quality: 0.95 }));
          rows.push(`${f.name}: re-saved as ${FORMAT_INFO[format].label}, with no metadata`);
        } finally {
          img.close();
        }
      } else rows.push(`${f.name}: skipped (not JPG, PNG or WEBP)`);
    }
    return {
      files: out,
      summary: (
        <ul className="space-y-1 text-left text-[13px]">
          {rows.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      ),
    };
  },
});

// ─── Keying ─────────────────────────────────────────────────────────

type ChromaOpts = { screen: "green" | "blue" | "auto" | "custom"; custom: string; tolerance: number; softness: number; despill: boolean; background: string; fill: boolean };

const greenScreenRemover: ToolSpec<ChromaOpts> = {
  action: "Remove the screen",
  defaults: { screen: "green", custom: "#00b140", tolerance: 35, softness: 25, despill: true, background: "#ffffff", fill: false },
  Options: ({ options: o, set }) => (
    <>
      <Segmented label="Screen colour" value={o.screen} onChange={(screen) => set({ screen })} options={[{ value: "green", label: "Green" }, { value: "blue", label: "Blue" }, { value: "auto", label: "Detect", hint: "From the edges" }, { value: "custom", label: "Pick" }]} />
      {o.screen === "custom" && <ColorField label="Key colour" value={o.custom} onChange={(custom) => set({ custom })} />}
      <Slider label="How much to remove" value={o.tolerance} onChange={(tolerance) => set({ tolerance })} min={5} max={80} format={pct} />
      <Slider label="Edge softness" value={o.softness} onChange={(softness) => set({ softness })} min={0} max={80} format={pct} />
      <Toggle label="Remove colour spill" hint="Cleans the green or blue glow on hair and edges" checked={o.despill} onChange={(despill) => set({ despill })} />
      <Toggle label="Put a colour behind" checked={o.fill} onChange={(fill) => set({ fill })} />
      {o.fill && <ColorField label="New background" value={o.background} onChange={(background) => set({ background })} />}
      <Note>If parts of the subject vanish, lower “How much to remove”. If a green haze stays, raise it. For photos without a screen, use Remove background.</Note>
    </>
  ),
  run: async (files, o, progress) => {
    const [{ render, exportCanvas, EMPTY_EDIT, flatten }, { chromaKey }, { hexToRgb }, { borderColour }] = await Promise.all([canvasLib(), import("@/lib/image/keying"), import("@/lib/image/effects"), import("@/lib/image/matte")]);
    return eachImage(files, progress, async (img, f) => {
      const canvas = render(img, EMPTY_EDIT);
      const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
      const px = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const key = o.screen === "green" ? ([0, 177, 64] as const) : o.screen === "blue" ? ([0, 71, 187] as const) : o.screen === "auto" ? borderColour(px.data, canvas.width, canvas.height) : hexToRgb(o.custom);
      const share = chromaKey(px.data, { key: [...key] as [number, number, number], tolerance: o.tolerance, softness: o.softness, despill: o.despill });
      ctx.putImageData(px, 0, 0);
      const out = o.fill ? flatten(canvas, o.background) : canvas;
      const r = await exportCanvas(out, outputName(f.name, "png", "keyed"), { format: "png", quality: 1 });
      return { ...r, note: share < 0.03 ? "Almost nothing matched the screen colour. Try Detect, or pick the colour." : `${Math.round(share * 100)}% of the image removed.` };
    });
  },
};

type InkOpts = { cutoff: number; softness: number; ink: "keep" | "black" | "blue" | "custom"; custom: string; trim: boolean };
const INKS = { black: "#111111", blue: "#0b3d91" } as const;

const signatureExtractor: ToolSpec<InkOpts> = {
  action: "Extract signature",
  defaults: { cutoff: 150, softness: 30, ink: "keep", custom: "#111111", trim: true },
  Options: ({ options: o, set }) => (
    <>
      <Slider label="Paper cutoff" value={o.cutoff} onChange={(cutoff) => set({ cutoff })} min={60} max={230} format={(v) => `${v} (raise for faint pen, lower for grey paper)`} />
      <Slider label="Edge smoothness" value={o.softness} onChange={(softness) => set({ softness })} min={0} max={80} format={pct} />
      <Segmented label="Ink colour" value={o.ink} onChange={(ink) => set({ ink })} options={[{ value: "keep", label: "As written" }, { value: "black", label: "Black" }, { value: "blue", label: "Blue" }, { value: "custom", label: "Other" }]} />
      {o.ink === "custom" && <ColorField label="Ink" value={o.custom} onChange={(custom) => set({ custom })} />}
      <Toggle label="Trim to the signature" hint="Cut away the empty paper around it" checked={o.trim} onChange={(trim) => set({ trim })} />
      <Note>Sign on plain white paper with a dark pen and take the photo in even light, without shadows. The result is a transparent PNG to place on documents.</Note>
    </>
  ),
  run: async (files, o, progress) => {
    const [{ render, exportCanvas, newCanvas, EMPTY_EDIT }, { liftInk, opaqueBounds }, { hexToRgb }] = await Promise.all([canvasLib(), import("@/lib/image/keying"), import("@/lib/image/effects")]);
    return eachImage(files, progress, async (img, f) => {
      const canvas = render(img, EMPTY_EDIT);
      const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
      const px = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const ink = o.ink === "keep" ? null : hexToRgb(o.ink === "custom" ? o.custom : INKS[o.ink]);
      const kept = liftInk(px.data, { cutoff: o.cutoff, softness: o.softness, ink });
      ctx.putImageData(px, 0, 0);
      let out = canvas;
      const box = o.trim ? opaqueBounds(px.data, canvas.width, canvas.height, 60) : null;
      if (box) {
        const pad = Math.round(Math.max(box.width, box.height) * 0.04);
        const x = Math.max(0, box.x - pad), y = Math.max(0, box.y - pad);
        const w = Math.min(canvas.width - x, box.width + 2 * pad), h = Math.min(canvas.height - y, box.height + 2 * pad);
        out = newCanvas(w, h);
        out.getContext("2d")!.drawImage(canvas, x, y, w, h, 0, 0, w, h);
      }
      const r = await exportCanvas(out, outputName(f.name, "png", "signature"), { format: "png", quality: 1 });
      return { ...r, note: kept > 0.4 ? "Lots of the paper was kept: lower the paper cutoff, or retake the photo in brighter light." : kept < 0.002 ? "Hardly any ink was found: raise the paper cutoff." : undefined };
    });
  },
};

export const TRANSFORM_SPECS = {
  "jpg-to-webp": convertTo("webp", "JPG", "WebP is usually 25 to 35% smaller than JPG at the same visual quality, and every current browser shows it."),
  "png-to-webp": convertTo("webp", "PNG", "WebP keeps transparency and is usually much smaller than PNG. For screenshots and logos, try 90% or higher."),
  "webp-to-png": convertTo("png", "WEBP"),
  "avif-to-jpg": convertTo("jpeg", "AVIF", "AVIF photos are decoded by your browser (Chrome, Edge, Firefox and Safari 16+) and saved as JPG for apps that can't open AVIF."),
  "avif-to-png": convertTo("png", "AVIF"),
  "bmp-to-png": convertTo("png", "BMP", "PNG is lossless like BMP, but compressed, so the same picture is often 5 to 10 times smaller."),
  "tiff-to-png": convertTo("png", "TIFF", "PNG is lossless like TIFF, so every pixel of the scan is kept. Multi-page TIFFs give the first page."),
  "bmp-to-jpg": convertTo("jpeg", "BMP", "JPG files are usually 10 to 20 times smaller than BMP. Keep quality at 90% or more for screenshots with text."),
  "gif-to-jpg": convertTo("jpeg", "GIF", "Saves the first frame of an animated GIF. Transparent areas are filled with the colour above, as JPG has no transparency."),
  "jfif-to-jpg": convertTo("jpeg", "JFIF", "A .jfif file is already a JPEG with a different extension. Choose 100% to keep it as close to the original as possible."),
  "gif-to-png": convertTo("png", "GIF", "Saves the first frame of an animated GIF. To get every frame, use GIF frame extractor."),
  "svg-to-png": svgToPng,
  "image-to-base64": imageToBase64,
  "image-optimizer": imageOptimizer,
  "image-transform": imageTransform,
  "image-flip": imageFlip,
  "batch-rotate": batchRotate,
  "batch-crop": batchCrop,
  "image-border": imageBorder,
  "rounded-corners": roundedCorners,
  "circle-crop": circleCrop,
  "batch-images": batchImages,
  "remove-metadata": removeMetadata(false),
  "exif-remover": removeMetadata(true),
  "green-screen-remover": greenScreenRemover,
  "signature-extractor": signatureExtractor,
} as unknown as Record<string, ToolSpec<never>>;

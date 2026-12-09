"use client";

/**
 * Phase 4 tools that read or combine images: colour palettes, split and
 * stitch, sprite sheets, animated GIFs, favicons and app icons, image
 * comparison and ASCII art.
 */
import { useState, type ReactNode } from "react";
import { Check, Copy } from "lucide-react";
import { FORMAT_INFO, formatFor, outputName, type Format } from "@/lib/image/encode";
import type { Decoded } from "@/lib/image/canvas";
import type { Swatch } from "@/lib/image/effects";
import type { ToolFile } from "@/lib/tools/files";
import type { LoadedFile, ProgressFn, ToolResult, ToolSpec } from "./ToolRunner";
import { ColorField, NumberField, Segmented, Select, Slider, TextInput, Toggle } from "./controls";
import { FORMAT_OPTIONS } from "./imageSpecs";

type OutFormat = "keep" | Format;
const canvasLib = () => import("@/lib/image/canvas");
const Note = ({ children }: { children: ReactNode }) => <p className="text-[12px] leading-relaxed text-fg-muted">{children}</p>;
const pct = (v: number) => `${v}%`;
const stem = (name: string) => name.replace(/\.[^.]+$/, "");
const textFile = (name: string, content: string, type = "text/plain"): ToolFile => ({ name, bytes: new TextEncoder().encode(content), type });

/** Decode every file, run `fn` with all of them, and close them afterwards. */
async function withImages<T>(files: LoadedFile[], progress: ProgressFn, fn: (imgs: Decoded[]) => Promise<T>): Promise<T> {
  const { decodeImage, render, EMPTY_EDIT } = await canvasLib();
  const imgs: Decoded[] = [];
  try {
    for (const [i, f] of files.entries()) {
      progress(files.length > 1 ? `Reading image ${i + 1} of ${files.length}…` : "Reading…", (i / files.length) * 0.5);
      const d = await decodeImage(f);
      // Bake orientation into a canvas so every later step sees the upright picture.
      const c = render(d, EMPTY_EDIT);
      d.close();
      imgs.push({ source: c, width: c.width, height: c.height, close: () => {} });
    }
    return await fn(imgs);
  } finally {
    imgs.forEach((d) => d.close());
  }
}

/** Pixels of an image, scaled so the longer side is at most `max`. */
async function samplePixels(img: Decoded, max = 400) {
  const { resample } = await canvasLib();
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const c = resample(img.source, { sx: 0, sy: 0, sw: img.width, sh: img.height }, Math.max(1, img.width * k), Math.max(1, img.height * k));
  return { data: c.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, c.width, c.height).data, width: c.width, height: c.height };
}

// ─── Palettes ───────────────────────────────────────────────────────

function CopyChip({ text, children }: { text: string; children: ReactNode }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1200);
      }}
      className="inline-flex items-center gap-1 font-mono text-[12px] text-fg hover:text-brand-300"
      title={`Copy ${text}`}
    >
      {children} {done ? <Check className="h-3 w-3" aria-hidden="true" /> : <Copy className="h-3 w-3 opacity-60" aria-hidden="true" />}
    </button>
  );
}

const textOn = ([r, g, b]: number[]) => (0.2126 * r + 0.7152 * g + 0.0722 * b > 150 ? "#111111" : "#ffffff");

function Swatches({ swatches }: { swatches: Swatch[] }) {
  return (
    <div className="mt-2 grid grid-cols-2 gap-2 text-left sm:grid-cols-3">
      {swatches.map((s) => (
        <div key={s.hex} className="overflow-hidden rounded-xl ring-1 ring-line">
          <div className="flex h-16 items-end p-2 text-[11px] font-medium" style={{ background: s.hex, color: textOn(s.rgb) }}>
            {Math.round(s.share * 100)}%
          </div>
          <div className="space-y-0.5 bg-sunken px-2 py-1.5">
            <CopyChip text={s.hex}>{s.hex.toUpperCase()}</CopyChip>
            <div>
              <CopyChip text={`rgb(${s.rgb.join(", ")})`}>rgb({s.rgb.join(", ")})</CopyChip>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

type PaletteFormat = "css" | "scss" | "tailwind" | "json" | "list";

function paletteCode(swatches: Swatch[], format: PaletteFormat, name = "palette"): { content: string; filename: string } {
  const key = (i: number) => `${name}-${i + 1}`;
  switch (format) {
    case "scss":
      return { content: swatches.map((s, i) => `$${key(i)}: ${s.hex};`).join("\n"), filename: `${name}.scss` };
    case "tailwind":
      return { content: `// tailwind.config.js → theme.extend.colors\n${name}: {\n${swatches.map((s, i) => `  ${(i + 1) * 100}: "${s.hex}",`).join("\n")}\n}`, filename: `${name}-tailwind.js` };
    case "json":
      return { content: JSON.stringify(swatches.map((s) => ({ hex: s.hex, rgb: s.rgb, share: Math.round(s.share * 1000) / 1000 })), null, 2), filename: `${name}.json` };
    case "list":
      return { content: swatches.map((s) => `${s.hex}  rgb(${s.rgb.join(", ")})  ${Math.round(s.share * 100)}%`).join("\n"), filename: `${name}.txt` };
    default:
      return { content: `:root {\n${swatches.map((s, i) => `  --${key(i)}: ${s.hex};`).join("\n")}\n}`, filename: `${name}.css` };
  }
}

/** A PNG strip of the palette, for mood boards and slides. */
async function paletteImage(swatches: Swatch[]): Promise<ToolFile> {
  const { newCanvas, exportCanvas } = await canvasLib();
  const w = 200, h = 260;
  const c = newCanvas(w * swatches.length, h);
  const ctx = c.getContext("2d")!;
  swatches.forEach((s, i) => {
    ctx.fillStyle = s.hex;
    ctx.fillRect(i * w, 0, w, h);
    ctx.fillStyle = textOn(s.rgb);
    ctx.font = "600 22px ui-monospace, monospace";
    ctx.fillText(s.hex.toUpperCase(), i * w + 16, h - 22);
  });
  return exportCanvas(c, "palette.png", { format: "png", quality: 1 });
}

type PaletteOpts = { count: number; format: PaletteFormat; image: boolean };

const paletteTool = (kind: "extract" | "palette"): ToolSpec<PaletteOpts> => ({
  action: kind === "extract" ? "Extract colours" : "Make palette",
  defaults: { count: kind === "extract" ? 8 : 6, format: kind === "extract" ? "list" : "css", image: kind === "palette" },
  Options: ({ options: o, set }) => (
    <>
      <Slider label="Colours" value={o.count} onChange={(count) => set({ count })} min={2} max={16} format={(v) => `${v} colours`} />
      <Select
        label="Code format"
        value={o.format}
        onChange={(format) => set({ format })}
        options={[
          { value: "list", label: "HEX and RGB list" },
          { value: "css", label: "CSS custom properties" },
          { value: "scss", label: "SCSS variables" },
          { value: "tailwind", label: "Tailwind colours" },
          { value: "json", label: "JSON" },
        ]}
      />
      <Toggle label="Also save a palette image (PNG)" checked={o.image} onChange={(image) => set({ image })} />
      <Note>Colours are grouped with k-means clustering and sorted by how much of the image they cover. Transparent areas are ignored.</Note>
    </>
  ),
  run: async (files, o, progress) => {
    const { extractPalette } = await import("@/lib/image/effects");
    return withImages(files.slice(0, 1), progress, async ([img]) => {
      progress("Finding colours…", 0.7);
      const { data } = await samplePixels(img, 360);
      const swatches = extractPalette(data, o.count);
      if (!swatches.length) throw new Error("This image is fully transparent, so it has no colours to extract.");
      return {
        files: o.image ? [await paletteImage(swatches)] : [],
        summary: <Swatches swatches={swatches} />,
        text: paletteCode(swatches, o.format, stem(files[0].name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "palette"),
      };
    });
  },
});

// ─── Split and stitch ───────────────────────────────────────────────

type SplitOpts = { rows: number; cols: number; format: OutFormat };

const imageSplit: ToolSpec<SplitOpts> = {
  action: "Split image",
  defaults: { rows: 3, cols: 3, format: "keep" },
  Options: ({ options: o, set }) => (
    <>
      <div className="flex flex-wrap gap-1.5">
        {[
          ["3 × 3 Instagram grid", 3, 3],
          ["1 × 3 carousel", 1, 3],
          ["2 × 2", 2, 2],
          ["1 × 2 halves", 1, 2],
          ["4 × 4", 4, 4],
        ].map(([label, rows, cols]) => (
          <button key={label as string} type="button" onClick={() => set({ rows: rows as number, cols: cols as number })} className="rounded-full bg-sunken px-2.5 py-1 text-[12px] text-fg ring-1 ring-line-strong hover:ring-brand-500">
            {label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <NumberField label="Rows" value={o.rows} onChange={(rows) => set({ rows })} min={1} max={20} />
        <NumberField label="Columns" value={o.cols} onChange={(cols) => set({ cols })} min={1} max={20} />
      </div>
      <Segmented label="Save as" value={o.format} onChange={(format) => set({ format })} options={FORMAT_OPTIONS()} />
      <Note>Tiles are numbered row by row (r1-c1, r1-c2…). For an Instagram grid, post them in reverse order so the top-left tile ends up top-left.</Note>
    </>
  ),
  validate: (_f, o) => (o.rows < 1 || o.cols < 1 || o.rows > 20 || o.cols > 20 ? "Use 1 to 20 rows and columns." : o.rows * o.cols < 2 ? "Choose at least 2 tiles." : null),
  run: async (files, o, progress) => {
    const { newCanvas, exportCanvas } = await canvasLib();
    const out: ToolFile[] = [];
    for (const f of files) {
      await withImages([f], progress, async ([img]) => {
        const format = o.format === "keep" ? formatFor(f.type) : o.format;
        for (let r = 0; r < o.rows; r++) {
          for (let c = 0; c < o.cols; c++) {
            progress(`Tile ${r * o.cols + c + 1} of ${o.rows * o.cols}…`, 0.5 + ((r * o.cols + c) / (o.rows * o.cols)) * 0.5);
            const x0 = Math.round((c * img.width) / o.cols), x1 = Math.round(((c + 1) * img.width) / o.cols);
            const y0 = Math.round((r * img.height) / o.rows), y1 = Math.round(((r + 1) * img.height) / o.rows);
            const tile = newCanvas(x1 - x0, y1 - y0);
            tile.getContext("2d")!.drawImage(img.source, x0, y0, x1 - x0, y1 - y0, 0, 0, x1 - x0, y1 - y0);
            out.push(await exportCanvas(tile, `${stem(f.name)}-r${r + 1}-c${c + 1}.${FORMAT_INFO[format].ext}`, { format, quality: 0.92 }));
          }
        }
      });
    }
    return { files: out, summary: <>{out.length} tiles</> };
  },
};

type StitchOpts = { match: "smallest" | "largest" | "none"; gap: number; background: string; format: "png" | "jpeg" | "webp" };

const stitch = (direction: "vertical" | "horizontal"): ToolSpec<StitchOpts> => ({
  action: direction === "vertical" ? "Stitch top to bottom" : "Join side by side",
  minFiles: 2,
  reorderable: true,
  defaults: { match: "largest", gap: 0, background: "#ffffff", format: "png" },
  Options: ({ options: o, set }) => (
    <>
      <Segmented
        label={direction === "vertical" ? "Make widths equal" : "Make heights equal"}
        value={o.match}
        onChange={(match) => set({ match })}
        options={[{ value: "largest", label: "Largest", hint: "Scale smaller ones up" }, { value: "smallest", label: "Smallest", hint: "Scale larger ones down" }, { value: "none", label: "Keep sizes" }]}
      />
      <Slider label="Gap" value={o.gap} onChange={(gap) => set({ gap })} min={0} max={80} format={(v) => (v ? `${v} px` : "None")} />
      {(o.gap > 0 || o.match === "none" || o.format === "jpeg") && <ColorField label="Background" value={o.background} onChange={(background) => set({ background })} />}
      <Segmented label="Save as" value={o.format} onChange={(format) => set({ format })} options={[{ value: "png", label: "PNG", hint: "Sharp text in screenshots" }, { value: "jpeg", label: "JPG", hint: "Photos" }, { value: "webp", label: "WEBP" }]} />
      <Note>Images are joined in the order shown. Use the arrows to reorder them.</Note>
    </>
  ),
  run: async (files, o, progress) =>
    withImages(files, progress, async (imgs) => {
      const { newCanvas, exportCanvas } = await canvasLib();
      const vertical = direction === "vertical";
      const sides = imgs.map((i) => (vertical ? i.width : i.height));
      const target = o.match === "largest" ? Math.max(...sides) : o.match === "smallest" ? Math.min(...sides) : 0;
      const sized = imgs.map((i) => {
        const k = target ? target / (vertical ? i.width : i.height) : 1;
        return { img: i, w: Math.round(i.width * k), h: Math.round(i.height * k) };
      });
      const W = vertical ? Math.max(...sized.map((s) => s.w)) : sized.reduce((n, s) => n + s.w, 0) + o.gap * (sized.length - 1);
      const H = vertical ? sized.reduce((n, s) => n + s.h, 0) + o.gap * (sized.length - 1) : Math.max(...sized.map((s) => s.h));
      if (W * H > 16384 * 16384 * 0.25 || Math.max(W, H) > 32000) throw new Error(`The joined image would be ${W} × ${H} pixels, more than browsers can make. Use "Smallest" or fewer images.`);
      progress("Joining…", 0.8);
      const c = newCanvas(W, H);
      const ctx = c.getContext("2d")!;
      ctx.imageSmoothingQuality = "high";
      if (o.gap || o.match === "none" || o.format === "jpeg") {
        ctx.fillStyle = o.background;
        ctx.fillRect(0, 0, W, H);
      }
      let at = 0;
      for (const s of sized) {
        const x = vertical ? Math.round((W - s.w) / 2) : at, y = vertical ? at : Math.round((H - s.h) / 2);
        ctx.drawImage(s.img.source, x, y, s.w, s.h);
        at += (vertical ? s.h : s.w) + o.gap;
      }
      const r = await exportCanvas(c, `${direction === "vertical" ? "stitched" : "side-by-side"}.${FORMAT_INFO[o.format].ext}`, { format: o.format, quality: 0.92, background: o.background });
      return { files: [r], summary: <>{imgs.length} images joined into one {W.toLocaleString("en-IN")} × {H.toLocaleString("en-IN")} image</> };
    }),
});

// ─── Sprite sheet ───────────────────────────────────────────────────

type SpriteOpts = { cols: number; padding: number; prefix: string; uniform: boolean };

const spriteSheet: ToolSpec<SpriteOpts> = {
  action: "Make sprite sheet",
  minFiles: 2,
  reorderable: true,
  defaults: { cols: 0, padding: 2, prefix: "icon", uniform: true },
  Options: ({ options: o, set }) => (
    <>
      <NumberField label="Columns (0 = automatic)" value={o.cols} onChange={(cols) => set({ cols })} min={0} max={64} />
      <Slider label="Padding between sprites" value={o.padding} onChange={(padding) => set({ padding })} min={0} max={32} format={(v) => `${v} px`} />
      <Toggle label="Same-size cells" hint="Every sprite gets a cell the size of the largest (best for animation frames)" checked={o.uniform} onChange={(uniform) => set({ uniform })} />
      <TextInput label="CSS class prefix" value={o.prefix} onChange={(prefix) => set({ prefix })} placeholder="icon" />
      <Note>You get sprite.png, a CSS file with one class per image (background-position) and a JSON map of every sprite&apos;s x, y, width and height.</Note>
    </>
  ),
  run: async (files, o, progress) =>
    withImages(files, progress, async (imgs) => {
      const { newCanvas, exportCanvas } = await canvasLib();
      const cols = o.cols > 0 ? o.cols : Math.ceil(Math.sqrt(imgs.length));
      const rows = Math.ceil(imgs.length / cols);
      const cw = Math.max(...imgs.map((i) => i.width)), ch = Math.max(...imgs.map((i) => i.height));
      const p = Math.max(0, o.padding);
      // Column widths and row heights (uniform cells, or the largest sprite in that row / column).
      const colW = Array.from({ length: cols }, (_, c) => (o.uniform ? cw : Math.max(0, ...imgs.filter((_, i) => i % cols === c).map((i) => i.width))));
      const rowH = Array.from({ length: rows }, (_, r) => (o.uniform ? ch : Math.max(0, ...imgs.slice(r * cols, r * cols + cols).map((i) => i.height))));
      const W = colW.reduce((a, b) => a + b, 0) + p * (cols - 1), H = rowH.reduce((a, b) => a + b, 0) + p * (rows - 1);
      const c = newCanvas(W, H);
      const ctx = c.getContext("2d")!;
      const prefix = o.prefix.trim().replace(/[^a-zA-Z0-9_-]+/g, "-") || "icon";
      const map: Record<string, { x: number; y: number; width: number; height: number }> = {};
      const css: string[] = [`.${prefix} {\n  display: inline-block;\n  background-image: url("sprite.png");\n  background-repeat: no-repeat;\n}`];
      imgs.forEach((img, i) => {
        const col = i % cols, row = Math.floor(i / cols);
        const x = colW.slice(0, col).reduce((a, b) => a + b, 0) + p * col;
        const y = rowH.slice(0, row).reduce((a, b) => a + b, 0) + p * row;
        ctx.drawImage(img.source, x, y);
        const name = stem(files[i].name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || `sprite-${i + 1}`;
        map[name] = { x, y, width: img.width, height: img.height };
        css.push(`.${prefix}-${name} {\n  width: ${img.width}px;\n  height: ${img.height}px;\n  background-position: ${x ? `-${x}px` : "0"} ${y ? `-${y}px` : "0"};\n}`);
      });
      const png = await exportCanvas(c, "sprite.png", { format: "png", quality: 1 });
      const cssText = css.join("\n\n");
      return {
        files: [png, textFile("sprite.css", cssText, "text/css"), textFile("sprite.json", JSON.stringify({ image: "sprite.png", width: W, height: H, sprites: map }, null, 2), "application/json")],
        summary: <>{imgs.length} sprites in a {cols} × {rows} grid, {W} × {H} pixels</>,
        text: { content: cssText, filename: "sprite.css" },
      };
    }),
};

// ─── GIFs ───────────────────────────────────────────────────────────

type GifOpts = { delay: number; width: number; fit: "contain" | "cover"; background: string; loop: boolean; colors: number };

const gifMaker = (label: string): ToolSpec<GifOpts> => ({
  action: label,
  minFiles: 2,
  reorderable: true,
  defaults: { delay: 500, width: 480, fit: "contain", background: "#ffffff", loop: true, colors: 256 },
  Options: ({ options: o, set, files }) => (
    <>
      <Slider label="Time per frame" value={o.delay} onChange={(delay) => set({ delay })} min={20} max={3000} step={20} format={(v) => `${(v / 1000).toFixed(2)} s (${(1000 / v).toFixed(1)} frames a second)`} />
      <Select label="Width" value={String(o.width)} onChange={(v) => set({ width: Number(v) })} options={[{ value: "240", label: "240 px (small, for chat)" }, { value: "320", label: "320 px" }, { value: "480", label: "480 px (recommended)" }, { value: "640", label: "640 px" }, { value: "800", label: "800 px" }, { value: "1080", label: "1080 px (large file)" }]} />
      <Segmented label="Different shapes" value={o.fit} onChange={(fit) => set({ fit })} options={[{ value: "contain", label: "Fit", hint: "Whole image, bars on the sides" }, { value: "cover", label: "Fill", hint: "Crop to the first frame's shape" }]} />
      {o.fit === "contain" && <ColorField label="Bar colour" value={o.background} onChange={(background) => set({ background })} />}
      <Segmented label="Colours" value={o.colors} onChange={(colors) => set({ colors })} options={[{ value: 256, label: "256", hint: "Best quality" }, { value: 128, label: "128" }, { value: 64, label: "64", hint: "Smaller file" }]} />
      <Toggle label="Loop forever" checked={o.loop} onChange={(loop) => set({ loop })} />
      {files.length > 1 && <Note>{files.length} frames, about {((files.length * o.delay) / 1000).toFixed(1)} seconds long. Frames play in the order shown.</Note>}
    </>
  ),
  run: async (files, o, progress) =>
    withImages(files, progress, async (imgs) => {
      const [{ GIFEncoder, quantize, applyPalette }, { newCanvas }] = await Promise.all([import("gifenc"), canvasLib()]);
      const first = imgs[0];
      const W = Math.min(o.width, Math.max(...imgs.map((i) => i.width)));
      const H = Math.max(1, Math.round((W * first.height) / first.width));
      const gif = GIFEncoder();
      const frame = newCanvas(W, H);
      const ctx = frame.getContext("2d", { willReadFrequently: true })!;
      ctx.imageSmoothingQuality = "high";
      for (const [k, img] of imgs.entries()) {
        progress(`Frame ${k + 1} of ${imgs.length}…`, 0.5 + (k / imgs.length) * 0.5);
        ctx.fillStyle = o.background;
        ctx.fillRect(0, 0, W, H);
        const s = o.fit === "contain" ? Math.min(W / img.width, H / img.height) : Math.max(W / img.width, H / img.height);
        const dw = img.width * s, dh = img.height * s;
        ctx.drawImage(img.source, (W - dw) / 2, (H - dh) / 2, dw, dh);
        const data = ctx.getImageData(0, 0, W, H).data;
        const palette = quantize(data, o.colors);
        gif.writeFrame(applyPalette(data, palette), W, H, { palette, delay: o.delay, repeat: o.loop ? 0 : -1 });
      }
      gif.finish();
      const bytes = gif.bytes();
      return { files: [{ name: "animation.gif", bytes, type: "image/gif" }], summary: <>{imgs.length} frames, {W} × {H} pixels</> };
    }),
});

type FramesOpts = { every: number; format: "png" | "jpeg" };

/** Draw each frame of an animated GIF in full, following each frame's disposal rule. */
async function gifFrames(bytes: Uint8Array): Promise<{ frames: HTMLCanvasElement[]; delays: number[]; width: number; height: number }> {
  const [{ parseGIF, decompressFrames }, { newCanvas }] = await Promise.all([import("gifuct-js"), canvasLib()]);
  const gif = parseGIF(bytes.slice().buffer);
  const parts = decompressFrames(gif, true);
  const W = gif.lsd.width, H = gif.lsd.height;
  const screen = newCanvas(W, H);
  const sc = screen.getContext("2d", { willReadFrequently: true })!;
  const patch = newCanvas(1, 1);
  const pc = patch.getContext("2d")!;
  const frames: HTMLCanvasElement[] = [];
  const delays: number[] = [];
  let restore: ImageData | null = null;
  for (const f of parts) {
    const { width, height, left, top } = f.dims;
    if (f.disposalType === 3) restore = sc.getImageData(0, 0, W, H);
    patch.width = width;
    patch.height = height;
    pc.putImageData(new ImageData(new Uint8ClampedArray(f.patch), width, height), 0, 0);
    sc.drawImage(patch, left, top);
    const snap = newCanvas(W, H);
    snap.getContext("2d")!.drawImage(screen, 0, 0);
    frames.push(snap);
    delays.push(f.delay || 100);
    if (f.disposalType === 2) sc.clearRect(left, top, width, height);
    else if (f.disposalType === 3 && restore) sc.putImageData(restore, 0, 0);
  }
  return { frames, delays, width: W, height: H };
}

const gifFrameExtractor: ToolSpec<FramesOpts> = {
  action: "Extract frames",
  defaults: { every: 1, format: "png" },
  Options: ({ options: o, set }) => (
    <>
      <Select label="Frames" value={String(o.every)} onChange={(v) => set({ every: Number(v) })} options={[{ value: "1", label: "Every frame" }, { value: "2", label: "Every 2nd frame" }, { value: "5", label: "Every 5th frame" }, { value: "10", label: "Every 10th frame" }]} />
      <Segmented label="Save as" value={o.format} onChange={(format) => set({ format })} options={[{ value: "png", label: "PNG", hint: "Keeps transparency" }, { value: "jpeg", label: "JPG" }]} />
      <Note>Each frame is drawn in full, as it appears when the GIF plays, not just the part that changed.</Note>
    </>
  ),
  run: async (files, o, progress) => {
    const { exportCanvas } = await canvasLib();
    const f = files[0];
    if (!(f.bytes[0] === 0x47 && f.bytes[1] === 0x49 && f.bytes[2] === 0x46)) throw new Error("This isn't a GIF file.");
    progress("Reading frames…", 0.1);
    const { frames, delays, width, height } = await gifFrames(f.bytes);
    const out: ToolFile[] = [];
    const digits = String(frames.length).length;
    for (let i = 0; i < frames.length; i += Math.max(1, o.every)) {
      progress(`Frame ${i + 1} of ${frames.length}…`, 0.2 + (i / frames.length) * 0.8);
      out.push(await exportCanvas(frames[i], `${stem(f.name)}-frame-${String(i + 1).padStart(digits, "0")}.${FORMAT_INFO[o.format].ext}`, { format: o.format, quality: 0.92 }));
    }
    const total = delays.reduce((a, b) => a + b, 0);
    return { files: out, summary: <>{frames.length} frames in the GIF ({width} × {height}, {(total / 1000).toFixed(1)} s long); {out.length} saved</> };
  },
};

// ─── Icons ──────────────────────────────────────────────────────────

/** A square icon of `size` from an image: contained with padding, on a background (or transparent). */
async function squareIcon(img: Decoded, size: number, padding: number, background: string | null, radius = 0): Promise<HTMLCanvasElement> {
  const { newCanvas, resample } = await canvasLib();
  const c = newCanvas(size, size);
  const ctx = c.getContext("2d")!;
  if (radius) {
    ctx.beginPath();
    ctx.roundRect(0, 0, size, size, (size * radius) / 100);
    ctx.clip();
  }
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, size, size);
  }
  const inner = size * (1 - (2 * padding) / 100);
  const k = Math.min(inner / img.width, inner / img.height);
  const w = Math.max(1, Math.round(img.width * k)), h = Math.max(1, Math.round(img.height * k));
  // Step down in halves for small sizes, which keeps logos crisp.
  const scaled = resample(img.source, { sx: 0, sy: 0, sw: img.width, sh: img.height }, w, h);
  ctx.drawImage(scaled, Math.round((size - w) / 2), Math.round((size - h) / 2));
  return c;
}

async function pngOf(c: HTMLCanvasElement): Promise<Uint8Array> {
  const { encodeCanvas } = await canvasLib();
  return encodeCanvas(c, "png", 1);
}

type FaviconOpts = { padding: number; transparent: boolean; background: string; name: string };

const faviconGenerator: ToolSpec<FaviconOpts> = {
  action: "Make favicons",
  defaults: { padding: 4, transparent: true, background: "#ffffff", name: "My site" },
  Options: ({ options: o, set }) => (
    <>
      <Slider label="Padding" value={o.padding} onChange={(padding) => set({ padding })} min={0} max={25} format={pct} />
      <Toggle label="Transparent background" hint="Apple touch icons always get the background colour, because iOS shows transparency as black" checked={o.transparent} onChange={(transparent) => set({ transparent })} />
      <ColorField label="Background (and theme colour)" value={o.background} onChange={(background) => set({ background })} />
      <TextInput label="Site name (for the web manifest)" value={o.name} onChange={(name) => set({ name })} />
      <Note>Use a square logo at least 512 × 512 pixels, or an SVG. You get favicon.ico (16, 32 and 48 px), PNG favicons, the Apple touch icon, Android and PWA icons, site.webmanifest and the HTML to paste into your page&apos;s head.</Note>
    </>
  ),
  run: async (files, o, progress) =>
    withImages(files.slice(0, 1), progress, async ([img]) => {
      const [{ buildIco, faviconHtml }, { exportCanvas }] = await Promise.all([import("@/lib/image/ico"), canvasLib()]);
      const bg = o.transparent ? null : o.background;
      progress("Drawing icons…", 0.6);
      const ico = buildIco(await Promise.all([16, 32, 48].map(async (size) => ({ size, png: await pngOf(await squareIcon(img, size, o.padding, bg)) }))));
      const png = async (name: string, size: number, background = bg, pad = o.padding) => exportCanvas(await squareIcon(img, size, pad, background), name, { format: "png", quality: 1 });
      const { html, manifest } = faviconHtml(o.name.trim() || "My site", o.background);
      return {
        files: [
          { name: "favicon.ico", bytes: ico, type: "image/x-icon" },
          await png("favicon-16x16.png", 16),
          await png("favicon-32x32.png", 32),
          await png("apple-touch-icon.png", 180, o.background, Math.max(o.padding, 8)),
          await png("android-chrome-192x192.png", 192),
          await png("android-chrome-512x512.png", 512),
          textFile("site.webmanifest", manifest, "application/manifest+json"),
          textFile("favicon-html.txt", html),
        ],
        summary: <>Put the files in your site&apos;s root folder, then paste the HTML into the &lt;head&gt;.</>,
        text: { content: html, filename: "favicon-html.txt" },
      };
    }),
};

type IcoOpts = { sizes: number[]; padding: number };
const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256];

const imageToIco: ToolSpec<IcoOpts> = {
  action: "Make ICO",
  defaults: { sizes: [16, 32, 48, 256], padding: 0 },
  Options: ({ options: o, set }) => (
    <>
      <fieldset>
        <legend className="mb-1.5 text-[13px] font-medium text-fg">Sizes inside the .ico</legend>
        <div className="flex flex-wrap gap-1.5">
          {ICO_SIZES.map((s) => {
            const on = o.sizes.includes(s);
            return (
              <button key={s} type="button" aria-pressed={on} onClick={() => set({ sizes: on ? o.sizes.filter((x) => x !== s) : [...o.sizes, s].sort((a, b) => a - b) })} className={on ? "rounded-lg bg-brand-500/15 px-3 py-1.5 text-[13px] font-medium text-brand-300 ring-1 ring-brand-500" : "rounded-lg bg-sunken px-3 py-1.5 text-[13px] text-fg ring-1 ring-line-strong"}>
                {s} px
              </button>
            );
          })}
        </div>
      </fieldset>
      <Slider label="Padding" value={o.padding} onChange={(padding) => set({ padding })} min={0} max={25} format={pct} />
      <Note>Websites need 16, 32 and 48. Windows app and desktop icons use up to 256. Non-square images are centred on a transparent square.</Note>
    </>
  ),
  validate: (_f, o) => (o.sizes.length ? null : "Choose at least one size."),
  run: async (files, o, progress) => {
    const { buildIco } = await import("@/lib/image/ico");
    const out: ToolFile[] = [];
    for (const f of files)
      await withImages([f], progress, async ([img]) => {
        const ico = buildIco(await Promise.all(o.sizes.map(async (size) => ({ size, png: await pngOf(await squareIcon(img, size, o.padding, null)) }))));
        out.push({ name: `${stem(f.name)}.ico`, bytes: ico, type: "image/x-icon" });
      });
    return { files: out, summary: <>Sizes: {o.sizes.join(", ")} px</> };
  },
};

type AppIconOpts = { platforms: "all" | "iOS" | "Android"; background: string; padding: number };

const appIconGenerator: ToolSpec<AppIconOpts> = {
  action: "Make app icons",
  defaults: { platforms: "all", background: "#ffffff", padding: 10 },
  Options: ({ options: o, set }) => (
    <>
      <Segmented label="Platforms" value={o.platforms} onChange={(platforms) => set({ platforms })} options={[{ value: "all", label: "iOS, Android and web" }, { value: "iOS", label: "iOS only" }, { value: "Android", label: "Android only" }]} />
      <ColorField label="Background" value={o.background} onChange={(background) => set({ background })} />
      <Slider label="Padding" value={o.padding} onChange={(padding) => set({ padding })} min={0} max={25} format={pct} />
      <Note>Start from a 1024 × 1024 image. iOS icons must be square with no transparency (iOS rounds the corners itself), so the background colour fills any transparent areas. Files come in a ZIP sorted into ios/, android/ and web/ folders.</Note>
    </>
  ),
  run: async (files, o, progress) =>
    withImages(files.slice(0, 1), progress, async ([img]) => {
      const [{ APP_ICONS }, { exportCanvas }] = await Promise.all([import("@/lib/image/ico"), canvasLib()]);
      const list = APP_ICONS.filter((i) => o.platforms === "all" || i.platform === o.platforms);
      const out: ToolFile[] = [];
      for (const [k, icon] of list.entries()) {
        progress(`${icon.name}…`, 0.5 + (k / list.length) * 0.5);
        out.push(await exportCanvas(await squareIcon(img, icon.size, o.padding, o.background), icon.name, { format: "png", quality: 1 }));
      }
      return { files: out, summary: <>{out.length} icons{img.width < 1024 ? `. Your image is ${img.width} px wide, so the largest icons are scaled up; a 1024 px source looks sharper.` : ""}</> };
    }),
};

// ─── Compare ────────────────────────────────────────────────────────

type CompareOpts = { mode: "highlight" | "difference" | "side"; tolerance: number; color: string };

const imageCompare: ToolSpec<CompareOpts> = {
  action: "Compare",
  minFiles: 2,
  reorderable: true,
  defaults: { mode: "highlight", tolerance: 8, color: "#ff2d55" },
  Options: ({ options: o, set }) => (
    <>
      <Segmented label="Show" value={o.mode} onChange={(mode) => set({ mode })} options={[{ value: "highlight", label: "Highlight changes", hint: "Changed pixels in colour over a faded copy" }, { value: "difference", label: "Difference", hint: "Black where equal, bright where different" }, { value: "side", label: "Side by side" }]} />
      <Slider label="Ignore changes smaller than" value={o.tolerance} onChange={(tolerance) => set({ tolerance })} min={0} max={64} format={(v) => (v ? `${v} of 255 (compression noise)` : "Nothing: exact match")} />
      {o.mode === "highlight" && <ColorField label="Highlight colour" value={o.color} onChange={(color) => set({ color })} />}
      <Note>Compares the first two images. If their sizes differ, the second is scaled to the first. Useful for checking design changes, before-and-after screenshots and visual regressions.</Note>
    </>
  ),
  run: async (files, o, progress) =>
    withImages(files.slice(0, 2), progress, async ([a, b]) => {
      const [{ newCanvas, exportCanvas }, { hexToRgb }] = await Promise.all([canvasLib(), import("@/lib/image/effects")]);
      const W = a.width, H = a.height;
      const read = (img: Decoded) => {
        const c = newCanvas(W, H);
        const ctx = c.getContext("2d", { willReadFrequently: true })!;
        ctx.drawImage(img.source, 0, 0, W, H);
        return ctx.getImageData(0, 0, W, H);
      };
      const A = read(a), B = read(b);
      const out = new ImageData(W, H);
      const hl = hexToRgb(o.color);
      let changed = 0, maxDiff = 0;
      for (let i = 0; i < A.data.length; i += 4) {
        const d = Math.max(Math.abs(A.data[i] - B.data[i]), Math.abs(A.data[i + 1] - B.data[i + 1]), Math.abs(A.data[i + 2] - B.data[i + 2]), Math.abs(A.data[i + 3] - B.data[i + 3]));
        const hit = d > o.tolerance;
        if (hit) changed++;
        if (d > maxDiff) maxDiff = d;
        if (o.mode === "difference") {
          for (let c = 0; c < 3; c++) out.data[i + c] = hit ? Math.min(255, Math.abs(A.data[i + c] - B.data[i + c]) * 3) : 0;
        } else {
          const l = 0.2126 * B.data[i] + 0.7152 * B.data[i + 1] + 0.0722 * B.data[i + 2];
          const faded = 255 - (255 - l) * 0.3;
          for (let c = 0; c < 3; c++) out.data[i + c] = hit ? hl[c] : faded;
        }
        out.data[i + 3] = 255;
      }
      progress("Drawing…", 0.9);
      let canvas: HTMLCanvasElement;
      if (o.mode === "side") {
        const gap = Math.round(W * 0.02);
        canvas = newCanvas(W * 2 + gap, H);
        const ctx = canvas.getContext("2d")!;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, H);
        ctx.drawImage(a.source, 0, 0, W, H);
        ctx.drawImage(b.source, W + gap, 0, W, H);
      } else {
        canvas = newCanvas(W, H);
        canvas.getContext("2d")!.putImageData(out, 0, 0);
      }
      const share = changed / (W * H);
      const r = await exportCanvas(canvas, `compare-${o.mode}.png`, { format: "png", quality: 1 });
      const sizeNote = a.width !== b.width || a.height !== b.height ? ` The images were different sizes (${a.width} × ${a.height} and ${b.width} × ${b.height}).` : "";
      return {
        files: [r],
        summary: changed ? <>{(share * 100).toFixed(share < 0.01 ? 3 : 1)}% of pixels differ ({changed.toLocaleString("en-IN")} pixels; largest change {maxDiff} of 255).{sizeNote}</> : <>The images are identical{o.tolerance ? " within the tolerance" : ""}.{sizeNote}</>,
      };
    }),
};

// ─── ASCII art ──────────────────────────────────────────────────────

type AsciiOpts = { cols: number; ramp: "classic" | "detailed" | "blocks" | "simple"; invert: boolean; output: "text" | "html" };

const imageToAscii: ToolSpec<AsciiOpts> = {
  action: "Make ASCII art",
  defaults: { cols: 100, ramp: "classic", invert: false, output: "text" },
  Options: ({ options: o, set }) => (
    <>
      <Slider label="Characters per line" value={o.cols} onChange={(cols) => set({ cols })} min={20} max={300} step={5} format={(v) => `${v}`} />
      <Segmented label="Characters" value={o.ramp} onChange={(ramp) => set({ ramp })} options={[{ value: "classic", label: "Classic", hint: " .:-=+*#%@" }, { value: "detailed", label: "Detailed", hint: "70 characters" }, { value: "blocks", label: "Blocks", hint: "░▒▓█" }, { value: "simple", label: "Simple", hint: " .oO@" }]} />
      <Toggle label="For dark backgrounds" hint="Bright parts get the dense characters" checked={o.invert} onChange={(invert) => set({ invert })} />
      <Segmented label="Output" value={o.output} onChange={(output) => set({ output })} options={[{ value: "text", label: "Plain text" }, { value: "html", label: "Coloured HTML", hint: "Each character in the photo's colour" }]} />
      <Note>Text characters are about twice as tall as they are wide, so the picture is sampled with that in mind and keeps its shape in a monospaced font.</Note>
    </>
  ),
  run: async (files, o, progress) =>
    withImages(files.slice(0, 1), progress, async ([img]) => {
      const [{ resample }, { toAscii, ASCII_RAMPS }] = await Promise.all([canvasLib(), import("@/lib/image/effects")]);
      const cols = Math.max(10, Math.min(400, Math.round(o.cols)));
      const rows = Math.max(1, Math.round((cols * img.height) / img.width / 2));
      const c = resample(img.source, { sx: 0, sy: 0, sw: img.width, sh: img.height }, cols, rows);
      const d = c.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, cols, rows).data;
      const gray = new Uint8Array(cols * rows);
      for (let p = 0; p < gray.length; p++) {
        const a = d[p * 4 + 3] / 255;
        const l = 0.2126 * d[p * 4] + 0.7152 * d[p * 4 + 1] + 0.0722 * d[p * 4 + 2];
        gray[p] = Math.round(l * a + (o.invert ? 0 : 255) * (1 - a));
      }
      const ramp = ASCII_RAMPS[o.ramp];
      const text = toAscii(gray, cols, ramp, o.invert);
      if (o.output === "text") return { files: [textFile(`${stem(files[0].name)}-ascii.txt`, text)], text: { content: text, filename: `${stem(files[0].name)}-ascii.txt` }, summary: <>{cols} × {rows} characters</> } as ToolResult;
      const chars = [...ramp];
      const esc = (ch: string) => (ch === "<" ? "&lt;" : ch === ">" ? "&gt;" : ch === "&" ? "&amp;" : ch);
      let body = "";
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const p = y * cols + x;
          const t = gray[p] / 255;
          const ch = chars[Math.round((o.invert ? t : 1 - t) * (chars.length - 1))];
          body += ch === " " ? " " : `<span style="color:rgb(${d[p * 4]},${d[p * 4 + 1]},${d[p * 4 + 2]})">${esc(ch)}</span>`;
        }
        body += "\n";
      }
      const html = `<!doctype html>\n<meta charset="utf-8">\n<title>ASCII art</title>\n<pre style="font:10px/1 ui-monospace,Menlo,Consolas,monospace;background:${o.invert ? "#000" : "#fff"};padding:16px;display:inline-block">${body}</pre>\n`;
      return { files: [textFile(`${stem(files[0].name)}-ascii.html`, html, "text/html")], text: { content: text, filename: `${stem(files[0].name)}-ascii.txt` }, summary: <>{cols} × {rows} characters. Open the HTML file to see it in colour.</> } as ToolResult;
    }),
};

export const COMPOSE_SPECS = {
  "color-extractor": paletteTool("extract"),
  "image-palette": paletteTool("palette"),
  "image-split": imageSplit,
  "screenshot-stitch-vertical": stitch("vertical"),
  "screenshot-stitch-horizontal": stitch("horizontal"),
  "sprite-sheet-generator": spriteSheet,
  "gif-maker": gifMaker("Make GIF"),
  "images-to-gif": gifMaker("Turn into GIF"),
  "gif-frames": gifFrameExtractor,
  "favicon-generator": faviconGenerator,
  "image-to-ico": imageToIco,
  "app-icon-generator": appIconGenerator,
  "image-compare": imageCompare,
  "image-to-ascii": imageToAscii,
} as unknown as Record<string, ToolSpec<never>>;

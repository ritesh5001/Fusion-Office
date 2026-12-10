"use client";

/**
 * CSS design generators (lib/tools/engines/cssgen.ts): box and text shadows,
 * border radius, glassmorphism, neumorphism, neo-brutalism, buttons, blobs,
 * SVG grain and CSS grid layouts. Live preview, CSS and Tailwind to copy.
 */
import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { Plus, Shuffle, Trash2 } from "lucide-react";
import type { ToolDef } from "@/lib/tools/registry";
import { blobRadius, boxShadowCss, brutalCss, buttonCss, cssToStyle, extrude, glassCss, glassTailwind, glow, gridCss, gridTailwind, grainSvg, parseAreas, radiusShorthand, radiusTailwind, ruleBody, smoothShadow, softUi, svgDataUrl, textShadowCss, type ButtonOpts, type ButtonStyle, type Corners, type GlassOpts, type GridOpts, type ShadowLayer, type SoftOpts, type SoftShape, type TextShadowLayer } from "@/lib/tools/engines/cssgen";
import { ColorField, NumberField, Segmented, Select, Slider, TextArea, TextInput, Toggle } from "../controls";
import { StudioShell, type CodeTab } from "../shells/StudioShell";
import { PresetChips } from "../shells/CalcShell";

/** Indents a declaration list into a rule. */
const rule = (sel: string, body: string) => `${sel} {\n${body.split("\n").map((l) => `  ${l}`).join("\n")}\n}`;

const Stage = ({ children, bg = "checker", className = "" }: { children: ReactNode; bg?: "checker" | string; className?: string }) => (
  <div
    className={`flex min-h-[320px] items-center justify-center overflow-hidden rounded-xl p-8 ring-1 ring-line ${className}`}
    style={bg === "checker" ? { background: "#f4f5f7" } : { background: bg }}
  >
    {children}
  </div>
);

function useSet<T>(initial: T) {
  const [o, setO] = useState<T>(initial);
  return [o, (p: Partial<T>) => setO((x) => ({ ...x, ...p })), setO] as const;
}

// ── Box shadow ──────────────────────────────────────────────────────────────

const layer = (p: Partial<ShadowLayer> = {}): ShadowLayer => ({ x: 0, y: 8, blur: 24, spread: 0, color: "#0f172a", alpha: 0.18, inset: false, ...p });

const SHADOW_PRESETS: { label: string; value: ShadowLayer[] }[] = [
  { label: "Soft", value: [layer({ y: 1, blur: 3, alpha: 0.12 }), layer({ y: 8, blur: 24, alpha: 0.12 })] },
  { label: "Layered", value: smoothShadow({ layers: 5, distance: 24, blur: 48, alpha: 0.22, color: "#0f172a", angle: 90 }) },
  { label: "Sharp", value: [layer({ x: 6, y: 6, blur: 0, alpha: 1 })] },
  { label: "Floating", value: [layer({ y: 30, blur: 60, spread: -12, alpha: 0.35 })] },
  { label: "Inner", value: [layer({ y: 2, blur: 6, alpha: 0.25, inset: true })] },
  { label: "Glow", value: [layer({ y: 0, blur: 32, spread: 2, color: "#7f5af0", alpha: 0.6 })] },
];

function ShadowStudio() {
  const [layers, setLayers] = useState<ShadowLayer[]>(SHADOW_PRESETS[0].value);
  const [box, setBox] = useSet({ bg: "#ffffff", stage: "#f1f5f9", radius: 16 });
  const [open, setOpen] = useState(0);
  const set = (i: number, p: Partial<ShadowLayer>) => setLayers((ls) => ls.map((l, j) => (j === i ? { ...l, ...p } : l)));
  const css = boxShadowCss(layers);
  const cur = layers[Math.min(open, layers.length - 1)];
  return (
    <StudioShell
      controls={
        <>
          <PresetChips label="Start from" items={SHADOW_PRESETS} onPick={(v) => (setLayers(v), setOpen(0))} />
          <div>
            <span className="mb-2 block text-[13px] font-medium text-fg">Layers</span>
            <div className="flex flex-wrap gap-1.5">
              {layers.map((_, i) => (
                <button key={i} type="button" onClick={() => setOpen(i)} className={`rounded-md px-2.5 py-1 text-[12.5px] ring-1 ring-inset ${i === open ? "bg-brand-500/15 text-fg ring-brand-500" : "text-fg-muted ring-line-strong"}`}>
                  Layer {i + 1}
                </button>
              ))}
              <button type="button" disabled={layers.length >= 8} onClick={() => (setLayers([...layers, layer()]), setOpen(layers.length))} className="btn btn-secondary btn-sm">
                <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add
              </button>
            </div>
          </div>
          {cur && (
            <>
              <div className="grid grid-cols-2 gap-4">
                <Slider label="Across" value={cur.x} onChange={(x) => set(open, { x })} min={-60} max={60} format={(v) => `${v}px`} />
                <Slider label="Down" value={cur.y} onChange={(y) => set(open, { y })} min={-60} max={60} format={(v) => `${v}px`} />
                <Slider label="Blur" value={cur.blur} onChange={(blur) => set(open, { blur })} min={0} max={120} format={(v) => `${v}px`} />
                <Slider label="Spread" value={cur.spread} onChange={(spread) => set(open, { spread })} min={-40} max={40} format={(v) => `${v}px`} />
              </div>
              <Slider label="Opacity" value={Math.round(cur.alpha * 100)} onChange={(v) => set(open, { alpha: v / 100 })} min={0} max={100} format={(v) => `${v}%`} />
              <ColorField label="Shadow colour" value={cur.color} onChange={(color) => set(open, { color })} />
              <Toggle label="Inner shadow (inset)" checked={cur.inset} onChange={(inset) => set(open, { inset })} />
              <button type="button" disabled={layers.length <= 1} onClick={() => (setLayers(layers.filter((_, j) => j !== open)), setOpen(0))} className="btn btn-ghost btn-sm">
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Remove this layer
              </button>
            </>
          )}
          <hr className="border-line" />
          <ColorField label="Box colour" value={box.bg} onChange={(bg) => setBox({ bg })} />
          <ColorField label="Page colour" value={box.stage} onChange={(stage) => setBox({ stage })} />
          <Slider label="Corner radius" value={box.radius} onChange={(radius) => setBox({ radius })} min={0} max={80} format={(v) => `${v}px`} />
        </>
      }
      preview={
        <Stage bg={box.stage}>
          <div className="h-44 w-64" style={{ background: box.bg, borderRadius: box.radius, boxShadow: css }} />
        </Stage>
      }
      tabs={[
        { label: "CSS", code: rule(".card", `box-shadow: ${css};\nborder-radius: ${box.radius}px;`) },
        { label: "Tailwind", code: `shadow-[${css.replace(/\n\s*/g, "").replace(/,\s*/g, ",").replace(/ /g, "_")}]` },
      ]}
    />
  );
}

// ── Border radius ───────────────────────────────────────────────────────────

function RadiusStudio() {
  const [c, set] = useSet<Corners & { linked: boolean; unit: "px" | "%"; w: number; h: number }>({ tl: 24, tr: 24, br: 24, bl: 24, linked: true, unit: "px", w: 260, h: 180 });
  const setCorner = (k: keyof Corners, v: number) => set(c.linked ? { tl: v, tr: v, br: v, bl: v } : { [k]: v });
  const short = radiusShorthand(c, c.unit);
  const max = c.unit === "%" ? 50 : 150;
  return (
    <StudioShell
      controls={
        <>
          <PresetChips
            label="Start from"
            items={[
              { label: "Card", value: { tl: 16, tr: 16, br: 16, bl: 16, linked: true, unit: "px" as const } },
              { label: "Pill", value: { tl: 999, tr: 999, br: 999, bl: 999, linked: true, unit: "px" as const } },
              { label: "Leaf", value: { tl: 60, tr: 0, br: 60, bl: 0, linked: false, unit: "px" as const } },
              { label: "Tab", value: { tl: 16, tr: 16, br: 0, bl: 0, linked: false, unit: "px" as const } },
              { label: "Circle", value: { tl: 50, tr: 50, br: 50, bl: 50, linked: true, unit: "%" as const } },
            ]}
            onPick={(v) => set(v)}
          />
          <Segmented label="Unit" value={c.unit} onChange={(unit) => set({ unit })} options={[{ value: "px", label: "px" }, { value: "%", label: "%" }]} />
          <Toggle label="Same for all corners" checked={c.linked} onChange={(linked) => set(linked ? { linked, tr: c.tl, br: c.tl, bl: c.tl } : { linked })} />
          <div className="grid grid-cols-2 gap-4">
            <Slider label="Top left" value={Math.min(c.tl, max)} onChange={(v) => setCorner("tl", v)} min={0} max={max} format={(v) => `${v}${c.unit}`} />
            <Slider label="Top right" value={Math.min(c.tr, max)} onChange={(v) => setCorner("tr", v)} min={0} max={max} format={(v) => `${v}${c.unit}`} />
            <Slider label="Bottom left" value={Math.min(c.bl, max)} onChange={(v) => setCorner("bl", v)} min={0} max={max} format={(v) => `${v}${c.unit}`} />
            <Slider label="Bottom right" value={Math.min(c.br, max)} onChange={(v) => setCorner("br", v)} min={0} max={max} format={(v) => `${v}${c.unit}`} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="Preview width" value={c.w} onChange={(w) => set({ w })} min={40} max={600} suffix="px" />
            <NumberField label="Preview height" value={c.h} onChange={(h) => set({ h })} min={40} max={400} suffix="px" />
          </div>
        </>
      }
      preview={
        <Stage>
          <div style={{ width: Math.min(560, c.w), height: Math.min(380, c.h), borderRadius: short, background: "linear-gradient(135deg, #7f5af0, #2cb67d)" }} />
        </Stage>
      }
      tabs={[
        { label: "CSS", code: `border-radius: ${short};` },
        ...(c.unit === "px" ? [{ label: "Tailwind", code: radiusTailwind(c) }] : []),
        { label: "Longhand", code: `border-top-left-radius: ${c.tl}${c.unit};\nborder-top-right-radius: ${c.tr}${c.unit};\nborder-bottom-right-radius: ${c.br}${c.unit};\nborder-bottom-left-radius: ${c.bl}${c.unit};` },
      ]}
    />
  );
}

// ── Text shadow ─────────────────────────────────────────────────────────────

type TextStyle = "drop" | "extrude" | "neon" | "outline" | "brutal" | "long";

function textLayers(o: { style: TextStyle; color: string; depth: number; blur: number; angle: number; fade: boolean }): TextShadowLayer[] {
  switch (o.style) {
    case "drop":
      return [{ x: 0, y: 2, blur: o.blur, color: o.color, alpha: 0.45 }];
    case "extrude":
      return extrude(o.depth, o.angle, o.color, o.fade);
    case "long":
      return extrude(o.depth * 4, o.angle, o.color, true);
    case "neon":
      return glow(o.color, o.blur + 6);
    case "outline":
      return [-1, 1].flatMap((x) => [-1, 1].map((y) => ({ x: x * (o.depth / 4), y: y * (o.depth / 4), blur: 0, color: o.color, alpha: 1 })));
    case "brutal":
      return [{ x: o.depth / 2, y: o.depth / 2, blur: 0, color: o.color, alpha: 1 }];
  }
}

function TextShadowStudio() {
  const [o, set] = useSet({ style: "extrude" as TextStyle, color: "#7f5af0", ink: "#ffffff", bg: "#16161a", text: "Fusion", size: 88, depth: 8, blur: 8, angle: 45, fade: true });
  const css = textShadowCss(textLayers(o));
  return (
    <StudioShell
      controls={
        <>
          <Select
            label="Style"
            value={o.style}
            onChange={(style) => set({ style })}
            options={[
              { value: "drop", label: "Drop shadow" },
              { value: "extrude", label: "3D extrude" },
              { value: "long", label: "Long shadow" },
              { value: "neon", label: "Neon glow" },
              { value: "outline", label: "Outline" },
              { value: "brutal", label: "Neo-brutal offset" },
            ]}
          />
          <TextInput label="Preview text" value={o.text} onChange={(text) => set({ text })} />
          <Slider label="Font size" value={o.size} onChange={(size) => set({ size })} min={24} max={160} format={(v) => `${v}px`} />
          {o.style !== "drop" && o.style !== "neon" && <Slider label={o.style === "outline" ? "Outline width" : "Depth"} value={o.depth} onChange={(depth) => set({ depth })} min={1} max={24} format={(v) => `${v}px`} />}
          {(o.style === "drop" || o.style === "neon") && <Slider label="Blur" value={o.blur} onChange={(blur) => set({ blur })} min={0} max={40} format={(v) => `${v}px`} />}
          {(o.style === "extrude" || o.style === "long") && <Slider label="Direction" value={o.angle} onChange={(angle) => set({ angle })} min={0} max={360} format={(v) => `${v}°`} />}
          {o.style === "extrude" && <Toggle label="Fade toward the back" checked={o.fade} onChange={(fade) => set({ fade })} />}
          <ColorField label="Shadow colour" value={o.color} onChange={(color) => set({ color })} />
          <ColorField label="Text colour" value={o.ink} onChange={(ink) => set({ ink })} />
          <ColorField label="Background" value={o.bg} onChange={(bg) => set({ bg })} />
        </>
      }
      preview={
        <Stage bg={o.bg}>
          <span style={{ fontSize: o.size, fontWeight: 900, lineHeight: 1, color: o.ink, textShadow: css, fontFamily: "system-ui, sans-serif", wordBreak: "break-word", textAlign: "center" }}>{o.text || "Aa"}</span>
        </Stage>
      }
      tabs={[{ label: "CSS", code: rule(".title", `color: ${o.ink};\ntext-shadow: ${css};`) }]}
    />
  );
}

// ── Glassmorphism ───────────────────────────────────────────────────────────

const BACKDROP = "radial-gradient(circle at 20% 30%, #7f5af0 0, transparent 40%), radial-gradient(circle at 80% 20%, #2cb67d 0, transparent 35%), radial-gradient(circle at 60% 80%, #ff8906 0, transparent 40%), #16161a";

function GlassStudio() {
  const [o, set] = useSet<GlassOpts>({ tint: "#ffffff", opacity: 15, blur: 14, saturation: 160, border: 30, radius: 20, shadow: true });
  const css = glassCss(o);
  return (
    <StudioShell
      controls={
        <>
          <ColorField label="Glass tint" value={o.tint} onChange={(tint) => set({ tint })} />
          <Slider label="Tint opacity" value={o.opacity} onChange={(opacity) => set({ opacity })} min={0} max={80} format={(v) => `${v}%`} />
          <Slider label="Blur" value={o.blur} onChange={(blur) => set({ blur })} min={0} max={40} format={(v) => `${v}px`} />
          <Slider label="Saturation" value={o.saturation} onChange={(saturation) => set({ saturation })} min={100} max={250} format={(v) => `${v}%`} />
          <Slider label="Border opacity" value={o.border} onChange={(border) => set({ border })} min={0} max={100} format={(v) => `${v}%`} />
          <Slider label="Corner radius" value={o.radius} onChange={(radius) => set({ radius })} min={0} max={48} format={(v) => `${v}px`} />
          <Toggle label="Soft shadow" checked={o.shadow} onChange={(shadow) => set({ shadow })} />
          <p className="text-[12.5px] leading-relaxed text-fg-muted">Glass only shows over something colourful. Check that text on it still has enough contrast; a slightly darker tint helps.</p>
        </>
      }
      preview={
        <Stage bg={BACKDROP}>
          <div className="w-72 p-6 text-white" style={cssToStyle(css) as CSSProperties}>
            <p className="text-[13px] opacity-80">Balance</p>
            <p className="mt-1 text-[28px] font-semibold">₹ 1,24,580</p>
            <p className="mt-6 font-mono text-[13px] tracking-widest opacity-80">•••• 4821</p>
          </div>
        </Stage>
      }
      tabs={[
        { label: "CSS", code: rule(".glass", css) },
        { label: "Tailwind", code: glassTailwind(o) },
      ]}
    />
  );
}

// ── Neumorphism ─────────────────────────────────────────────────────────────

function SoftStudio() {
  const [o, set] = useSet<SoftOpts & { size: number }>({ color: "#e0e5ec", distance: 12, blur: 24, intensity: 9, radius: 32, shape: "flat", light: 0, size: 200 });
  const r = softUi(o);
  return (
    <StudioShell
      controls={
        <>
          <ColorField label="Surface colour" value={o.color} onChange={(color) => set({ color })} />
          <Segmented<SoftShape>
            label="Shape"
            value={o.shape}
            onChange={(shape) => set({ shape })}
            options={[
              { value: "flat", label: "Flat" },
              { value: "concave", label: "Concave" },
              { value: "convex", label: "Convex" },
              { value: "pressed", label: "Pressed" },
            ]}
          />
          <Segmented
            label="Light from"
            value={o.light}
            onChange={(light) => set({ light })}
            options={[
              { value: 0, label: "↖ Top left" },
              { value: 90, label: "↗ Top right" },
              { value: 180, label: "↘ Bottom right" },
              { value: 270, label: "↙ Bottom left" },
            ]}
          />
          <Slider label="Size" value={o.size} onChange={(size) => set({ size, distance: Math.round(size / 16), blur: Math.round(size / 8) })} min={60} max={300} format={(v) => `${v}px`} />
          <Slider label="Distance" value={o.distance} onChange={(distance) => set({ distance })} min={1} max={50} format={(v) => `${v}px`} />
          <Slider label="Blur" value={o.blur} onChange={(blur) => set({ blur })} min={0} max={100} format={(v) => `${v}px`} />
          <Slider label="Intensity" value={o.intensity} onChange={(intensity) => set({ intensity })} min={2} max={25} format={(v) => `${v}`} />
          <Slider label="Corner radius" value={o.radius} onChange={(radius) => set({ radius })} min={0} max={150} format={(v) => `${v}px`} />
          <p className="text-[12.5px] leading-relaxed text-fg-muted">Soft UI has low contrast by design. Use it for surfaces, not for the only cue that a control is a button.</p>
        </>
      }
      preview={
        <Stage bg={o.color}>
          <div style={{ width: o.size, height: o.size, ...(cssToStyle(r.css) as CSSProperties) }} />
        </Stage>
      }
      tabs={[{ label: "CSS", code: rule(".soft", r.css) }]}
    />
  );
}

// ── Neo-brutalism ───────────────────────────────────────────────────────────

function BrutalStudio() {
  const [o, set] = useSet({ bg: "#ffde59", ink: "#111111", border: 3, offset: 6, radius: 8, hover: true, page: "#fdf6e3" });
  const css = brutalCss(o);
  const [hover, setHover] = useState(false);
  const base = cssToStyle(ruleBody(css, ".card"));
  const hov = o.hover && hover ? cssToStyle(ruleBody(css, ".card:hover")) : {};
  return (
    <StudioShell
      controls={
        <>
          <PresetChips
            label="Colours"
            items={[
              { label: "Yellow", value: { bg: "#ffde59", page: "#fdf6e3" } },
              { label: "Pink", value: { bg: "#ff90e8", page: "#fff4fb" } },
              { label: "Mint", value: { bg: "#7df9c2", page: "#effff7" } },
              { label: "Sky", value: { bg: "#90d5ff", page: "#f0f9ff" } },
              { label: "Orange", value: { bg: "#ff914d", page: "#fff4ec" } },
            ]}
            onPick={(v) => set(v)}
          />
          <ColorField label="Fill" value={o.bg} onChange={(bg) => set({ bg })} />
          <ColorField label="Ink (border, text, shadow)" value={o.ink} onChange={(ink) => set({ ink })} />
          <ColorField label="Page" value={o.page} onChange={(page) => set({ page })} />
          <Slider label="Border" value={o.border} onChange={(border) => set({ border })} min={1} max={8} format={(v) => `${v}px`} />
          <Slider label="Shadow offset" value={o.offset} onChange={(offset) => set({ offset })} min={0} max={16} format={(v) => `${v}px`} />
          <Slider label="Corner radius" value={o.radius} onChange={(radius) => set({ radius })} min={0} max={32} format={(v) => `${v}px`} />
          <Toggle label="Hover and press states" checked={o.hover} onChange={(h) => set({ hover: h })} />
        </>
      }
      preview={
        <Stage bg={o.page}>
          <div onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} className="w-72 cursor-pointer p-6" style={{ ...(base as CSSProperties), ...(hov as CSSProperties) }}>
            <p className="text-[22px] font-black leading-tight">Ship it today</p>
            <p className="mt-2 text-[14px] leading-relaxed">Thick borders, flat colours and a hard shadow. Hover to see it lift.</p>
          </div>
        </Stage>
      }
      tabs={[{ label: "CSS", code: css }]}
    />
  );
}

// ── Buttons ─────────────────────────────────────────────────────────────────

function ButtonStudio() {
  const [o, set] = useSet<ButtonOpts & { label: string }>({ style: "solid", color: "#2563eb", color2: "#7c3aed", text: "", padX: 22, padY: 12, radius: 10, size: 16, weight: 600, shadow: true, label: "Get started" });
  const [state, setState] = useState<"" | ":hover" | ":active" | ":focus-visible">("");
  const css = buttonCss(o);
  const style = { ...cssToStyle(ruleBody(css, ".btn")), ...(state ? cssToStyle(ruleBody(css, `.btn${state}`)) : {}) } as CSSProperties;
  return (
    <StudioShell
      controls={
        <>
          <Select<ButtonStyle>
            label="Style"
            value={o.style}
            onChange={(style) => set({ style })}
            options={[
              { value: "solid", label: "Solid" },
              { value: "outline", label: "Outline" },
              { value: "soft", label: "Soft (tinted)" },
              { value: "ghost", label: "Ghost" },
              { value: "gradient", label: "Gradient" },
              { value: "brutal", label: "Neo-brutal" },
            ]}
          />
          <TextInput label="Label" value={o.label} onChange={(label) => set({ label })} />
          <ColorField label="Colour" value={o.color} onChange={(color) => set({ color })} />
          {o.style === "gradient" && <ColorField label="Second colour" value={o.color2} onChange={(color2) => set({ color2 })} />}
          <div className="grid grid-cols-2 gap-4">
            <Slider label="Padding across" value={o.padX} onChange={(padX) => set({ padX })} min={6} max={48} format={(v) => `${v}px`} />
            <Slider label="Padding down" value={o.padY} onChange={(padY) => set({ padY })} min={4} max={28} format={(v) => `${v}px`} />
            <Slider label="Font size" value={o.size} onChange={(size) => set({ size })} min={12} max={24} format={(v) => `${v}px`} />
            <Slider label="Radius" value={o.radius} onChange={(radius) => set({ radius })} min={0} max={40} format={(v) => `${v}px`} />
          </div>
          <Segmented label="Weight" value={o.weight} onChange={(weight) => set({ weight })} options={[{ value: 500, label: "Medium" }, { value: 600, label: "Semibold" }, { value: 700, label: "Bold" }]} />
          {(o.style === "solid" || o.style === "gradient") && <Toggle label="Shadow" checked={o.shadow} onChange={(shadow) => set({ shadow })} />}
          <Segmented
            label="Preview state"
            value={state}
            onChange={setState}
            options={[
              { value: "", label: "Normal" },
              { value: ":hover", label: "Hover" },
              { value: ":active", label: "Pressed" },
              { value: ":focus-visible", label: "Focus" },
            ]}
          />
        </>
      }
      preview={
        <Stage>
          <button type="button" style={style}>
            {o.label || "Button"}
          </button>
        </Stage>
      }
      tabs={[
        { label: "CSS", code: css },
        { label: "HTML", code: `<button class="btn" type="button">${o.label || "Button"}</button>` },
      ]}
    />
  );
}

// ── Blobs ───────────────────────────────────────────────────────────────────

function BlobStudio() {
  const [o, set] = useSet({ seed: 7, wobble: 55, size: 260, c1: "#7f5af0", c2: "#2cb67d", gradient: true, animate: false });
  const r = blobRadius(o.seed, o.wobble);
  const r2 = blobRadius(o.seed + 1, o.wobble);
  const bg = o.gradient ? `linear-gradient(135deg, ${o.c1}, ${o.c2})` : o.c1;
  const anim = o.animate ? `\n  animation: blob 8s ease-in-out infinite alternate;` : "";
  const code = `.blob {\n  width: ${o.size}px;\n  aspect-ratio: 1;\n  background: ${bg};\n  border-radius: ${r};${anim}\n}${o.animate ? `\n\n@keyframes blob {\n  to { border-radius: ${r2}; }\n}\n\n@media (prefers-reduced-motion: reduce) {\n  .blob { animation: none; }\n}` : ""}`;
  return (
    <StudioShell
      controls={
        <>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => set({ seed: Math.floor(Math.random() * 1e6) })}>
            <Shuffle className="h-3.5 w-3.5" aria-hidden="true" /> New shape
          </button>
          <Slider label="Wobble" value={o.wobble} onChange={(wobble) => set({ wobble })} min={0} max={100} format={(v) => `${v}%`} />
          <Slider label="Size" value={o.size} onChange={(size) => set({ size })} min={80} max={360} format={(v) => `${v}px`} />
          <ColorField label="Colour" value={o.c1} onChange={(c1) => set({ c1 })} />
          <Toggle label="Gradient" checked={o.gradient} onChange={(gradient) => set({ gradient })} />
          {o.gradient && <ColorField label="Second colour" value={o.c2} onChange={(c2) => set({ c2 })} />}
          <Toggle label="Morph animation" hint="Respects reduced-motion settings" checked={o.animate} onChange={(animate) => set({ animate })} />
        </>
      }
      preview={
        <Stage>
          <style>{`@keyframes fo-blob{to{border-radius:${r2}}}`}</style>
          <div style={{ width: o.size, aspectRatio: "1", background: bg, borderRadius: r, animation: o.animate ? "fo-blob 8s ease-in-out infinite alternate" : undefined, transition: "border-radius .6s" }} />
        </Stage>
      }
      tabs={[{ label: "CSS", code }]}
    />
  );
}

// ── Grain ───────────────────────────────────────────────────────────────────

function NoiseStudio() {
  const [o, set] = useSet({ frequency: 0.75, octaves: 3, opacity: 35, size: 220, mono: true, base: "#7f5af0", overlay: true });
  const svg = grainSvg(o);
  const url = svgDataUrl(svg);
  const css = o.overlay ? `.grain {\n  position: relative;\n  isolation: isolate;\n  background: ${o.base};\n}\n\n.grain::after {\n  content: "";\n  position: absolute;\n  inset: 0;\n  z-index: -1;\n  background-image: ${url};\n  mix-blend-mode: overlay;\n  pointer-events: none;\n}` : `.grain {\n  background-color: ${o.base};\n  background-image: ${url};\n}`;
  return (
    <StudioShell
      controls={
        <>
          <Slider label="Grain size (frequency)" value={o.frequency} onChange={(frequency) => set({ frequency })} min={0.2} max={2} step={0.05} format={(v) => v.toFixed(2)} />
          <Slider label="Detail (octaves)" value={o.octaves} onChange={(octaves) => set({ octaves })} min={1} max={6} />
          <Slider label="Strength" value={o.opacity} onChange={(opacity) => set({ opacity })} min={5} max={100} format={(v) => `${v}%`} />
          <Slider label="Tile size" value={o.size} onChange={(size) => set({ size })} min={60} max={400} step={10} format={(v) => `${v}px`} />
          <Toggle label="Black and white grain" checked={o.mono} onChange={(mono) => set({ mono })} />
          <Toggle label="Blend over the colour (overlay)" checked={o.overlay} onChange={(overlay) => set({ overlay })} />
          <ColorField label="Base colour" value={o.base} onChange={(base) => set({ base })} />
          <p className="text-[12.5px] leading-relaxed text-fg-muted">The grain is an SVG filter, so it stays sharp at any size and weighs about {Math.round(url.length / 10) * 10} bytes as CSS, against tens of KB for a PNG texture.</p>
        </>
      }
      preview={
        <div className="relative isolate h-[320px] overflow-hidden rounded-xl ring-1 ring-line" style={{ background: o.base }}>
          <div className="absolute inset-0" style={{ backgroundImage: url, mixBlendMode: o.overlay ? "overlay" : undefined }} />
        </div>
      }
      tabs={[
        { label: "CSS", code: css },
        { label: "SVG", code: svg },
      ]}
    />
  );
}

// ── Grid ────────────────────────────────────────────────────────────────────

const AREA_COLORS = ["#7f5af0", "#2cb67d", "#ff8906", "#3da9fc", "#ef4565", "#f9bc60", "#00ebc7", "#e53170"];

function GridStudio() {
  const [o, set] = useSet<GridOpts>({ mode: "tracks", columns: ["240px", "1fr", "1fr"], rows: ["auto", "1fr", "auto"], min: 220, colGap: 16, rowGap: 16, items: 6, areas: "head head head\nside main main\nfoot foot foot" });
  const [colText, setColText] = useState(o.columns.join(" "));
  const [rowText, setRowText] = useState(o.rows.join(" "));
  const areas = o.mode === "tracks" && o.areas.trim() ? parseAreas(o.areas) : null;
  const names = useMemo(() => (areas ? [...new Set(areas.flat().filter((n) => !/^\.+$/.test(n)))] : []), [areas]);
  const css = gridCss(o);
  const container = cssToStyle(css.slice(css.indexOf("{") + 1, css.indexOf("}"))) as CSSProperties;
  const html = names.length ? `<div class="grid">\n${names.map((n) => `  <div class="${n}">${n}</div>`).join("\n")}\n</div>` : `<div class="grid">\n${Array.from({ length: o.items }, (_, i) => `  <div>${i + 1}</div>`).join("\n")}\n</div>`;
  const tabs: CodeTab[] = [
    { label: "CSS", code: css },
    { label: "HTML", code: html },
    ...(names.length ? [] : [{ label: "Tailwind", code: `<div class="${gridTailwind(o)}">…</div>` }]),
  ];
  return (
    <StudioShell
      controls={
        <>
          <Segmented<GridOpts["mode"]>
            label="Columns"
            value={o.mode}
            onChange={(mode) => set({ mode })}
            options={[
              { value: "tracks", label: "Fixed tracks" },
              { value: "auto-fit", label: "Responsive (auto-fit)", hint: "Stretch to fill" },
              { value: "auto-fill", label: "Responsive (auto-fill)", hint: "Keep empty slots" },
            ]}
          />
          {o.mode === "tracks" ? (
            <TextInput label="Column sizes" hint="Space separated: 1fr, 240px, auto, minmax(200px, 1fr)" value={colText} onChange={(v) => (setColText(v), set({ columns: v.match(/minmax\([^)]*\)|fit-content\([^)]*\)|[^\s]+/g) ?? [] }))} />
          ) : (
            <Slider label="Smallest column" value={o.min} onChange={(min) => set({ min })} min={80} max={480} step={10} format={(v) => `${v}px`} />
          )}
          <TextInput label="Row sizes (optional)" hint="Leave empty to size rows by content" value={rowText} onChange={(v) => (setRowText(v), set({ rows: v.match(/minmax\([^)]*\)|[^\s]+/g) ?? [] }))} />
          <div className="grid grid-cols-2 gap-4">
            <Slider label="Column gap" value={o.colGap} onChange={(colGap) => set({ colGap })} min={0} max={64} format={(v) => `${v}px`} />
            <Slider label="Row gap" value={o.rowGap} onChange={(rowGap) => set({ rowGap })} min={0} max={64} format={(v) => `${v}px`} />
          </div>
          {o.mode === "tracks" && <TextArea label="Named areas (optional)" hint="One row per line; repeat a name to span; “.” leaves a cell empty" value={o.areas} onChange={(areas) => set({ areas })} rows={4} />}
          {o.mode === "tracks" && o.areas.trim() && !areas && <p className="text-[12.5px] text-red-300">Each row needs the same number of cells, and each area must be a rectangle.</p>}
          {!names.length && <Slider label="Items in the preview" value={o.items} onChange={(items) => set({ items })} min={1} max={24} />}
        </>
      }
      preview={
        <div className="min-h-[320px] overflow-auto rounded-xl bg-[#f4f5f7] p-4 ring-1 ring-line">
          <div style={{ ...container, minHeight: 280 }}>
            {(names.length ? names : Array.from({ length: o.items }, (_, i) => String(i + 1))).map((n, i) => (
              <div key={n} className="flex min-h-[56px] items-center justify-center rounded-lg font-mono text-[13px] font-semibold text-white" style={{ background: AREA_COLORS[i % AREA_COLORS.length], gridArea: names.length ? n : undefined }}>
                {n}
              </div>
            ))}
          </div>
        </div>
      }
      tabs={tabs}
    />
  );
}

const STUDIOS: Record<string, () => React.JSX.Element> = {
  "css-shadow": ShadowStudio,
  "border-radius": RadiusStudio,
  "text-shadow-generator": TextShadowStudio,
  "glassmorphism-generator": GlassStudio,
  "neumorphism-generator": SoftStudio,
  "neo-brutalism-generator": BrutalStudio,
  "css-button-generator": ButtonStudio,
  "css-blob-generator": BlobStudio,
  "css-noise-generator": NoiseStudio,
  "css-grid-builder": GridStudio,
};

export default function CssStudioTools({ tool }: { tool: ToolDef }) {
  const S = STUDIOS[tool.slug];
  return S ? <S /> : null;
}

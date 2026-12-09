"use client";

/** CSS generators (lib/tools/engines/gradient.ts). Gradients first; shadows, borders and the rest reuse this module. */
import { useState } from "react";
import { Download, Plus, Trash2 } from "lucide-react";
import { PRESETS, farthestCorner, gradientCss, linearLine, tailwindClass, type Gradient, type GradientKind, type Stop } from "@/lib/tools/engines/gradient";
import { downloadFile } from "@/lib/tools/files";
import type { ToolDef } from "@/lib/tools/registry";
import { Segmented, Slider } from "../controls";
import { StudioShell } from "../shells/StudioShell";
import { PresetChips } from "../shells/CalcShell";

const SIZES = [
  { label: "1920 × 1080", w: 1920, h: 1080 },
  { label: "1080 × 1080", w: 1080, h: 1080 },
  { label: "1080 × 1920", w: 1080, h: 1920 },
];

/** Draw the gradient on a canvas the way CSS would and save it as PNG. */
async function savePng(g: Gradient, w: number, h: number) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  const cx = (g.x / 100) * w;
  const cy = (g.y / 100) * h;
  let fill: CanvasGradient;
  if (g.kind === "linear") {
    const l = linearLine(g.angle, w, h);
    fill = ctx.createLinearGradient(l.x0, l.y0, l.x1, l.y1);
  } else if (g.kind === "conic") {
    // CSS starts at the top; canvas starts at 3 o'clock.
    fill = ctx.createConicGradient(((g.angle - 90) * Math.PI) / 180, cx, cy);
  } else if (g.shape === "circle") {
    fill = ctx.createRadialGradient(cx, cy, 0, cx, cy, farthestCorner(cx, cy, w, h));
  } else {
    // An ellipse reaching the farthest corner: scale a circle by the box's proportions.
    const rx = Math.SQRT2 * Math.max(cx, w - cx);
    const ry = Math.SQRT2 * Math.max(cy, h - cy);
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    ctx.translate(-cx, -cy);
    fill = ctx.createRadialGradient(cx, cy, 0, cx, cy, rx);
  }
  for (const s of [...g.stops].sort((a, b) => a.at - b.at)) fill.addColorStop(Math.min(1, Math.max(0, s.at / 100)), s.color);
  ctx.fillStyle = fill;
  ctx.fillRect(-w, -h, w * 3, h * 3);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
  if (blob) downloadFile({ name: `gradient-${w}x${h}.png`, bytes: new Uint8Array(await blob.arrayBuffer()), type: "image/png" });
}

function GradientGenerator() {
  const [g, setG] = useState<Gradient>(PRESETS[0].gradient);
  const [size, setSize] = useState(0);
  const set = (patch: Partial<Gradient>) => setG((x) => ({ ...x, ...patch }));
  const setStop = (i: number, patch: Partial<Stop>) => set({ stops: g.stops.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  const css = gradientCss(g);

  return (
    <StudioShell
      controls={
        <>
          <PresetChips label="Start from" items={PRESETS.map((p) => ({ label: p.name, value: p.gradient }))} onPick={setG} />
          <Segmented<GradientKind>
            label="Type"
            value={g.kind}
            onChange={(kind) => set({ kind })}
            options={[
              { value: "linear", label: "Linear" },
              { value: "radial", label: "Radial" },
              { value: "conic", label: "Conic" },
            ]}
          />
          {g.kind !== "radial" && <Slider label={g.kind === "linear" ? "Angle" : "Start angle"} value={g.angle} onChange={(angle) => set({ angle })} min={0} max={360} format={(v) => `${v}°`} />}
          {g.kind === "radial" && (
            <Segmented
              label="Shape"
              value={g.shape}
              onChange={(shape) => set({ shape })}
              options={[
                { value: "circle", label: "Circle" },
                { value: "ellipse", label: "Ellipse" },
              ]}
            />
          )}
          {g.kind !== "linear" && (
            <div className="grid grid-cols-2 gap-4">
              <Slider label="Centre across" value={g.x} onChange={(x) => set({ x })} min={0} max={100} format={(v) => `${v}%`} />
              <Slider label="Centre down" value={g.y} onChange={(y) => set({ y })} min={0} max={100} format={(v) => `${v}%`} />
            </div>
          )}
          <fieldset>
            <legend className="mb-2 text-[13px] font-medium text-fg">Colours</legend>
            <ul className="space-y-2.5">
              {g.stops.map((s, i) => (
                <li key={i} className="flex items-center gap-2.5">
                  <input type="color" value={s.color} onChange={(e) => setStop(i, { color: e.target.value })} aria-label={`Colour ${i + 1}`} className="h-9 w-11 shrink-0 cursor-pointer rounded-md border border-line-strong bg-transparent p-0.5" />
                  <input type="range" min={0} max={100} value={s.at} onChange={(e) => setStop(i, { at: Number(e.target.value) })} aria-label={`Colour ${i + 1} position`} className="min-w-0 flex-1 accent-brand-500" />
                  <span className="w-10 text-right text-[12.5px] tabular-nums text-fg-muted">{s.at}%</span>
                  <button type="button" onClick={() => set({ stops: g.stops.filter((_, j) => j !== i) })} disabled={g.stops.length <= 2} className="btn btn-ghost btn-sm px-2" aria-label={`Remove colour ${i + 1}`}>
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
            <button
              type="button"
              disabled={g.stops.length >= 8}
              onClick={() => {
                const last = [...g.stops].sort((a, b) => a.at - b.at);
                const a = last[last.length - 2] ?? last[0];
                const b = last[last.length - 1];
                set({ stops: [...g.stops, { color: b.color, at: Math.round((a.at + b.at) / 2) }] });
              }}
              className="btn btn-secondary btn-sm mt-3"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add colour
            </button>
          </fieldset>
        </>
      }
      preview={<div className="aspect-video w-full rounded-xl ring-1 ring-line" style={{ background: css }} role="img" aria-label="Gradient preview" />}
      exports={
        <>
          <select value={size} onChange={(e) => setSize(Number(e.target.value))} aria-label="Image size" className="h-8 rounded-md bg-sunken px-2 text-[12.5px] text-fg ring-1 ring-line-strong">
            {SIZES.map((s, i) => (
              <option key={s.label} value={i}>
                {s.label}
              </option>
            ))}
          </select>
          <button type="button" onClick={() => savePng(g, SIZES[size].w, SIZES[size].h)} className="btn btn-secondary btn-sm">
            <Download className="h-3.5 w-3.5" aria-hidden="true" /> PNG
          </button>
        </>
      }
      tabs={[
        { label: "CSS", code: `background: ${css};` },
        { label: "Tailwind", code: tailwindClass(g) },
      ]}
    />
  );
}

const STUDIOS: Record<string, () => React.JSX.Element> = {
  "gradient-generator": GradientGenerator,
};

export default function CssTools({ tool }: { tool: ToolDef }) {
  const S = STUDIOS[tool.slug];
  return S ? <S /> : null;
}

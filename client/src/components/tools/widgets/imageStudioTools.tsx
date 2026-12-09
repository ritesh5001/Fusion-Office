"use client";

/**
 * Image studios: frame a screenshot (browser, macOS, Windows, phone, laptop),
 * and put text on a photo (memes, captions, free text). Everything is drawn
 * on a canvas at the image's full resolution; the preview is the same drawing
 * at a smaller scale. The device frames are our own simple artwork.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Download, ImageUp } from "lucide-react";
import type { ToolDef } from "@/lib/tools/registry";
import { toToolFile } from "@/lib/tools/files";
import { drawTexts, FONTS, type FontId, type TextLayer } from "@/lib/image/canvas";
import { Panel } from "../shells/parts";
import { ColorField, Segmented, Select, Slider, TextArea, TextInput, Toggle } from "../controls";
import { Dropzone } from "../Dropzone";

type Img = { source: CanvasImageSource; width: number; height: number; name: string };

const ACCEPT = "image/*,.heic,.heif,.avif";

function useImage() {
  const [img, setImg] = useState<Img | null>(null);
  const [error, setError] = useState("");
  const load = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setError("");
    try {
      const { decodeImage, render, EMPTY_EDIT } = await import("@/lib/image/canvas");
      const d = await decodeImage(await toToolFile(f));
      const c = render(d, EMPTY_EDIT);
      d.close();
      setImg({ source: c, width: c.width, height: c.height, name: f.name.replace(/\.[^.]+$/, "") });
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return { img, load, error, clear: () => setImg(null) };
}

const canvasOf = (w: number, h: number) => {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
};

// ─── Backgrounds ────────────────────────────────────────────────────

const BACKDROPS = [
  { value: "aurora", label: "Aurora", css: ["#7f5af0", "#2cb67d"] },
  { value: "sunset", label: "Sunset", css: ["#ff7e5f", "#feb47b"] },
  { value: "ocean", label: "Ocean", css: ["#2193b0", "#6dd5ed"] },
  { value: "candy", label: "Candy", css: ["#f472b6", "#a78bfa"] },
  { value: "slate", label: "Slate", css: ["#1f2937", "#4b5563"] },
  { value: "mint", label: "Mint", css: ["#d9f99d", "#5eead4"] },
] as const;

type Backdrop = (typeof BACKDROPS)[number]["value"] | "solid" | "none";

function paintBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number, kind: Backdrop, solid: string) {
  if (kind === "none") return;
  if (kind === "solid") {
    ctx.fillStyle = solid;
    ctx.fillRect(0, 0, w, h);
    return;
  }
  const [a, b] = BACKDROPS.find((x) => x.value === kind)!.css;
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function BackdropPicker({ value, solid, onChange, onSolid }: { value: Backdrop; solid: string; onChange: (v: Backdrop) => void; onSolid: (v: string) => void }) {
  return (
    <div className="space-y-2">
      <p className="text-[13px] font-medium text-fg">Background</p>
      <div className="flex flex-wrap gap-1.5">
        {BACKDROPS.map((b) => (
          <button key={b.value} type="button" aria-label={b.label} aria-pressed={value === b.value} title={b.label} onClick={() => onChange(b.value)} className={`h-8 w-8 rounded-lg ring-2 ${value === b.value ? "ring-brand-400" : "ring-transparent"}`} style={{ background: `linear-gradient(135deg, ${b.css[0]}, ${b.css[1]})` }} />
        ))}
        <button type="button" aria-pressed={value === "solid"} onClick={() => onChange("solid")} className={`h-8 rounded-lg px-2.5 text-[12px] ring-1 ${value === "solid" ? "bg-brand-500/15 text-brand-300 ring-brand-500" : "bg-sunken text-fg ring-line-strong"}`}>
          Solid
        </button>
        <button type="button" aria-pressed={value === "none"} onClick={() => onChange("none")} className={`h-8 rounded-lg px-2.5 text-[12px] ring-1 ${value === "none" ? "bg-brand-500/15 text-brand-300 ring-brand-500" : "bg-sunken text-fg ring-line-strong"}`}>
          Transparent
        </button>
      </div>
      {value === "solid" && <ColorField label="Colour" value={solid} onChange={onSolid} />}
    </div>
  );
}

// ─── Window and device frames ───────────────────────────────────────

type Theme = "light" | "dark";
type Chrome = "none" | "macos" | "windows" | "browser";

interface FrameOpts {
  chrome: Chrome;
  theme: Theme;
  title: string;
  url: string;
  backdrop: Backdrop;
  solid: string;
  padding: number;
  radius: number;
  shadow: number;
  device: "phone" | "laptop" | null;
  body: "midnight" | "silver" | "sand";
}

const BODY = { midnight: ["#1d1f24", "#3a3d44"], silver: ["#d8dade", "#f4f5f7"], sand: ["#c9b9a2", "#e8ddcc"] } as const;

/** Height of the title bar for an image `w` pixels wide. */
const barHeight = (chrome: Chrome, w: number) => (chrome === "none" ? 0 : Math.round(Math.max(28, Math.min(120, w * (chrome === "browser" ? 0.075 : 0.045)))));

function drawChrome(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, bar: number, o: FrameOpts) {
  const dark = o.theme === "dark";
  ctx.fillStyle = o.chrome === "windows" ? (dark ? "#202020" : "#f3f3f3") : dark ? "#2b2d31" : "#e9e9ec";
  ctx.fillRect(x, y, w, bar);
  const text = dark ? "#d6d6d8" : "#3b3b40";
  const f = bar * (o.chrome === "browser" ? 0.24 : 0.36);
  ctx.textBaseline = "middle";
  if (o.chrome === "macos" || o.chrome === "browser") {
    const top = o.chrome === "browser" ? bar * 0.27 : bar / 2;
    const r = Math.max(4, (o.chrome === "browser" ? bar * 0.5 : bar) * 0.13);
    ["#ff5f57", "#febc2e", "#28c840"].forEach((c, i) => {
      ctx.beginPath();
      ctx.arc(x + bar * 0.5 * (o.chrome === "browser" ? 0.5 : 1) + r + i * r * 3.2, y + top, r, 0, Math.PI * 2);
      ctx.fillStyle = c;
      ctx.fill();
    });
    if (o.chrome === "macos" && o.title) {
      ctx.fillStyle = text;
      ctx.font = `500 ${f}px system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText(o.title, x + w / 2, y + bar / 2, w * 0.6);
    }
  }
  if (o.chrome === "browser") {
    // Tab row and address bar.
    const tabH = bar * 0.5;
    const tabX = x + bar * 1.6;
    ctx.fillStyle = dark ? "#3a3c41" : "#ffffff";
    ctx.beginPath();
    ctx.roundRect(tabX, y + tabH * 0.18, Math.min(w * 0.32, bar * 5), tabH * 0.82, [tabH * 0.25, tabH * 0.25, 0, 0]);
    ctx.fill();
    ctx.fillStyle = text;
    ctx.font = `500 ${f}px system-ui, sans-serif`;
    ctx.textAlign = "left";
    ctx.fillText(o.title || "New tab", tabX + tabH * 0.4, y + tabH * 0.6, Math.min(w * 0.32, bar * 5) - tabH * 0.8);
    ctx.fillStyle = dark ? "#3a3c41" : "#ffffff";
    ctx.fillRect(x, y + tabH, w, bar - tabH);
    ctx.fillStyle = dark ? "#202124" : "#f1f3f4";
    const ux = x + bar * 1.2, uh = (bar - tabH) * 0.7;
    ctx.beginPath();
    ctx.roundRect(ux, y + tabH + (bar - tabH - uh) / 2, w - ux + x - bar * 0.5, uh, uh / 2);
    ctx.fill();
    ctx.fillStyle = dark ? "#9aa0a6" : "#5f6368";
    ctx.fillText(o.url || "example.com", ux + uh * 0.6, y + tabH + (bar - tabH) / 2, w - bar * 2.5);
    // Back and forward arrows.
    ctx.strokeStyle = dark ? "#9aa0a6" : "#5f6368";
    ctx.lineWidth = Math.max(1, bar * 0.025);
    const ay = y + tabH + (bar - tabH) / 2, s = (bar - tabH) * 0.16;
    for (const [ax, dir] of [[x + bar * 0.35, -1], [x + bar * 0.75, 1]]) {
      ctx.beginPath();
      ctx.moveTo(ax - dir * s * 0.5, ay - s);
      ctx.lineTo(ax + dir * s * 0.5, ay);
      ctx.lineTo(ax - dir * s * 0.5, ay + s);
      ctx.stroke();
    }
  }
  if (o.chrome === "windows") {
    ctx.fillStyle = text;
    ctx.font = `400 ${f}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = "left";
    ctx.fillText(o.title, x + bar * 0.45, y + bar / 2, w * 0.6);
    const bw = bar * 1.4, s = bar * 0.16, cy = y + bar / 2;
    ctx.strokeStyle = text;
    ctx.lineWidth = Math.max(1, bar * 0.03);
    const close = x + w - bw / 2, max = close - bw, min = max - bw;
    ctx.beginPath();
    ctx.moveTo(min - s, cy);
    ctx.lineTo(min + s, cy);
    ctx.strokeRect(max - s, cy - s, s * 2, s * 2);
    ctx.moveTo(close - s, cy - s);
    ctx.lineTo(close + s, cy + s);
    ctx.moveTo(close + s, cy - s);
    ctx.lineTo(close - s, cy + s);
    ctx.stroke();
  }
  ctx.textAlign = "left";
}

/** A screenshot in a window (or bare), with rounded corners and a shadow, on a backdrop. */
function drawWindow(img: Img, o: FrameOpts, scale: number): HTMLCanvasElement {
  const w = img.width * scale, h = img.height * scale;
  const bar = barHeight(o.chrome, w);
  const winH = h + bar;
  const pad = (Math.max(w, winH) * o.padding) / 100;
  const out = canvasOf(w + pad * 2, winH + pad * 2);
  const ctx = out.getContext("2d")!;
  paintBackdrop(ctx, out.width, out.height, o.backdrop, o.solid);
  const r = (Math.min(w, winH) * o.radius) / 100;
  const x = pad, y = pad;
  if (o.shadow && pad) {
    ctx.save();
    ctx.shadowColor = `rgba(0,0,0,${0.15 + o.shadow / 200})`;
    ctx.shadowBlur = (pad * o.shadow) / 70;
    ctx.shadowOffsetY = (pad * o.shadow) / 300;
    ctx.fillStyle = "#000";
    ctx.beginPath();
    ctx.roundRect(x, y, w, winH, r);
    ctx.fill();
    ctx.restore();
  }
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, winH, r);
  ctx.clip();
  if (bar) drawChrome(ctx, x, y, w, bar, o);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img.source, x, y + bar, w, h);
  ctx.restore();
  return out;
}

/** Draw `img` to fill a box (cover), cropping the overflow from the top-centre. */
function cover(ctx: CanvasRenderingContext2D, img: Img, x: number, y: number, w: number, h: number) {
  const k = Math.max(w / img.width, h / img.height);
  const sw = w / k, sh = h / k;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img.source, (img.width - sw) / 2, 0, sw, sh, x, y, w, h);
}

/** A generic modern phone: rounded body, thin bezel, a pill-shaped camera cut-out. */
function drawPhone(img: Img, o: FrameOpts, scale: number): HTMLCanvasElement {
  const sw = Math.round(Math.min(1400, Math.max(500, img.width)) * scale);
  const sh = Math.round(sw * (img.height / img.width > 1.6 ? img.height / img.width : 2.16));
  const bezel = sw * 0.045;
  const bw = sw + bezel * 2, bh = sh + bezel * 2;
  const pad = (bh * o.padding) / 100;
  const out = canvasOf(bw + pad * 2, bh + pad * 2);
  const ctx = out.getContext("2d")!;
  paintBackdrop(ctx, out.width, out.height, o.backdrop, o.solid);
  const [edge, shine] = BODY[o.body];
  const x = pad, y = pad, R = bw * 0.16;
  ctx.save();
  if (o.shadow) {
    ctx.shadowColor = `rgba(0,0,0,${0.2 + o.shadow / 250})`;
    ctx.shadowBlur = (bw * o.shadow) / 600;
    ctx.shadowOffsetY = (bw * o.shadow) / 2500;
  }
  const g = ctx.createLinearGradient(x, y, x + bw, y + bh);
  g.addColorStop(0, shine);
  g.addColorStop(0.5, edge);
  g.addColorStop(1, shine);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(x, y, bw, bh, R);
  ctx.fill();
  ctx.restore();
  // Side buttons.
  ctx.fillStyle = edge;
  ctx.fillRect(x - bw * 0.008, y + bh * 0.2, bw * 0.01, bh * 0.06);
  ctx.fillRect(x - bw * 0.008, y + bh * 0.28, bw * 0.01, bh * 0.06);
  ctx.fillRect(x + bw - bw * 0.002, y + bh * 0.24, bw * 0.01, bh * 0.1);
  // Black glass, then the screen.
  ctx.fillStyle = "#050505";
  ctx.beginPath();
  ctx.roundRect(x + bezel * 0.45, y + bezel * 0.45, bw - bezel * 0.9, bh - bezel * 0.9, R * 0.9);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + bezel, y + bezel, sw, sh, R * 0.75);
  ctx.clip();
  cover(ctx, img, x + bezel, y + bezel, sw, sh);
  ctx.restore();
  // Camera pill.
  ctx.fillStyle = "#050505";
  ctx.beginPath();
  ctx.roundRect(x + bw / 2 - sw * 0.14, y + bezel + sh * 0.012, sw * 0.28, sw * 0.08, sw * 0.04);
  ctx.fill();
  return out;
}

/** A generic laptop: screen with a thin bezel and camera dot, and a tapered base. */
function drawLaptop(img: Img, o: FrameOpts, scale: number): HTMLCanvasElement {
  const sw = Math.round(Math.min(2400, Math.max(900, img.width)) * scale);
  const sh = Math.round(sw / 1.6);
  const bezel = sw * 0.03;
  const lidW = sw + bezel * 2, lidH = sh + bezel * 2.4;
  const baseW = lidW * 1.16, baseH = lidW * 0.035;
  const pad = (baseW * o.padding) / 100;
  const out = canvasOf(baseW + pad * 2, lidH + baseH + pad * 2);
  const ctx = out.getContext("2d")!;
  paintBackdrop(ctx, out.width, out.height, o.backdrop, o.solid);
  const [edge, shine] = BODY[o.body];
  const lx = pad + (baseW - lidW) / 2, ly = pad;
  ctx.save();
  if (o.shadow) {
    ctx.shadowColor = `rgba(0,0,0,${0.2 + o.shadow / 250})`;
    ctx.shadowBlur = (lidW * o.shadow) / 900;
    ctx.shadowOffsetY = (lidW * o.shadow) / 3000;
  }
  ctx.fillStyle = "#0a0a0b";
  ctx.beginPath();
  ctx.roundRect(lx, ly, lidW, lidH, [lidW * 0.02, lidW * 0.02, 0, 0]);
  ctx.fill();
  ctx.restore();
  cover(ctx, img, lx + bezel, ly + bezel * 1.4, sw, sh);
  ctx.fillStyle = "#26272b";
  ctx.beginPath();
  ctx.arc(lx + lidW / 2, ly + bezel * 0.7, bezel * 0.16, 0, Math.PI * 2);
  ctx.fill();
  // Base: a slab that is wider than the lid, with a notch for opening it.
  const bx = pad, by = ly + lidH;
  const g = ctx.createLinearGradient(0, by, 0, by + baseH);
  g.addColorStop(0, shine);
  g.addColorStop(1, edge);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(bx, by);
  ctx.lineTo(bx + baseW, by);
  ctx.lineTo(bx + baseW - baseW * 0.015, by + baseH);
  ctx.lineTo(bx + baseW * 0.015, by + baseH);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = edge;
  ctx.beginPath();
  ctx.roundRect(bx + baseW / 2 - baseW * 0.07, by, baseW * 0.14, baseH * 0.35, [0, 0, baseH * 0.3, baseH * 0.3]);
  ctx.fill();
  return out;
}

const drawFrame = (img: Img, o: FrameOpts, scale: number) => (o.device === "phone" ? drawPhone(img, o, scale) : o.device === "laptop" ? drawLaptop(img, o, scale) : drawWindow(img, o, scale));

const FRAME_PRESETS: Record<string, Partial<FrameOpts>> = {
  "screenshot-studio": { chrome: "macos", padding: 8, radius: 2, shadow: 60, backdrop: "aurora" },
  "browser-mockup": { chrome: "browser", padding: 6, radius: 1.5, shadow: 50, backdrop: "ocean", title: "My website", url: "example.com" },
  "macos-window-frame": { chrome: "macos", padding: 6, radius: 2, shadow: 55, backdrop: "slate", title: "" },
  "windows-window-frame": { chrome: "windows", padding: 6, radius: 1, shadow: 45, backdrop: "ocean", title: "App" },
  "phone-mockup": { device: "phone", padding: 8, shadow: 50, backdrop: "candy" },
  "laptop-mockup": { device: "laptop", padding: 6, shadow: 40, backdrop: "mint" },
};

function FrameControls({ slug, o, set }: { slug: string; o: FrameOpts; set: (p: Partial<FrameOpts>) => void }) {
  const fixedChrome = slug !== "screenshot-studio";
  return (
    <>
      {!fixedChrome && (
        <Segmented label="Window" value={o.chrome} onChange={(chrome) => set({ chrome })} options={[{ value: "none", label: "None" }, { value: "macos", label: "macOS" }, { value: "browser", label: "Browser" }, { value: "windows", label: "Windows" }]} />
      )}
      {o.chrome !== "none" && !o.device && (
        <>
          <Segmented label="Theme" value={o.theme} onChange={(theme) => set({ theme })} options={[{ value: "light", label: "Light" }, { value: "dark", label: "Dark" }]} />
          <TextInput label={o.chrome === "browser" ? "Tab title" : "Window title"} value={o.title} onChange={(title) => set({ title })} placeholder="Optional" />
          {o.chrome === "browser" && <TextInput label="Address" value={o.url} onChange={(url) => set({ url })} placeholder="example.com" />}
        </>
      )}
      {o.device && <Segmented label="Finish" value={o.body} onChange={(body) => set({ body })} options={[{ value: "midnight", label: "Midnight" }, { value: "silver", label: "Silver" }, { value: "sand", label: "Sand" }]} />}
      <BackdropPicker value={o.backdrop} solid={o.solid} onChange={(backdrop) => set({ backdrop })} onSolid={(solid) => set({ solid })} />
      <Slider label="Padding" value={o.padding} onChange={(padding) => set({ padding })} min={0} max={20} step={0.5} format={(v) => (v ? `${v}%` : "None")} />
      {!o.device && <Slider label="Corner radius" value={o.radius} onChange={(radius) => set({ radius })} min={0} max={8} step={0.5} format={(v) => `${v}%`} />}
      <Slider label="Shadow" value={o.shadow} onChange={(shadow) => set({ shadow })} min={0} max={100} step={5} format={(v) => (v ? `${v}%` : "None")} />
    </>
  );
}

// ─── Text on images ─────────────────────────────────────────────────

interface MemeOpts {
  top: string;
  bottom: string;
  size: number;
  caps: boolean;
  color: string;
}

/** Break `text` into lines no wider than `max` at the current font. */
function wrapLines(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const lines: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width > max && line) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    lines.push(line);
  }
  return lines;
}

function drawMeme(img: Img, o: MemeOpts, scale: number): HTMLCanvasElement {
  const W = img.width * scale, H = img.height * scale;
  const out = canvasOf(W, H);
  const ctx = out.getContext("2d")!;
  ctx.drawImage(img.source, 0, 0, W, H);
  const px = Math.max(10, (Math.min(W, H) * o.size) / 100);
  ctx.font = `${px}px Impact, "Anton", "Arial Black", "Helvetica Neue", sans-serif`;
  ctx.textAlign = "center";
  ctx.lineJoin = "round";
  ctx.lineWidth = px * 0.14;
  ctx.strokeStyle = o.color.toLowerCase() === "#000000" ? "#ffffff" : "#000000";
  ctx.fillStyle = o.color;
  const block = (text: string, fromTop: boolean) => {
    const t = o.caps ? text.toUpperCase() : text;
    if (!t.trim()) return;
    const lines = wrapLines(ctx, t, W * 0.92);
    const lh = px * 1.05;
    lines.forEach((line, i) => {
      const y = fromTop ? H * 0.03 + lh * (i + 0.85) : H - H * 0.03 - lh * (lines.length - 1 - i) - px * 0.15;
      ctx.strokeText(line, W / 2, y);
      ctx.fillText(line, W / 2, y);
    });
  };
  block(o.top, true);
  block(o.bottom, false);
  return out;
}

interface CaptionOpts {
  caption: string;
  where: "below" | "above";
  bar: string;
  ink: string;
  size: number;
  align: "left" | "center" | "right";
  font: FontId;
}

function drawCaption(img: Img, o: CaptionOpts, scale: number): HTMLCanvasElement {
  const W = img.width * scale, H = img.height * scale;
  const measure = canvasOf(1, 1).getContext("2d")!;
  const px = Math.max(10, (W * o.size) / 100);
  const font = `500 ${px}px ${FONTS.find((f) => f.id === o.font)!.css}`;
  measure.font = font;
  const pad = px * 0.8;
  const lines = o.caption.trim() ? wrapLines(measure, o.caption, W - pad * 2) : [];
  const barH = lines.length ? lines.length * px * 1.3 + pad * 1.4 : 0;
  const out = canvasOf(W, H + barH);
  const ctx = out.getContext("2d")!;
  const imgY = o.where === "above" ? barH : 0;
  ctx.drawImage(img.source, 0, imgY, W, H);
  if (barH) {
    const by = o.where === "above" ? 0 : H;
    ctx.fillStyle = o.bar;
    ctx.fillRect(0, by, W, barH);
    ctx.fillStyle = o.ink;
    ctx.font = font;
    ctx.textBaseline = "middle";
    ctx.textAlign = o.align;
    const x = o.align === "left" ? pad : o.align === "right" ? W - pad : W / 2;
    lines.forEach((line, i) => ctx.fillText(line, x, by + pad * 0.7 + px * 1.3 * (i + 0.5)));
  }
  return out;
}

interface TextOpts {
  text: string;
  x: number;
  y: number;
  size: number;
  color: string;
  font: FontId;
  bold: boolean;
  italic: boolean;
  outline: boolean;
  shadow: boolean;
  box: boolean;
  boxColor: string;
  align: "left" | "center" | "right";
}

function drawFreeText(img: Img, o: TextOpts, scale: number): HTMLCanvasElement {
  const out = canvasOf(img.width * scale, img.height * scale);
  out.getContext("2d")!.drawImage(img.source, 0, 0, out.width, out.height);
  const layer: TextLayer = { id: "t", text: o.text, x: o.x / 100, y: o.y / 100, size: o.size / 100, color: o.color, font: o.font, bold: o.bold, italic: o.italic, align: o.align, outline: o.outline, shadow: o.shadow, background: o.box ? o.boxColor : null };
  return drawTexts(out, [layer]);
}

// ─── The studio ─────────────────────────────────────────────────────

const PREVIEW = 900;

function Studio<O>({ tool, initial, Controls, draw, suffix, emptyHint }: { tool: ToolDef; initial: O; Controls: (p: { o: O; set: (p: Partial<O>) => void }) => ReactNode; draw: (img: Img, o: O, scale: number) => HTMLCanvasElement; suffix: string; emptyHint: string }) {
  const { img, load, error, clear } = useImage();
  const [o, setO] = useState<O>(initial);
  const [busy, setBusy] = useState(false);
  const view = useRef<HTMLCanvasElement>(null);
  const set = (p: Partial<O>) => setO((cur) => ({ ...cur, ...p }));

  const scale = img ? Math.min(1, PREVIEW / Math.max(img.width, img.height)) : 1;
  useEffect(() => {
    const target = view.current;
    if (!img || !target) return;
    const c = draw(img, o, scale);
    target.width = c.width;
    target.height = c.height;
    target.getContext("2d")!.drawImage(c, 0, 0);
  }, [img, o, scale, draw]);

  const save = async (format: "png" | "jpeg") => {
    if (!img) return;
    setBusy(true);
    try {
      let c = draw(img, o, 1);
      if (format === "jpeg") {
        const flat = canvasOf(c.width, c.height);
        const fc = flat.getContext("2d")!;
        fc.fillStyle = "#ffffff";
        fc.fillRect(0, 0, c.width, c.height);
        fc.drawImage(c, 0, 0);
        c = flat;
      }
      const blob = await new Promise<Blob | null>((r) => c.toBlob(r, format === "png" ? "image/png" : "image/jpeg", 0.92));
      if (!blob) throw new Error("The image is too large for this browser to save.");
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${img.name}-${suffix}.${format === "png" ? "png" : "jpg"}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <Panel title="Design" bodyClassName="space-y-5">
        {img ? (
          <div className="flex items-center gap-2">
            <label className="btn btn-secondary btn-sm cursor-pointer">
              <ImageUp className="h-3.5 w-3.5" aria-hidden="true" /> Change image
              <input type="file" accept={ACCEPT} className="sr-only" onChange={(e) => e.target.files && load([...e.target.files])} />
            </label>
            <button type="button" className="btn btn-ghost btn-sm" onClick={clear}>
              Remove
            </button>
          </div>
        ) : null}
        <Controls o={o} set={set} />
      </Panel>
      <Panel
        title="Preview"
        actions={
          img ? (
            <>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => save("png")} disabled={busy}>
                <Download className="h-3.5 w-3.5" aria-hidden="true" /> {busy ? "Saving…" : "PNG"}
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => save("jpeg")} disabled={busy}>
                JPG
              </button>
            </>
          ) : undefined
        }
      >
        {img ? (
          <div className="flex justify-center rounded-xl bg-[repeating-conic-gradient(#1a1e27_0%_25%,#12151c_0%_50%)] bg-[length:16px_16px] p-3 ring-1 ring-line">
            <canvas ref={view} className="h-auto max-h-[70vh] max-w-full object-contain" role="img" aria-label={`Preview of ${tool.name.toLowerCase()}`} />
          </div>
        ) : (
          <div className="space-y-3">
            <Dropzone accept={ACCEPT} multiple={false} onFiles={load} label="Choose an image" />
            <p className="text-center text-[13px] text-fg-muted">{emptyHint}</p>
          </div>
        )}
        {error && (
          <p role="alert" className="mt-3 rounded-lg bg-red-500/10 px-3 py-2 text-[13px] text-red-300 ring-1 ring-inset ring-red-500/25">
            {error}
          </p>
        )}
        {img && <p className="mt-2 text-center text-[12px] text-fg-muted">Saved at full resolution ({img.width} × {img.height} source). Nothing is uploaded.</p>}
      </Panel>
    </div>
  );
}

const FRAME_BASE: FrameOpts = { chrome: "none", theme: "light", title: "", url: "", backdrop: "aurora", solid: "#f1f2f6", padding: 6, radius: 2, shadow: 50, device: null, body: "midnight" };

function FrameStudio({ tool }: { tool: ToolDef }) {
  const initial = useMemo(() => ({ ...FRAME_BASE, ...FRAME_PRESETS[tool.slug] }), [tool.slug]);
  const Controls = useMemo(() => ({ o, set }: { o: FrameOpts; set: (p: Partial<FrameOpts>) => void }) => <FrameControls slug={tool.slug} o={o} set={set} />, [tool.slug]);
  const hint = initial.device === "phone" ? "A phone screenshot (tall) fits the screen best." : initial.device === "laptop" ? "A desktop screenshot (16:10 or 16:9) fits the screen best." : "Drop a screenshot to frame it.";
  return <Studio tool={tool} initial={initial} Controls={Controls} draw={drawFrame} suffix={initial.device ?? "framed"} emptyHint={hint} />;
}

const MemeControls = ({ o, set }: { o: MemeOpts; set: (p: Partial<MemeOpts>) => void }) => (
  <>
    <TextArea label="Top text" value={o.top} onChange={(top) => set({ top })} rows={2} />
    <TextArea label="Bottom text" value={o.bottom} onChange={(bottom) => set({ bottom })} rows={2} />
    <Slider label="Text size" value={o.size} onChange={(size) => set({ size })} min={4} max={20} step={0.5} format={(v) => `${v}%`} />
    <ColorField label="Text colour" value={o.color} onChange={(color) => set({ color })} />
    <Toggle label="ALL CAPS" checked={o.caps} onChange={(caps) => set({ caps })} />
  </>
);

const CaptionControls = ({ o, set }: { o: CaptionOpts; set: (p: Partial<CaptionOpts>) => void }) => (
  <>
    <TextArea label="Caption" value={o.caption} onChange={(caption) => set({ caption })} rows={3} />
    <Segmented label="Position" value={o.where} onChange={(where) => set({ where })} options={[{ value: "below", label: "Below the image" }, { value: "above", label: "Above the image" }]} />
    <Segmented label="Align" value={o.align} onChange={(align) => set({ align })} options={[{ value: "left", label: "Left" }, { value: "center", label: "Centre" }, { value: "right", label: "Right" }]} />
    <Select label="Font" value={o.font} onChange={(font) => set({ font })} options={FONTS.map((f) => ({ value: f.id, label: f.label }))} />
    <Slider label="Text size" value={o.size} onChange={(size) => set({ size })} min={2} max={10} step={0.25} format={(v) => `${v}% of the width`} />
    <ColorField label="Bar colour" value={o.bar} onChange={(bar) => set({ bar })} />
    <ColorField label="Text colour" value={o.ink} onChange={(ink) => set({ ink })} />
  </>
);

const TextControls = ({ o, set }: { o: TextOpts; set: (p: Partial<TextOpts>) => void }) => (
  <>
    <TextArea label="Text" value={o.text} onChange={(text) => set({ text })} rows={3} />
    <Select label="Font" value={o.font} onChange={(font) => set({ font })} options={FONTS.map((f) => ({ value: f.id, label: f.label }))} />
    <Slider label="Size" value={o.size} onChange={(size) => set({ size })} min={2} max={30} step={0.5} format={(v) => `${v}% of the height`} />
    <ColorField label="Colour" value={o.color} onChange={(color) => set({ color })} />
    <Slider label="Left to right" value={o.x} onChange={(x) => set({ x })} min={0} max={100} format={(v) => `${v}%`} />
    <Slider label="Top to bottom" value={o.y} onChange={(y) => set({ y })} min={0} max={100} format={(v) => `${v}%`} />
    <Segmented label="Align lines" value={o.align} onChange={(align) => set({ align })} options={[{ value: "left", label: "Left" }, { value: "center", label: "Centre" }, { value: "right", label: "Right" }]} />
    <div className="grid grid-cols-2 gap-2">
      <Toggle label="Bold" checked={o.bold} onChange={(bold) => set({ bold })} />
      <Toggle label="Italic" checked={o.italic} onChange={(italic) => set({ italic })} />
      <Toggle label="Outline" checked={o.outline} onChange={(outline) => set({ outline })} />
      <Toggle label="Shadow" checked={o.shadow} onChange={(shadow) => set({ shadow })} />
    </div>
    <Toggle label="Box behind the text" checked={o.box} onChange={(box) => set({ box })} />
    {o.box && <ColorField label="Box colour" value={o.boxColor} onChange={(boxColor) => set({ boxColor })} />}
  </>
);

export default function ImageStudioTools({ tool }: { tool: ToolDef }) {
  if (tool.slug in FRAME_PRESETS) return <FrameStudio tool={tool} />;
  if (tool.slug === "meme-generator")
    return <Studio tool={tool} initial={{ top: "When the code works", bottom: "on the first try", size: 10, caps: true, color: "#ffffff" }} Controls={MemeControls} draw={drawMeme} suffix="meme" emptyHint="Any photo works. Text wraps to fit the width." />;
  if (tool.slug === "add-caption")
    return <Studio tool={tool} initial={{ caption: "Add your caption here", where: "below", bar: "#ffffff", ink: "#111111", size: 4.5, align: "center", font: "sans" }} Controls={CaptionControls} draw={drawCaption} suffix="caption" emptyHint="The caption sits in its own bar, so it never covers the photo." />;
  if (tool.slug === "add-text-to-image")
    return <Studio tool={tool} initial={{ text: "Your text", x: 50, y: 85, size: 8, color: "#ffffff", font: "sans", bold: true, italic: false, outline: false, shadow: true, box: false, boxColor: "#000000", align: "center" }} Controls={TextControls} draw={drawFreeText} suffix="text" emptyHint="Place text anywhere, with an outline, shadow or a box behind it." />;
  return null;
}

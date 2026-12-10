"use client";

/**
 * Social image editor: one canvas with platform presets (Instagram, X,
 * LinkedIn, YouTube, profile pictures). A photo, a background and a headline,
 * with the platform's crop and safe areas drawn over the preview (never into
 * the saved image). Everything is drawn and saved in the browser.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Download, ImagePlus, Trash2 } from "lucide-react";
import type { ToolDef } from "@/lib/tools/registry";
import { ColorField, Segmented, Select, Slider, TextArea, TextInput, Toggle } from "../controls";
import { Panel } from "../shells/parts";

// ── Presets and guides ──────────────────────────────────────────────────────

type Guide =
  | { kind: "rect"; x: number; y: number; w: number; h: number; label: string }
  | { kind: "shade"; x: number; y: number; w: number; h: number; label: string }
  | { kind: "circle"; cx: number; cy: number; r: number; label: string };

interface Preset {
  id: string;
  label: string;
  group: string;
  w: number;
  h: number;
  guides: Guide[];
  note?: string;
}

/** Sizes and safe areas from each platform's own guidance; avatar overlaps and app-button areas are close approximations, as the apps change them between versions. */
const PRESETS: Preset[] = [
  { id: "ig-square", label: "Instagram post · square (1080 × 1080)", group: "Instagram", w: 1080, h: 1080, guides: [{ kind: "rect", x: 135, y: 0, w: 810, h: 1080, label: "Profile grid shows this 3:4 crop" }] },
  { id: "ig-portrait", label: "Instagram post · portrait (1080 × 1350)", group: "Instagram", w: 1080, h: 1350, guides: [{ kind: "rect", x: 34, y: 0, w: 1012, h: 1350, label: "Profile grid shows this 3:4 crop" }] },
  {
    id: "ig-story",
    label: "Instagram story / Reels (1080 × 1920)",
    group: "Instagram",
    w: 1080,
    h: 1920,
    guides: [
      { kind: "shade", x: 0, y: 0, w: 1080, h: 250, label: "Profile name and progress bar" },
      { kind: "shade", x: 0, y: 1580, w: 1080, h: 340, label: "Reply box and buttons" },
    ],
    note: "Keep text and faces out of the top 250 px and bottom 340 px.",
  },
  { id: "x-post", label: "X post (1600 × 900)", group: "X / Twitter", w: 1600, h: 900, guides: [{ kind: "rect", x: 406, y: 0, w: 788, h: 900, label: "Crop when posted with a second image (7:8)" }] },
  {
    id: "x-header",
    label: "X header (1500 × 500)",
    group: "X / Twitter",
    w: 1500,
    h: 500,
    guides: [
      { kind: "circle", cx: 208, cy: 500, r: 170, label: "Profile photo" },
      { kind: "shade", x: 0, y: 0, w: 1500, h: 60, label: "Can be cropped" },
      { kind: "shade", x: 0, y: 440, w: 1500, h: 60, label: "Can be cropped" },
    ],
    note: "The profile photo covers the lower left; phones also trim the top and bottom.",
  },
  { id: "li-post", label: "LinkedIn post (1200 × 627)", group: "LinkedIn", w: 1200, h: 627, guides: [] },
  { id: "li-square", label: "LinkedIn square post (1200 × 1200)", group: "LinkedIn", w: 1200, h: 1200, guides: [] },
  {
    id: "li-banner",
    label: "LinkedIn banner (1584 × 396)",
    group: "LinkedIn",
    w: 1584,
    h: 396,
    guides: [
      { kind: "circle", cx: 200, cy: 396, r: 150, label: "Profile photo (desktop)" },
      { kind: "rect", x: 264, y: 0, w: 1056, h: 396, label: "Phones show about this much" },
    ],
    note: "Phones crop the sides; the profile photo covers the lower left on desktop.",
  },
  { id: "yt-thumb", label: "YouTube thumbnail (1280 × 720)", group: "YouTube", w: 1280, h: 720, guides: [{ kind: "shade", x: 1100, y: 640, w: 160, h: 64, label: "Video length" }], note: "Thumbnails are often seen at 168 px wide: keep the text big and short." },
  {
    id: "yt-banner",
    label: "YouTube banner (2560 × 1440)",
    group: "YouTube",
    w: 2560,
    h: 1440,
    guides: [
      { kind: "rect", x: 0, y: 508, w: 2560, h: 423, label: "Desktop" },
      { kind: "rect", x: 352, y: 508, w: 1855, h: 423, label: "Tablet" },
      { kind: "rect", x: 507, y: 508, w: 1546, h: 423, label: "Safe on every device (text and logo here)" },
    ],
    note: "TVs show the whole image; desktops, tablets and phones show only the middle band.",
  },
  { id: "fb-post", label: "Facebook post (1200 × 630)", group: "Other", w: 1200, h: 630, guides: [] },
  { id: "pin", label: "Pinterest pin (1000 × 1500)", group: "Other", w: 1000, h: 1500, guides: [] },
  { id: "og", label: "Link preview (1200 × 630)", group: "Other", w: 1200, h: 630, guides: [{ kind: "rect", x: 285, y: 0, w: 630, h: 630, label: "Square crop some apps use" }] },
  { id: "avatar", label: "Profile picture (1080 × 1080)", group: "Other", w: 1080, h: 1080, guides: [{ kind: "circle", cx: 540, cy: 540, r: 540, label: "Shown as a circle" }] },
];

type Mode = "maker" | "resizer" | "avatar";

interface ToolSetup {
  mode: Mode;
  presets: string[];
  start: Partial<State>;
}

const ALL = PRESETS.map((p) => p.id);
const SETUP: Record<string, ToolSetup> = {
  "social-image-maker": { mode: "maker", presets: ALL, start: {} },
  "social-image-resizer": { mode: "resizer", presets: ALL, start: { headline: "", sub: "", fit: "contain", bg: "blur" } },
  "instagram-post-image": { mode: "maker", presets: ["ig-square", "ig-portrait"], start: {} },
  "instagram-story-image": { mode: "maker", presets: ["ig-story"], start: { pos: "middle" } },
  "x-post-image": { mode: "maker", presets: ["x-post"], start: {} },
  "x-header-image": { mode: "maker", presets: ["x-header"], start: { align: "right", pos: "middle", sub: "" } },
  "linkedin-post-image": { mode: "maker", presets: ["li-post", "li-square"], start: {} },
  "linkedin-banner-image": { mode: "maker", presets: ["li-banner"], start: { align: "right", pos: "middle", sub: "" } },
  "youtube-thumbnail-image": { mode: "maker", presets: ["yt-thumb"], start: { headline: "I tried it for 30 days", sub: "", font: "impact", size: 16, box: "highlight", align: "left", pos: "bottom", dim: 15 } },
  "youtube-banner-image": { mode: "maker", presets: ["yt-banner"], start: { pos: "middle", size: 6 } },
  "profile-picture-maker": { mode: "avatar", presets: ["avatar"], start: { headline: "", sub: "", bg: "gradient", c1: "#7f5af0", c2: "#2cb67d", zoom: 1 } },
};

// ── State and drawing ───────────────────────────────────────────────────────

type Font = "inter" | "display" | "serif" | "impact" | "mono";
type Box = "none" | "shadow" | "band" | "highlight" | "outline";

interface State {
  preset: string;
  bg: "solid" | "gradient" | "blur";
  c1: string;
  c2: string;
  angle: number;
  fit: "cover" | "contain";
  zoom: number;
  x: number;
  y: number;
  dim: number;
  headline: string;
  sub: string;
  handle: string;
  font: Font;
  size: number;
  ink: string;
  accent: string;
  align: "left" | "center" | "right";
  pos: "top" | "middle" | "bottom";
  box: Box;
  guides: boolean;
  shape: "circle" | "rounded" | "square";
  ring: number;
  ringColor: string;
  out: number;
}

const BASE: State = {
  preset: "ig-square",
  bg: "gradient",
  c1: "#16161a",
  c2: "#7f5af0",
  angle: 135,
  fit: "cover",
  zoom: 1,
  x: 0,
  y: 0,
  dim: 35,
  headline: "Five ideas worth stealing this week",
  sub: "A short line that explains the post",
  handle: "@yourhandle",
  font: "display",
  size: 9,
  ink: "#ffffff",
  accent: "#ffd60a",
  align: "center",
  pos: "middle",
  box: "shadow",
  guides: true,
  shape: "circle",
  ring: 0,
  ringColor: "#ffffff",
  out: 1080,
};

/** The page's own web fonts (next/font) are named by a CSS variable; read the real family name from it. */
function family(f: Font): string {
  const v = (name: string, fallback: string) => {
    if (typeof document === "undefined") return fallback;
    const val = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return val ? `${val}, ${fallback}` : fallback;
  };
  switch (f) {
    case "inter":
      return v("--font-inter", "system-ui, sans-serif");
    case "display":
      return v("--font-display-face", "system-ui, sans-serif");
    case "serif":
      return "Georgia, 'Times New Roman', serif";
    case "impact":
      return "Impact, 'Arial Black', 'Helvetica Neue', sans-serif";
    case "mono":
      return v("--font-mono-face", "ui-monospace, monospace");
  }
}

const WEIGHT: Record<Font, number> = { inter: 800, display: 800, serif: 700, impact: 400, mono: 600 };

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width <= max || !line) line = next;
      else {
        out.push(line);
        line = word;
      }
    }
    out.push(line);
  }
  return out;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function draw(ctx: CanvasRenderingContext2D, W: number, H: number, s: State, img: ImageBitmap | null, mode: Mode) {
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  if (mode === "avatar" && s.shape !== "square") {
    const pad = (s.ring / 100) * W * 0.5;
    roundRect(ctx, 0, 0, W, H, s.shape === "circle" ? W / 2 : W * 0.18);
    ctx.clip();
    if (s.ring > 0) {
      ctx.fillStyle = s.ringColor;
      ctx.fillRect(0, 0, W, H);
      roundRect(ctx, pad, pad, W - pad * 2, H - pad * 2, s.shape === "circle" ? (W - pad * 2) / 2 : (W - pad * 2) * 0.18);
      ctx.clip();
    }
  }
  // Background
  if (s.bg === "blur" && img) {
    const k = Math.max(W / img.width, H / img.height) * 1.15;
    ctx.filter = `blur(${Math.round(Math.max(W, H) / 30)}px) brightness(0.8)`;
    ctx.drawImage(img, (W - img.width * k) / 2, (H - img.height * k) / 2, img.width * k, img.height * k);
    ctx.filter = "none";
  } else if (s.bg === "gradient" || s.bg === "blur") {
    const a = ((s.angle - 90) * Math.PI) / 180;
    const len = Math.abs(W * Math.cos(a)) + Math.abs(H * Math.sin(a));
    const g = ctx.createLinearGradient(W / 2 - (Math.cos(a) * len) / 2, H / 2 - (Math.sin(a) * len) / 2, W / 2 + (Math.cos(a) * len) / 2, H / 2 + (Math.sin(a) * len) / 2);
    g.addColorStop(0, s.c1);
    g.addColorStop(1, s.c2);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  } else {
    ctx.fillStyle = s.c1;
    ctx.fillRect(0, 0, W, H);
  }
  // Photo
  if (img) {
    const base = s.fit === "cover" ? Math.max(W / img.width, H / img.height) : Math.min(W / img.width, H / img.height);
    const k = base * s.zoom;
    const dw = img.width * k;
    const dh = img.height * k;
    const spareX = Math.abs(dw - W) / 2;
    const spareY = Math.abs(dh - H) / 2;
    ctx.drawImage(img, (W - dw) / 2 + s.x * spareX, (H - dh) / 2 + s.y * spareY, dw, dh);
    if (s.dim > 0 && (s.headline || s.sub)) {
      ctx.fillStyle = `rgba(0,0,0,${s.dim / 100})`;
      ctx.fillRect(0, 0, W, H);
    }
  }
  // Text
  const m = Math.min(W, H);
  const pad = m * 0.07;
  const fam = family(s.font);
  const hSize = Math.max(8, (s.size / 100) * m);
  const sSize = hSize * 0.42;
  const maxW = W - pad * 2;
  ctx.textBaseline = "top";
  ctx.font = `${WEIGHT[s.font]} ${hSize}px ${fam}`;
  const hText = s.font === "impact" ? s.headline.toUpperCase() : s.headline;
  const hLines = hText.trim() ? wrap(ctx, hText, maxW * (s.box === "highlight" ? 0.92 : 1)) : [];
  ctx.font = `500 ${sSize}px ${family(s.font === "impact" ? "inter" : s.font)}`;
  const sLines = s.sub.trim() ? wrap(ctx, s.sub, maxW) : [];
  const hLead = hSize * 1.12;
  const sLead = sSize * 1.35;
  const gap = hLines.length && sLines.length ? sSize * 0.8 : 0;
  const blockH = hLines.length * hLead + gap + sLines.length * sLead;
  let y = s.pos === "top" ? pad : s.pos === "bottom" ? H - pad - blockH : (H - blockH) / 2;
  const xAt = (w: number) => (s.align === "left" ? pad : s.align === "right" ? W - pad - w : (W - w) / 2);

  if (blockH && s.box === "band") {
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.fillRect(0, y - pad * 0.6, W, blockH + pad * 1.2);
  }
  const line = (t: string, size: number, weight: number, f: string, color: string, lead: number, isHead: boolean) => {
    ctx.font = `${weight} ${size}px ${f}`;
    const w = ctx.measureText(t).width;
    const x = xAt(w);
    if (s.box === "highlight" && isHead) {
      ctx.fillStyle = s.accent;
      ctx.fillRect(x - size * 0.18, y - size * 0.02, w + size * 0.36, size * 1.1);
    }
    ctx.save();
    if (s.box === "shadow") {
      ctx.shadowColor = "rgba(0,0,0,0.55)";
      ctx.shadowBlur = size * 0.25;
      ctx.shadowOffsetY = size * 0.04;
    }
    if (s.box === "outline") {
      ctx.lineJoin = "round";
      ctx.lineWidth = size * 0.12;
      ctx.strokeStyle = "#000";
      ctx.strokeText(t, x, y);
    }
    ctx.fillStyle = s.box === "highlight" && isHead ? "#111111" : color;
    ctx.fillText(t, x, y);
    ctx.restore();
    y += lead;
  };
  for (const t of hLines) line(t, hSize, WEIGHT[s.font], fam, s.ink, hLead, true);
  y += gap;
  for (const t of sLines) line(t, sSize, 500, family(s.font === "impact" ? "inter" : s.font), s.ink, sLead, false);
  if (s.handle.trim() && mode !== "avatar") {
    const hs = Math.max(8, m * 0.032);
    ctx.font = `600 ${hs}px ${family("inter")}`;
    ctx.fillStyle = s.ink;
    ctx.globalAlpha = 0.85;
    const w = ctx.measureText(s.handle).width;
    ctx.fillText(s.handle, s.align === "right" ? pad : W - pad - w, H - pad * 0.6 - hs);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawGuides(ctx: CanvasRenderingContext2D, p: Preset, k: number) {
  ctx.save();
  ctx.lineWidth = Math.max(1, 2 * k * 2);
  ctx.font = `600 ${Math.max(10, 13)}px system-ui, sans-serif`;
  ctx.textBaseline = "top";
  for (const g of p.guides) {
    ctx.setLineDash([8, 6]);
    ctx.strokeStyle = "rgba(0, 235, 199, 0.95)";
    ctx.fillStyle = "rgba(0, 235, 199, 0.95)";
    if (g.kind === "circle") {
      ctx.beginPath();
      ctx.arc(g.cx * k, g.cy * k, g.r * k, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      label(ctx, g.label, Math.max(4, (g.cx - g.r) * k + 4), Math.max(4, (g.cy - g.r) * k - 22));
    } else if (g.kind === "shade") {
      ctx.setLineDash([]);
      ctx.fillStyle = "rgba(239, 69, 101, 0.28)";
      ctx.fillRect(g.x * k, g.y * k, g.w * k, g.h * k);
      ctx.strokeStyle = "rgba(239, 69, 101, 0.9)";
      ctx.strokeRect(g.x * k, g.y * k, g.w * k, g.h * k);
      label(ctx, g.label, g.x * k + 6, g.y * k + 6, "rgba(239, 69, 101, 0.95)");
    } else {
      ctx.strokeRect(g.x * k, g.y * k, g.w * k, g.h * k);
      ctx.setLineDash([]);
      label(ctx, g.label, g.x * k + 6, g.y * k + 6);
    }
  }
  ctx.restore();
}

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, bg = "rgba(0, 150, 130, 0.95)") {
  const w = ctx.measureText(text).width + 10;
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, 19);
  ctx.fillStyle = "#fff";
  ctx.fillText(text, x + 5, y + 3);
}

// ── Editor ──────────────────────────────────────────────────────────────────

const PREVIEW = 640;

function Editor({ tool }: { tool: ToolDef }) {
  const setup = SETUP[tool.slug] ?? SETUP["social-image-maker"];
  const [s, setS] = useState<State>(() => ({ ...BASE, preset: setup.presets[0], ...(setup.mode === "resizer" ? { preset: "ig-portrait" } : {}), ...setup.start }));
  const set = (p: Partial<State>) => setS((x) => ({ ...x, ...p }));
  const [img, setImg] = useState<ImageBitmap | null>(null);
  const [photoName, setPhotoName] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState("");
  const [fontsReady, setFontsReady] = useState(0);
  const view = useRef<HTMLCanvasElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const preset = PRESETS.find((p) => p.id === s.preset) ?? PRESETS[0];
  const W = setup.mode === "avatar" ? s.out : preset.w;
  const H = setup.mode === "avatar" ? s.out : preset.h;
  const k = Math.min(1, PREVIEW / Math.max(W, H));

  useEffect(() => {
    let live = true;
    Promise.all((["inter", "display", "mono"] as Font[]).map((f) => document.fonts.load(`800 40px ${family(f)}`).catch(() => null))).then(() => live && setFontsReady((n) => n + 1));
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    const c = view.current;
    if (!c) return;
    c.width = Math.round(W * k);
    c.height = Math.round(H * k);
    const ctx = c.getContext("2d")!;
    ctx.save();
    ctx.scale(k, k);
    draw(ctx, W, H, s, img, setup.mode);
    ctx.restore();
    if (s.guides && setup.mode !== "avatar") drawGuides(ctx, preset, k);
  }, [s, img, W, H, k, preset, setup.mode, fontsReady]);

  const open = async (f?: File) => {
    if (!f) return;
    setErr("");
    try {
      if (!f.type.startsWith("image/") && !/\.(heic|heif|avif|webp|png|jpe?g|gif|bmp)$/i.test(f.name)) throw new Error("That isn't an image.");
      const bmp = await createImageBitmap(f);
      img?.close();
      setImg(bmp);
      setPhotoName(f.name.replace(/\.[^.]+$/, ""));
      if (setup.mode !== "avatar" && s.bg === "gradient" && setup.mode === "resizer") set({ bg: "blur" });
    } catch {
      setErr("This image couldn't be opened. Try a JPG, PNG or WEBP.");
    }
  };

  const save = async (type: "image/png" | "image/jpeg") => {
    setBusy(type);
    try {
      const c = document.createElement("canvas");
      c.width = W;
      c.height = H;
      draw(c.getContext("2d")!, W, H, s, img, setup.mode);
      const blob = await new Promise<Blob | null>((r) => c.toBlob(r, type, 0.92));
      if (!blob) throw new Error("The image couldn't be saved.");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${photoName || tool.slug}-${W}x${H}.${type === "image/png" ? "png" : "jpg"}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy("");
    }
  };

  const presetOptions = useMemo(() => PRESETS.filter((p) => setup.presets.includes(p.id)).map((p) => ({ value: p.id, label: p.label, group: p.group })), [setup.presets]);
  const textMode = setup.mode === "maker";

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <Panel title="Design" bodyClassName="space-y-5">
        {presetOptions.length > 1 && <Select label={setup.mode === "resizer" ? "Resize for" : "Size"} value={s.preset} onChange={(preset) => set({ preset })} options={presetOptions} />}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void open(e.dataTransfer.files[0]);
          }}
          className="flex flex-wrap items-center gap-2"
        >
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => picker.current?.click()}>
            <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" /> {img ? "Change photo" : setup.mode === "maker" ? "Add a photo (optional)" : "Choose a photo"}
          </button>
          {img && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => (img.close(), setImg(null), setPhotoName(""))}>
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Remove
            </button>
          )}
          <input ref={picker} type="file" accept="image/*" className="hidden" onChange={(e) => void open(e.target.files?.[0])} />
        </div>
        {err && <p className="text-[12.5px] text-red-300">{err}</p>}
        {img && (
          <>
            {setup.mode !== "avatar" && <Segmented label="Photo" value={s.fit} onChange={(fit) => set({ fit, zoom: 1, x: 0, y: 0 })} options={[{ value: "cover", label: "Fill (crop)" }, { value: "contain", label: "Fit (whole photo)" }]} />}
            <Slider label="Zoom" value={s.zoom} onChange={(zoom) => set({ zoom })} min={setup.mode === "avatar" ? 1 : 0.5} max={3} step={0.05} format={(v) => `${Math.round(v * 100)}%`} />
            <div className="grid grid-cols-2 gap-4">
              <Slider label="Move across" value={s.x} onChange={(x) => set({ x })} min={-1} max={1} step={0.02} format={(v) => `${Math.round(v * 100)}`} />
              <Slider label="Move down" value={s.y} onChange={(y) => set({ y })} min={-1} max={1} step={0.02} format={(v) => `${Math.round(v * 100)}`} />
            </div>
            {textMode && <Slider label="Darken photo under text" value={s.dim} onChange={(dim) => set({ dim })} min={0} max={80} format={(v) => `${v}%`} />}
          </>
        )}
        <Segmented
          label="Background"
          value={s.bg}
          onChange={(bg) => set({ bg })}
          options={[
            { value: "gradient", label: "Gradient" },
            { value: "solid", label: "Solid" },
            ...(img && setup.mode !== "avatar" ? [{ value: "blur" as const, label: "Blurred photo" }] : []),
          ]}
        />
        {s.bg !== "blur" && (
          <div className="grid grid-cols-2 gap-3">
            <ColorField label={s.bg === "gradient" ? "From" : "Colour"} value={s.c1} onChange={(c1) => set({ c1 })} />
            {s.bg === "gradient" && <ColorField label="To" value={s.c2} onChange={(c2) => set({ c2 })} />}
          </div>
        )}
        {s.bg === "gradient" && <Slider label="Gradient angle" value={s.angle} onChange={(angle) => set({ angle })} min={0} max={360} format={(v) => `${v}°`} />}

        {setup.mode === "avatar" && (
          <>
            <Segmented label="Shape" value={s.shape} onChange={(shape) => set({ shape })} options={[{ value: "circle", label: "Circle" }, { value: "rounded", label: "Rounded" }, { value: "square", label: "Square" }]} />
            {s.shape !== "square" && <Slider label="Ring" value={s.ring} onChange={(ring) => set({ ring })} min={0} max={12} format={(v) => (v ? `${v}%` : "None")} />}
            {s.ring > 0 && s.shape !== "square" && <ColorField label="Ring colour" value={s.ringColor} onChange={(ringColor) => set({ ringColor })} />}
            <Select label="Size" value={String(s.out)} onChange={(v) => set({ out: Number(v) })} options={[{ value: "400", label: "400 × 400" }, { value: "800", label: "800 × 800" }, { value: "1080", label: "1080 × 1080" }]} />
          </>
        )}

        {textMode && (
          <>
            <hr className="border-line" />
            <TextArea label="Headline" value={s.headline} onChange={(headline) => set({ headline })} rows={2} />
            <TextInput label="Second line" value={s.sub} onChange={(sub) => set({ sub })} />
            <TextInput label="Handle or website" value={s.handle} onChange={(handle) => set({ handle })} placeholder="@yourhandle" />
            <Select
              label="Font"
              value={s.font}
              onChange={(font) => set({ font })}
              options={[
                { value: "display", label: "Jakarta Sans (bold, modern)" },
                { value: "inter", label: "Inter (clean)" },
                { value: "serif", label: "Georgia (serif)" },
                { value: "impact", label: "Impact (thumbnail caps)" },
                { value: "mono", label: "Plex Mono (code)" },
              ]}
            />
            <Slider label="Text size" value={s.size} onChange={(size) => set({ size })} min={3} max={24} step={0.5} format={(v) => `${v}%`} />
            <div className="grid grid-cols-2 gap-3">
              <ColorField label="Text" value={s.ink} onChange={(ink) => set({ ink })} />
              {s.box === "highlight" && <ColorField label="Highlight" value={s.accent} onChange={(accent) => set({ accent })} />}
            </div>
            <Segmented label="Align" value={s.align} onChange={(align) => set({ align })} options={[{ value: "left", label: "Left" }, { value: "center", label: "Centre" }, { value: "right", label: "Right" }]} />
            <Segmented label="Position" value={s.pos} onChange={(pos) => set({ pos })} options={[{ value: "top", label: "Top" }, { value: "middle", label: "Middle" }, { value: "bottom", label: "Bottom" }]} />
            <Select
              label="Make text stand out"
              value={s.box}
              onChange={(box) => set({ box })}
              options={[
                { value: "shadow", label: "Soft shadow" },
                { value: "outline", label: "Black outline" },
                { value: "highlight", label: "Highlighter bars" },
                { value: "band", label: "Dark band" },
                { value: "none", label: "Nothing" },
              ]}
            />
          </>
        )}
      </Panel>

      <div className="min-w-0 space-y-4">
        <Panel
          title={`${W} × ${H} px`}
          actions={
            <div className="flex items-center gap-1.5">
              <button type="button" className="btn btn-primary btn-sm" disabled={!!busy || (setup.mode !== "maker" && !img)} onClick={() => save("image/png")}>
                <Download className="h-3.5 w-3.5" aria-hidden="true" /> PNG
              </button>
              {setup.mode !== "avatar" || s.shape === "square" ? (
                <button type="button" className="btn btn-secondary btn-sm" disabled={!!busy || (setup.mode !== "maker" && !img)} onClick={() => save("image/jpeg")}>
                  JPG
                </button>
              ) : null}
            </div>
          }
        >
          <div className="flex justify-center rounded-xl bg-[repeating-conic-gradient(#e5e7eb_0_25%,#fff_0_50%)] bg-[length:20px_20px] p-3 ring-1 ring-line">
            <canvas ref={view} className="h-auto max-w-full" style={{ maxHeight: 560 }} aria-label="Image preview" />
          </div>
          {setup.mode !== "avatar" && preset.guides.length > 0 && (
            <div className="mt-3">
              <Toggle label="Show safe areas (not saved in the image)" checked={s.guides} onChange={(guides) => set({ guides })} />
            </div>
          )}
          {preset.note && <p className="mt-2 text-[12.5px] leading-relaxed text-fg-muted">{preset.note}</p>}
          {setup.mode !== "maker" && !img && <p className="mt-2 text-[13px] text-fg-muted">Choose a photo to start. It stays on your device.</p>}
        </Panel>
        {preset.id === "yt-thumb" && (
          <Panel title="How it looks small">
            <div className="flex items-end gap-4">
              {[168, 246, 360].map((w) => (
                <div key={w} className="text-center">
                  <SmallPreview s={s} img={img} W={W} H={H} width={w} mode={setup.mode} ready={fontsReady} />
                  <span className="mt-1 block text-[11.5px] text-fg-muted">{w}px</span>
                </div>
              ))}
            </div>
          </Panel>
        )}
      </div>
    </div>
  );
}

/** The image drawn small (no guides), to judge whether it reads at feed size. */
function SmallPreview({ s, img, W, H, width, mode, ready }: { s: State; img: ImageBitmap | null; W: number; H: number; width: number; mode: Mode; ready: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const k = (width * 2) / W;
    c.width = Math.round(W * k);
    c.height = Math.round(H * k);
    const ctx = c.getContext("2d")!;
    ctx.scale(k, k);
    draw(ctx, W, H, s, img, mode);
  }, [s, img, W, H, width, mode, ready]);
  return <canvas ref={ref} className="rounded-md ring-1 ring-line" style={{ width }} aria-hidden="true" />;
}

export default function SocialCanvasTools({ tool }: { tool: ToolDef }) {
  return <Editor key={tool.slug} tool={tool} />;
}

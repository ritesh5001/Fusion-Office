"use client";

/**
 * Phase 7 PDF jobs: PDF to WebP, odd or even pages, duplicate pages, change
 * the password, add a date, add margins, text to PDF and page screenshots.
 * Engines load only when a tool runs.
 */
import { PDF, derived, parseRanges, selectPages, stem, type ToolFile } from "@/lib/tools/files";
import type { Position } from "@/lib/tools/processors/stamp";
import type { LoadedFile, ProgressFn, ToolSpec } from "./ToolRunner";
import { ColorField, NumberField, PagesField, Segmented, Select, TextArea, TextInput, Toggle } from "./controls";

const extras = () => import("@/lib/tools/processors/pdfExtras");
const organize = () => import("@/lib/tools/processors/organize");
const security = () => import("@/lib/tools/processors/security");

const pdfOut = (name: string, bytes: Uint8Array): ToolFile => ({ name, bytes, type: PDF });
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const Note = ({ children }: { children: React.ReactNode }) => <p className="text-[12px] leading-relaxed text-fg-muted">{children}</p>;
const Warn = ({ children }: { children: React.ReactNode }) => <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-[12px] leading-relaxed text-amber-200">{children}</p>;
const countOf = async (f: LoadedFile) => f.pages ?? (await (await organize()).pageCount(f.bytes));

async function eachFile(files: LoadedFile[], progress: ProgressFn, fn: (f: LoadedFile) => Promise<ToolFile>) {
  const out: ToolFile[] = [];
  for (const [i, f] of files.entries()) {
    progress(files.length > 1 ? `File ${i + 1} of ${files.length}…` : "Working…", i / files.length);
    out.push(await fn(f));
  }
  return out;
}

const isWebp = (b: Uint8Array) => b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45;

// ─── PDF to WebP ────────────────────────────────────────────────────

const pdfToWebp: ToolSpec<{ dpi: number; quality: number; pages: string }> = {
  action: "Convert to WebP",
  defaults: { dpi: 150, quality: 85, pages: "all" },
  Options: ({ options: o, set }) => (
    <>
      <Segmented label="Resolution" value={o.dpi} onChange={(dpi) => set({ dpi })} options={[{ value: 96, label: "Screen", hint: "96 DPI" }, { value: 150, label: "Standard", hint: "150 DPI" }, { value: 220, label: "Sharp", hint: "220 DPI" }, { value: 300, label: "Print", hint: "300 DPI" }]} />
      <Segmented label="Quality" value={o.quality} onChange={(quality) => set({ quality })} options={[{ value: 70, label: "Smaller" }, { value: 85, label: "Balanced" }, { value: 95, label: "Best" }, { value: 100, label: "Lossless" }]} />
      <PagesField value={o.pages} onChange={(pages) => set({ pages })} />
      <Note>WebP files are usually 25–35% smaller than JPG at the same quality, and every current browser shows them. Several pages come as a ZIP.</Note>
    </>
  ),
  run: async ([f], o, progress) => {
    const { pdfToImages } = await import("@/lib/tools/processors/images");
    const files = await pdfToImages(f, { format: "webp", dpi: o.dpi, quality: o.quality / 100, pages: selectPages(o.pages, await countOf(f)) }, (d, t) => progress(`Rendering page ${Math.min(d + 1, t)} of ${t}…`, d / t));
    if (files.length && !isWebp(files[0].bytes)) throw new Error("This browser can't save WebP images. Try Chrome, Edge or Firefox, or use PDF to PNG.");
    return { files, summary: `${plural(files.length, "WebP image")} ready.` };
  },
};

// ─── Odd or even pages ──────────────────────────────────────────────

const oddEven: ToolSpec<{ which: "odd" | "even" | "both" }> = {
  action: "Extract pages",
  defaults: { which: "odd" },
  Options: ({ options: o, set, files }) => (
    <>
      <Segmented
        label="Pages to keep"
        value={o.which}
        onChange={(which) => set({ which })}
        options={[
          { value: "odd", label: "Odd pages", hint: "1, 3, 5…" },
          { value: "even", label: "Even pages", hint: "2, 4, 6…" },
          { value: "both", label: "Both, as two files", hint: "Odd and even" },
        ]}
      />
      <Note>
        Handy for printing on both sides with a single-sided printer: print the odd pages, turn the stack over, then print the even pages.
        {files[0]?.pages ? ` This PDF has ${files[0].pages} pages.` : ""}
      </Note>
    </>
  ),
  run: async ([f], o) => {
    const x = await extras();
    const n = await countOf(f);
    const make = async (which: "odd" | "even") => {
      const pages = x.oddEvenPages(n, which);
      if (!pages.length) throw new Error("This PDF has only one page, so it has no even pages.");
      return pdfOut(derived(f.name, `${which}-pages`), await x.pagesInOrder(f.bytes, pages));
    };
    if (o.which === "both") {
      const files = [await make("odd"), ...(n > 1 ? [await make("even")] : [])];
      return { files, summary: `${plural(Math.ceil(n / 2), "odd page")} and ${plural(Math.floor(n / 2), "even page")} saved as separate files.` };
    }
    const count = o.which === "odd" ? Math.ceil(n / 2) : Math.floor(n / 2);
    return { files: [await make(o.which)], summary: `${plural(count, `${o.which} page`)} saved.` };
  },
};

// ─── Duplicate pages ────────────────────────────────────────────────

const duplicate: ToolSpec<{ copies: number; mode: "each" | "whole"; pages: string }> = {
  action: "Duplicate pages",
  defaults: { copies: 2, mode: "each", pages: "" },
  Options: ({ options: o, set }) => (
    <>
      <NumberField label="Copies" value={o.copies} min={2} max={50} onChange={(copies) => set({ copies })} />
      <Segmented
        label="Order"
        value={o.mode}
        onChange={(mode) => set({ mode })}
        options={[
          { value: "each", label: "Each page in place", hint: "1 1 2 2 3 3" },
          { value: "whole", label: "Whole document again", hint: "1 2 3 1 2 3" },
        ]}
      />
      <TextInput label="Only these pages (optional)" hint="Leave empty to duplicate every page." value={o.pages} onChange={(pages) => set({ pages })} placeholder="1, 3-4" />
      <Note>Useful for printing several copies of a form on one sheet run, or a set of tickets or labels.</Note>
    </>
  ),
  run: async ([f], o) => {
    const x = await extras();
    const n = await countOf(f);
    const only = o.pages.trim() ? [...new Set(parseRanges(o.pages, n).flat())] : undefined;
    const plan = x.duplicatePlan(n, o.copies, o.mode, only);
    return { files: [pdfOut(derived(f.name, "duplicated"), await x.pagesInOrder(f.bytes, plan))], summary: `${plural(n, "page")} became ${plural(plan.length, "page")}.` };
  },
};

// ─── Change password ────────────────────────────────────────────────

type PwOpts = { current: string; password: string; confirm: string; allowPrinting: boolean; allowCopying: boolean; allowEditing: boolean };
const changePassword: ToolSpec<PwOpts> = {
  action: "Change password",
  defaults: { current: "", password: "", confirm: "", allowPrinting: true, allowCopying: false, allowEditing: false },
  Options: ({ options: o, set }) => (
    <>
      <TextInput label="Current password" type="password" autoComplete="current-password" value={o.current} onChange={(current) => set({ current })} />
      <TextInput label="New password" type="password" autoComplete="new-password" value={o.password} onChange={(password) => set({ password })} />
      <TextInput label="Repeat new password" type="password" autoComplete="new-password" value={o.confirm} onChange={(confirm) => set({ confirm })} />
      <Toggle label="Allow printing" checked={o.allowPrinting} onChange={(allowPrinting) => set({ allowPrinting })} />
      <Toggle label="Allow copying text" checked={o.allowCopying} onChange={(allowCopying) => set({ allowCopying })} />
      <Toggle label="Allow editing" checked={o.allowEditing} onChange={(allowEditing) => set({ allowEditing })} />
      <Note>The file is unlocked with the current password and locked again with the new one (AES-256), all in your browser. Neither password is sent anywhere.</Note>
    </>
  ),
  validate: (_f, o) => (!o.current ? "Type the current password." : o.password.length < 4 ? "Use at least 4 characters for the new password." : o.password !== o.confirm ? "The new passwords don't match." : o.password === o.current ? "The new password is the same as the current one." : null),
  run: async ([f], o, progress) => {
    const s = await security();
    progress("Unlocking…", 0.2);
    const open = await s.unlockPdf(f.bytes, o.current);
    progress("Locking with the new password…", 0.6);
    const locked = await s.protectPdf(open, { userPassword: o.password, allowPrinting: o.allowPrinting, allowCopying: o.allowCopying, allowEditing: o.allowEditing });
    return { files: [pdfOut(derived(f.name, "new-password"), locked)], summary: "The PDF now opens with the new password only." };
  },
};

// ─── Add a date ─────────────────────────────────────────────────────

const DATE_FORMATS = [
  { value: "dd/MM/yyyy", label: "10/12/2026" },
  { value: "dd-MM-yyyy", label: "10-12-2026" },
  { value: "d MMM yyyy", label: "10 Dec 2026" },
  { value: "d MMMM yyyy", label: "10 December 2026" },
  { value: "MMMM d, yyyy", label: "December 10, 2026" },
  { value: "MM/dd/yyyy", label: "12/10/2026" },
  { value: "yyyy-MM-dd", label: "2026-12-10 (ISO)" },
] as const;
type DateFormat = (typeof DATE_FORMATS)[number]["value"];

export function formatDate(d: Date, f: DateFormat, time: boolean) {
  const dd = String(d.getDate()).padStart(2, "0");
  const MM = String(d.getMonth() + 1).padStart(2, "0");
  const y = d.getFullYear();
  const mon = d.toLocaleString("en-GB", { month: "short" });
  const month = d.toLocaleString("en-GB", { month: "long" });
  const s = {
    "dd/MM/yyyy": `${dd}/${MM}/${y}`,
    "dd-MM-yyyy": `${dd}-${MM}-${y}`,
    "d MMM yyyy": `${d.getDate()} ${mon} ${y}`,
    "d MMMM yyyy": `${d.getDate()} ${month} ${y}`,
    "MMMM d, yyyy": `${month} ${d.getDate()}, ${y}`,
    "MM/dd/yyyy": `${MM}/${dd}/${y}`,
    "yyyy-MM-dd": `${y}-${MM}-${dd}`,
  }[f];
  return time ? `${s} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}` : s;
}

const SLOTS: { value: Position; label: string }[] = [
  { value: "top-left", label: "Top left" },
  { value: "top-center", label: "Top centre" },
  { value: "top-right", label: "Top right" },
  { value: "bottom-left", label: "Bottom left" },
  { value: "bottom-center", label: "Bottom centre" },
  { value: "bottom-right", label: "Bottom right" },
];

type DateOpts = { when: "today" | "custom"; custom: string; format: DateFormat; time: boolean; prefix: string; position: Position; fontSize: number; color: string; pages: string };
const addDate: ToolSpec<DateOpts> = {
  action: "Add date",
  defaults: { when: "today", custom: "", format: "d MMM yyyy", time: false, prefix: "Date: ", position: "top-right", fontSize: 10, color: "#111827", pages: "all" },
  Options: ({ options: o, set }) => {
    const sample = formatDate(o.when === "custom" && o.custom ? new Date(`${o.custom}T09:30`) : new Date(), o.format, o.time);
    return (
      <>
        <Segmented label="Date" value={o.when} onChange={(when) => set({ when })} options={[{ value: "today", label: "Today" }, { value: "custom", label: "Pick a date" }]} />
        {o.when === "custom" && <TextInput label="Date" type="date" value={o.custom} onChange={(custom) => set({ custom })} />}
        <Select label="Format" value={o.format} onChange={(format) => set({ format })} options={DATE_FORMATS.map((d) => ({ value: d.value, label: d.label }))} />
        <Toggle label="Include the time" checked={o.time} onChange={(time) => set({ time })} />
        <TextInput label="Text before the date" value={o.prefix} onChange={(prefix) => set({ prefix })} placeholder="Date: " />
        <Select label="Position" value={o.position} onChange={(position) => set({ position })} options={SLOTS} />
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="Size" value={o.fontSize} min={6} max={36} suffix="pt" onChange={(fontSize) => set({ fontSize })} />
          <ColorField label="Colour" value={o.color} onChange={(color) => set({ color })} />
        </div>
        <PagesField value={o.pages} onChange={(pages) => set({ pages })} />
        <Note>
          Preview: <span className="font-medium text-fg">{`${o.prefix}${sample}`}</span>
        </Note>
      </>
    );
  },
  validate: (_f, o) => (o.when === "custom" && !o.custom ? "Pick the date to add." : null),
  run: async (files, o, progress) => {
    const date = formatDate(o.when === "custom" ? new Date(`${o.custom}T${new Date().toTimeString().slice(0, 5)}`) : new Date(), o.format, o.time);
    const label = `${o.prefix}${date}`;
    const slot = ["top-left", "top-center", "top-right", "bottom-left", "bottom-center", "bottom-right"].indexOf(o.position);
    const header: [string, string, string] = ["", "", ""];
    const footer: [string, string, string] = ["", "", ""];
    (slot < 3 ? header : footer)[slot % 3] = label;
    const { addHeaderFooter } = await import("@/lib/tools/processors/stamp");
    return {
      files: await eachFile(files, progress, async (f) => pdfOut(derived(f.name, "dated"), await addHeaderFooter(f.bytes, { header, footer, fontSize: o.fontSize, color: o.color, margin: 28, rule: false, fileName: f.name, date }, selectPages(o.pages, await countOf(f))))),
      summary: `Added “${label}”.`,
    };
  },
};

// ─── Margins ────────────────────────────────────────────────────────

type MarginOpts = { unit: "mm" | "in" | "pt"; all: boolean; top: number; right: number; bottom: number; left: number; gutter: number; pages: string };
const UNIT = { mm: 72 / 25.4, in: 72, pt: 1 } as const;
const margins: ToolSpec<MarginOpts> = {
  action: "Add margins",
  defaults: { unit: "mm", all: true, top: 15, right: 15, bottom: 15, left: 15, gutter: 0, pages: "all" },
  Options: ({ options: o, set }) => {
    const max = o.unit === "in" ? 4 : o.unit === "mm" ? 100 : 288;
    const step = o.unit === "in" ? 0.1 : 1;
    return (
      <>
        <Segmented label="Unit" value={o.unit} onChange={(unit) => set({ unit })} options={[{ value: "mm", label: "mm" }, { value: "in", label: "inches" }, { value: "pt", label: "points" }]} />
        <Toggle label="Same on every side" checked={o.all} onChange={(all) => set(all ? { all, right: o.top, bottom: o.top, left: o.top } : { all })} />
        {o.all ? (
          <NumberField label="Margin" value={o.top} min={0} max={max} step={step} suffix={o.unit} onChange={(v) => set({ top: v, right: v, bottom: v, left: v })} />
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="Top" value={o.top} min={0} max={max} step={step} suffix={o.unit} onChange={(top) => set({ top })} />
            <NumberField label="Bottom" value={o.bottom} min={0} max={max} step={step} suffix={o.unit} onChange={(bottom) => set({ bottom })} />
            <NumberField label="Left" value={o.left} min={0} max={max} step={step} suffix={o.unit} onChange={(left) => set({ left })} />
            <NumberField label="Right" value={o.right} min={0} max={max} step={step} suffix={o.unit} onChange={(right) => set({ right })} />
          </div>
        )}
        <NumberField label="Binding gutter (optional)" value={o.gutter} min={0} max={max} step={step} suffix={o.unit} onChange={(gutter) => set({ gutter })} />
        <Note>The gutter is extra space on the inside edge for binding: left of odd pages, right of even pages.</Note>
        <PagesField value={o.pages} onChange={(pages) => set({ pages })} />
        <Note>The pages get bigger and the content stays the same size, so nothing is redrawn: text stays selectable and links keep working. To fit pages back on A4 afterwards, use Resize pages.</Note>
      </>
    );
  },
  validate: (_f, o) => ([o.top, o.right, o.bottom, o.left, o.gutter].some((v) => v > 0) ? null : "Set a margin above zero."),
  run: async (files, o, progress) => {
    const k = UNIT[o.unit];
    const { addMargins } = await extras();
    return {
      files: await eachFile(files, progress, async (f) =>
        pdfOut(derived(f.name, "margins"), await addMargins(f.bytes, { top: o.top * k, right: o.right * k, bottom: o.bottom * k, left: o.left * k, gutter: o.gutter * k }, selectPages(o.pages, await countOf(f)))),
      ),
    };
  },
};

// ─── Text to PDF ────────────────────────────────────────────────────

const PAPERS = { a4: [595.28, 841.89], letter: [612, 792], legal: [612, 1008], a5: [419.53, 595.28] } as const;
type TextOpts = { text: string; title: string; font: "helvetica" | "times" | "courier"; size: number; paper: keyof typeof PAPERS; landscape: boolean; margin: number; lineNumbers: boolean; pageNumbers: boolean; wrap: boolean };

const textToPdf: ToolSpec<TextOpts> = {
  action: "Make PDF",
  noFiles: true,
  defaults: { text: "", title: "", font: "helvetica", size: 11, paper: "a4", landscape: false, margin: 20, lineNumbers: false, pageNumbers: true, wrap: true },
  Options: ({ options: o, set }) => {
    const odd = o.text ? (() => {
      const set_ = new Set<string>();
      for (const ch of o.text) {
        const c = ch.codePointAt(0)!;
        if (c > 255 && !"€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ".includes(ch)) set_.add(ch);
      }
      return [...set_];
    })() : [];
    return (
      <>
        <TextArea label="Text" value={o.text} onChange={(text) => set({ text })} rows={10} placeholder="Paste or type text. Line breaks are kept." />
        {odd.length > 0 && (
          <Warn>
            The built-in PDF fonts can&apos;t draw {odd.slice(0, 8).join(" ")}
            {odd.length > 8 ? "…" : ""}, so they&apos;ll show as “?”. For Hindi and other scripts, use Markdown to PDF.
          </Warn>
        )}
        <TextInput label="Title (optional)" value={o.title} onChange={(title) => set({ title })} placeholder="Printed at the top of page 1" />
        <Select label="Font" value={o.font} onChange={(font) => set({ font })} options={[{ value: "helvetica", label: "Sans (Helvetica)" }, { value: "times", label: "Serif (Times)" }, { value: "courier", label: "Monospace (Courier)" }]} />
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="Size" value={o.size} min={6} max={24} suffix="pt" onChange={(size) => set({ size })} />
          <NumberField label="Margin" value={o.margin} min={5} max={50} suffix="mm" onChange={(margin) => set({ margin })} />
        </div>
        <Segmented label="Paper" value={o.paper} onChange={(paper) => set({ paper })} options={[{ value: "a4", label: "A4" }, { value: "letter", label: "Letter" }, { value: "legal", label: "Legal" }, { value: "a5", label: "A5" }]} />
        <Toggle label="Landscape" checked={o.landscape} onChange={(landscape) => set({ landscape })} />
        <Toggle label="Wrap long lines" hint="Off: lines are cut at the margin, like code printouts." checked={o.wrap} onChange={(wrap) => set({ wrap })} />
        <Toggle label="Line numbers" checked={o.lineNumbers} onChange={(lineNumbers) => set({ lineNumbers })} />
        <Toggle label="Page numbers" checked={o.pageNumbers} onChange={(pageNumbers) => set({ pageNumbers })} />
      </>
    );
  },
  validate: (_f, o) => (o.text.trim() ? null : "Type or paste some text first."),
  run: async (_files, o) => {
    const { textToPdf: make } = await extras();
    const r = await make(o.text, { font: o.font, size: o.size, leading: 1.4, paper: [...PAPERS[o.paper]] as [number, number], landscape: o.landscape, margin: o.margin * (72 / 25.4), title: o.title, lineNumbers: o.lineNumbers, pageNumbers: o.pageNumbers, wrap: o.wrap });
    const name = `${(o.title || "text").replace(/[\\/:*?"<>|]+/g, "-").slice(0, 60)}.pdf`;
    return { files: [pdfOut(name, r.bytes)], summary: `${plural(r.pages, "page")}.${r.replaced ? ` ${plural(r.replaced, "character")} the PDF fonts can't draw became “?”.` : ""}` };
  },
};

// ─── Page screenshot ────────────────────────────────────────────────

type ShotOpts = { pages: string; scale: number; format: "png" | "jpg" | "webp"; trim: boolean; padding: number; frame: "none" | "shadow" | "border"; background: string };

async function trimCanvas(c: HTMLCanvasElement, pad: number) {
  const ctx = c.getContext("2d")!;
  const { data, width, height } = ctx.getImageData(0, 0, c.width, c.height);
  let top = height, left = width, right = -1, bottom = -1;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (data[i] < 245 || data[i + 1] < 245 || data[i + 2] < 245) {
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
      }
    }
  if (right < 0) return c;
  const x0 = Math.max(0, left - pad), y0 = Math.max(0, top - pad);
  const w = Math.min(width, right + pad + 1) - x0, h = Math.min(height, bottom + pad + 1) - y0;
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  out.getContext("2d")!.drawImage(c, x0, y0, w, h, 0, 0, w, h);
  return out;
}

function framed(c: HTMLCanvasElement, frame: ShotOpts["frame"], bg: string) {
  if (frame === "none") return c;
  const m = frame === "shadow" ? Math.round(Math.max(c.width, c.height) * 0.06) : Math.max(2, Math.round(c.width / 400));
  const out = document.createElement("canvas");
  out.width = c.width + 2 * m;
  out.height = c.height + 2 * m;
  const ctx = out.getContext("2d")!;
  ctx.fillStyle = frame === "shadow" ? bg : "#d1d5db";
  ctx.fillRect(0, 0, out.width, out.height);
  if (frame === "shadow") {
    ctx.shadowColor = "rgba(0,0,0,0.28)";
    ctx.shadowBlur = m * 0.6;
    ctx.shadowOffsetY = m * 0.15;
    ctx.fillStyle = "#fff";
    ctx.fillRect(m, m, c.width, c.height);
    ctx.shadowColor = "transparent";
  }
  ctx.drawImage(c, m, m);
  return out;
}

const pdfScreenshot: ToolSpec<ShotOpts> = {
  action: "Take screenshot",
  defaults: { pages: "1", scale: 2, format: "png", trim: true, padding: 24, frame: "none", background: "#eef2ff" },
  Options: ({ options: o, set, files }) => (
    <>
      <TextInput label="Pages" hint={`Page numbers or ranges. This PDF has ${files[0]?.pages ?? "?"} pages; type “all” for every page.`} value={o.pages} onChange={(pages) => set({ pages })} placeholder="1" />
      <Segmented label="Sharpness" value={o.scale} onChange={(scale) => set({ scale })} options={[{ value: 1, label: "1×", hint: "72 DPI" }, { value: 2, label: "2×", hint: "Retina" }, { value: 3, label: "3×", hint: "Crisp" }, { value: 4, label: "4×", hint: "Print" }]} />
      <Toggle label="Crop to the content" hint="Cuts the empty white page edges." checked={o.trim} onChange={(trim) => set({ trim })} />
      {o.trim && <NumberField label="Space around the content" value={o.padding} min={0} max={200} suffix="px" onChange={(padding) => set({ padding })} />}
      <Segmented label="Frame" value={o.frame} onChange={(frame) => set({ frame })} options={[{ value: "none", label: "None" }, { value: "shadow", label: "Shadow", hint: "On a background" }, { value: "border", label: "Thin border" }]} />
      {o.frame === "shadow" && <ColorField label="Background" value={o.background} onChange={(background) => set({ background })} />}
      <Segmented label="Format" value={o.format} onChange={(format) => set({ format })} options={[{ value: "png", label: "PNG", hint: "Sharp text" }, { value: "jpg", label: "JPG", hint: "Smaller" }, { value: "webp", label: "WebP", hint: "Smallest" }]} />
    </>
  ),
  validate: (_f, o) => (o.pages.trim() ? null : "Type the page to capture, like 1."),
  run: async ([f], o, progress) => {
    const { openPdf, renderToCanvas, canvasToBytes } = await import("@/lib/tools/pdfjs");
    const n = await countOf(f);
    const pages = o.pages.trim().toLowerCase() === "all" ? [...Array(n).keys()] : [...new Set(parseRanges(o.pages, n).flat())];
    if (!pages.length) throw new Error(`Type page numbers between 1 and ${n}.`);
    const doc = await openPdf(f.bytes);
    const type = o.format === "png" ? "image/png" : o.format === "webp" ? "image/webp" : "image/jpeg";
    const out: ToolFile[] = [];
    try {
      for (const [k, i] of pages.entries()) {
        progress(`Capturing page ${i + 1}…`, k / pages.length);
        let c = await renderToCanvas(doc, i, o.scale);
        if (o.trim) c = await trimCanvas(c, o.padding);
        c = framed(c, o.frame, o.background);
        out.push({ name: `${stem(f.name)}-page-${i + 1}.${o.format}`, bytes: await canvasToBytes(c, type, 0.92), type });
      }
    } finally {
      await doc.destroy();
    }
    return { files: out, summary: `${plural(out.length, "screenshot")} ready.` };
  },
};

export const PDF_SPECS_7 = {
  "pdf-to-webp": pdfToWebp,
  "pdf-extract-odd-even": oddEven,
  "pdf-duplicate": duplicate,
  "pdf-change-password": changePassword,
  "pdf-add-date": addDate,
  "pdf-margins": margins,
  "text-to-pdf": textToPdf,
  "pdf-screenshot": pdfScreenshot,
} as unknown as Record<string, ToolSpec<never>>;

"use client";

/** Link previews and share images: SERP / social card previewer, Open Graph image maker, code screenshots. */
import { useEffect, useMemo, useRef, useState } from "react";
import { ImageUp } from "lucide-react";
import { CODE_THEMES, LANGS, guessLang, tokenize, type Lang } from "@/lib/tools/engines/highlight";
import { escapeXml, svgToPng } from "@/lib/tools/svgImage";
import type { ToolDef } from "@/lib/tools/registry";
import { ColorField, Segmented, Select, Slider, TextArea, TextInput, Toggle } from "../controls";
import { PresetChips } from "../shells/CalcShell";
import { StudioShell } from "../shells/StudioShell";
import { DownloadButton } from "../shells/parts";
import { cn } from "@/lib/cn";

const SANS = "Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";
const MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace";

let measureCtx: CanvasRenderingContext2D | null = null;
/** Width of text in px, using the browser's own font metrics. */
function textWidth(text: string, font: string): number {
  if (typeof document === "undefined") return text.length * 8;
  measureCtx ??= document.createElement("canvas").getContext("2d");
  if (!measureCtx) return text.length * 8;
  measureCtx.font = font;
  return measureCtx.measureText(text).width;
}

/** Cuts text to fit a pixel width, adding an ellipsis like Google does. */
function fit(text: string, max: number, font: string): { text: string; cut: boolean } {
  if (textWidth(text, font) <= max) return { text, cut: false };
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (textWidth(`${text.slice(0, mid)}…`, font) <= max) lo = mid;
    else hi = mid - 1;
  }
  return { text: `${text.slice(0, lo).replace(/\s+\S*$/, "")} …`, cut: true };
}

/** Word-wraps text into lines that fit a width. */
function wrap(text: string, max: number, font: string, maxLines: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const w of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${w}` : w;
      if (textWidth(next, font) > max && line) {
        out.push(line);
        line = w;
      } else line = next;
    }
    out.push(line);
  }
  if (out.length > maxLines) {
    const kept = out.slice(0, maxLines);
    kept[maxLines - 1] = fit(`${kept[maxLines - 1]} ${out.slice(maxLines).join(" ")}`, max, font).text;
    return kept;
  }
  return out;
}

function useImageFile() {
  const [url, setUrl] = useState("");
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  const pick = (f: File | undefined) => {
    if (!f || !f.type.startsWith("image/")) return;
    setUrl(URL.createObjectURL(f));
  };
  return { url, pick, clear: () => setUrl("") };
}

async function toDataUrl(url: string): Promise<string> {
  if (!url || url.startsWith("data:")) return url;
  const b = await (await fetch(url)).blob();
  return new Promise((res) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.readAsDataURL(b);
  });
}

function ImagePick({ label, img }: { label: string; img: ReturnType<typeof useImageFile> }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="space-y-1.5">
      <p className="text-[13px] font-medium text-fg">{label}</p>
      <div className="flex items-center gap-2">
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => input.current?.click()}>
          <ImageUp className="h-3.5 w-3.5" aria-hidden="true" /> {img.url ? "Change image" : "Choose image"}
        </button>
        {img.url && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={img.clear}>
            Remove
          </button>
        )}
        <input ref={input} type="file" accept="image/*" className="hidden" onChange={(e) => img.pick(e.target.files?.[0])} />
      </div>
    </div>
  );
}

// ── Meta tag previewer ───────────────────────────────────────────────────

interface Meta {
  title: string;
  description: string;
  url: string;
  site: string;
  imageUrl: string;
  twitter: string;
  card: "summary_large_image" | "summary";
}

function parseHead(html: string): Partial<Meta> {
  const d = new DOMParser().parseFromString(html, "text/html");
  const m = (sel: string) => d.querySelector(sel)?.getAttribute("content")?.trim() ?? "";
  return {
    title: m('meta[property="og:title"]') || d.querySelector("title")?.textContent?.trim() || "",
    description: m('meta[name="description"]') || m('meta[property="og:description"]'),
    url: m('meta[property="og:url"]') || d.querySelector('link[rel="canonical"]')?.getAttribute("href") || "",
    site: m('meta[property="og:site_name"]'),
    imageUrl: m('meta[property="og:image"]') || m('meta[name="twitter:image"]'),
    twitter: m('meta[name="twitter:site"]'),
    card: m('meta[name="twitter:card"]') === "summary" ? "summary" : "summary_large_image",
  };
}

const host = (u: string) => {
  try {
    return new URL(u).host.replace(/^www\./, "");
  } catch {
    return u.replace(/^https?:\/\//, "").split("/")[0] || "example.com";
  }
};

function crumbs(u: string) {
  try {
    const x = new URL(u);
    const parts = x.pathname.split("/").filter(Boolean);
    return `${x.protocol}//${x.host}${parts.length ? ` › ${parts.map(decodeURIComponent).join(" › ")}` : ""}`;
  } catch {
    return u;
  }
}

function MetaPreviewer() {
  const [m, setM] = useState<Meta>({
    title: "GST Invoice Generator – Free PDF Invoices | Fusion Office",
    description: "Make GST-compliant tax invoices with HSN codes, CGST/SGST/IGST split and your logo. Download as PDF in seconds. Free for Indian businesses.",
    url: "https://www.example.com/tools/gst-invoice-generator",
    site: "Fusion Office",
    imageUrl: "https://www.example.com/og/gst-invoice.png",
    twitter: "@example",
    card: "summary_large_image",
  });
  const [head, setHead] = useState("");
  const [mobile, setMobile] = useState(false);
  const img = useImageFile();
  const set = (p: Partial<Meta>) => setM((x) => ({ ...x, ...p }));

  const titleFont = mobile ? "18px Arial" : "20px Arial";
  const t = fit(m.title, mobile ? 520 : 600, titleFont);
  const descMax = mobile ? 120 : 158;
  const desc = m.description.length > descMax ? `${m.description.slice(0, descMax).replace(/\s+\S*$/, "")} …` : m.description;
  const titleW = Math.round(textWidth(m.title, "20px Arial"));

  const warnings = [
    ...(t.cut ? [`The title is ${titleW} px wide; Google shows about 600 px on desktop, so it's cut.`] : []),
    ...(m.description.length > 160 ? [`The description is ${m.description.length} characters; Google usually shows 150–160.`] : []),
    ...(m.description.length && m.description.length < 70 ? ["The description is short. Google may write its own from the page."] : []),
    ...(!m.imageUrl ? ["No og:image: most apps will show a plain link with no picture."] : !/^https:\/\//.test(m.imageUrl) ? ["og:image should be a full https:// URL."] : []),
  ];

  const tags = [
    `<title>${escapeXml(m.title)}</title>`,
    `<meta name="description" content="${escapeXml(m.description)}">`,
    m.url && `<link rel="canonical" href="${escapeXml(m.url)}">`,
    "",
    `<meta property="og:type" content="website">`,
    m.url && `<meta property="og:url" content="${escapeXml(m.url)}">`,
    `<meta property="og:title" content="${escapeXml(m.title)}">`,
    `<meta property="og:description" content="${escapeXml(m.description)}">`,
    m.site && `<meta property="og:site_name" content="${escapeXml(m.site)}">`,
    m.imageUrl && `<meta property="og:image" content="${escapeXml(m.imageUrl)}">`,
    m.imageUrl && m.card === "summary_large_image" && `<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">`,
    "",
    `<meta name="twitter:card" content="${m.card}">`,
    m.twitter && `<meta name="twitter:site" content="${escapeXml(m.twitter)}">`,
    `<meta name="twitter:title" content="${escapeXml(m.title)}">`,
    `<meta name="twitter:description" content="${escapeXml(m.description)}">`,
    m.imageUrl && `<meta name="twitter:image" content="${escapeXml(m.imageUrl)}">`,
  ]
    .filter((x) => x !== false && x !== undefined)
    .join("\n")
    .replace(/\n{3,}/g, "\n\n");

  const Pic = ({ className }: { className: string }) =>
    img.url ? <img src={img.url} alt="" className={cn("object-cover", className)} /> : <div className={cn("flex items-center justify-center bg-gradient-to-br from-slate-300 to-slate-400 text-[12px] text-slate-600", className)}>og:image</div>;

  return (
    <StudioShell
      controls={
        <>
          <TextInput label="Title" value={m.title} onChange={(title) => set({ title })} hint={`${m.title.length} characters · ${titleW} px`} />
          <TextArea label="Description" value={m.description} onChange={(description) => set({ description })} rows={3} hint={`${m.description.length} characters`} />
          <TextInput label="Page URL" value={m.url} onChange={(url) => set({ url })} type="url" />
          <div className="grid grid-cols-2 gap-3">
            <TextInput label="Site name" value={m.site} onChange={(site) => set({ site })} />
            <TextInput label="X account" value={m.twitter} onChange={(twitter) => set({ twitter })} placeholder="@handle" />
          </div>
          <TextInput label="og:image URL" value={m.imageUrl} onChange={(imageUrl) => set({ imageUrl })} type="url" placeholder="https://…/share.png" />
          <ImagePick label="Image for the preview (from your device)" img={img} />
          <Segmented<Meta["card"]>
            label="X card"
            value={m.card}
            onChange={(card) => set({ card })}
            options={[
              { value: "summary_large_image", label: "Large image" },
              { value: "summary", label: "Small" },
            ]}
          />
          <details className="rounded-xl border border-line px-3 py-2">
            <summary className="cursor-pointer text-[13px] font-medium text-fg">Fill from a page's HTML</summary>
            <div className="mt-3 space-y-2">
              <TextArea label="Paste the <head> (View source)" value={head} onChange={setHead} rows={4} placeholder={"<title>…</title>\n<meta property=\"og:title\" …>"} />
              <button type="button" className="btn btn-secondary btn-sm" disabled={!head.trim()} onClick={() => set(Object.fromEntries(Object.entries(parseHead(head)).filter(([, v]) => v)) as Partial<Meta>)}>
                Read tags
              </button>
            </div>
          </details>
          {warnings.length > 0 && (
            <ul className="space-y-1 rounded-xl border border-amber-400/30 bg-amber-400/[0.07] px-3 py-2 text-[13px] text-fg">
              {warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          )}
        </>
      }
      exports={
        <Toggle label="Mobile" checked={mobile} onChange={setMobile} />
      }
      preview={
        <div className="space-y-6">
          <section>
            <p className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-fg-subtle">Google</p>
            <div className={cn("rounded-xl bg-white p-4 text-left", mobile ? "max-w-[400px]" : "max-w-[640px]")} style={{ fontFamily: "Arial, sans-serif" }}>
              <div className="flex items-center gap-3">
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#f1f3f4] text-[11px] font-bold text-[#5f6368]">{(m.site || host(m.url))[0]?.toUpperCase()}</div>
                <div className="min-w-0 leading-tight">
                  <p className="truncate text-[14px] text-[#202124]">{m.site || host(m.url)}</p>
                  <p className="truncate text-[12px] text-[#4d5156]">{crumbs(m.url)}</p>
                </div>
              </div>
              <p className={cn("mt-2 leading-snug text-[#1a0dab]", mobile ? "text-[18px]" : "text-[20px]")}>{t.text}</p>
              <p className="mt-1 text-[14px] leading-[1.58] text-[#4d5156]">{desc}</p>
            </div>
          </section>
          <section>
            <p className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-fg-subtle">X (Twitter)</p>
            {m.card === "summary_large_image" ? (
              <div className="max-w-[500px] overflow-hidden rounded-2xl border border-[#cfd9de] bg-white">
                <div className="relative">
                  <Pic className="aspect-[1.91/1] w-full" />
                  <span className="absolute bottom-2 left-2 rounded bg-black/70 px-1.5 py-0.5 text-[12px] text-white">{host(m.url)}</span>
                </div>
                <p className="px-3 py-2 text-[15px] text-[#0f1419]">{m.title}</p>
              </div>
            ) : (
              <div className="flex max-w-[500px] overflow-hidden rounded-2xl border border-[#cfd9de] bg-white">
                <Pic className="h-[120px] w-[120px] shrink-0" />
                <div className="min-w-0 px-3 py-2.5 text-[15px]">
                  <p className="text-[#536471]">{host(m.url)}</p>
                  <p className="line-clamp-1 text-[#0f1419]">{m.title}</p>
                  <p className="line-clamp-2 text-[#536471]">{m.description}</p>
                </div>
              </div>
            )}
          </section>
          <section className="grid gap-6 xl:grid-cols-2">
            <div>
              <p className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-fg-subtle">Facebook · LinkedIn</p>
              <div className="max-w-[500px] overflow-hidden border border-[#dadde1] bg-white">
                <Pic className="aspect-[1.91/1] w-full" />
                <div className="bg-[#f0f2f5] px-3 py-2.5" style={{ fontFamily: "Helvetica, Arial, sans-serif" }}>
                  <p className="text-[12px] uppercase text-[#606770]">{host(m.url)}</p>
                  <p className="line-clamp-2 text-[16px] font-semibold leading-tight text-[#1d2129]">{m.title}</p>
                  <p className="mt-0.5 line-clamp-1 text-[14px] text-[#606770]">{m.description}</p>
                </div>
              </div>
            </div>
            <div>
              <p className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-fg-subtle">WhatsApp</p>
              <div className="max-w-[360px] rounded-lg bg-[#d9fdd3] p-1.5">
                <div className="overflow-hidden rounded-md bg-[#f0f0f0]">
                  <Pic className="aspect-[1.91/1] w-full" />
                  <div className="px-2.5 py-2">
                    <p className="line-clamp-2 text-[14px] font-semibold text-[#111b21]">{m.title}</p>
                    <p className="line-clamp-2 text-[13px] text-[#667781]">{m.description}</p>
                    <p className="mt-0.5 text-[12px] text-[#667781]">{host(m.url)}</p>
                  </div>
                </div>
                <p className="px-1 pt-1 text-[13.5px] text-[#027eb5] underline">{m.url}</p>
              </div>
            </div>
          </section>
          <p className="text-[12.5px] text-fg-subtle">Close approximations of each app's layout. Apps cache previews: after changing tags, refresh them with Facebook's Sharing Debugger or LinkedIn's Post Inspector.</p>
        </div>
      }
      tabs={[{ label: "Meta tags", code: tags }]}
    />
  );
}

// ── Open Graph image ─────────────────────────────────────────────────────

type OgLayout = "gradient" | "dark" | "light" | "split";

interface Og {
  layout: OgLayout;
  title: string;
  subtitle: string;
  site: string;
  tag: string;
  c1: string;
  c2: string;
  size: number;
}

const OG_PRESETS: { label: string; value: Partial<Og> }[] = [
  { label: "Violet", value: { layout: "gradient", c1: "#6d28d9", c2: "#db2777" } },
  { label: "Ocean", value: { layout: "gradient", c1: "#0ea5e9", c2: "#1e3a8a" } },
  { label: "Saffron", value: { layout: "gradient", c1: "#f97316", c2: "#be123c" } },
  { label: "Night", value: { layout: "dark", c1: "#0b1020", c2: "#a78bfa" } },
  { label: "Paper", value: { layout: "light", c1: "#fafaf9", c2: "#16a34a" } },
  { label: "Split", value: { layout: "split", c1: "#111827", c2: "#facc15" } },
];

function ogSvg(o: Og, logo: string): string {
  const W = 1200;
  const H = 630;
  const pad = 80;
  const isLight = o.layout === "light";
  const textCol = isLight ? "#111827" : "#ffffff";
  const subCol = isLight ? "#4b5563" : "rgba(255,255,255,0.82)";
  const textW = o.layout === "split" ? 640 : W - pad * 2;
  const titleFont = `800 ${o.size}px ${SANS}`;
  const lines = wrap(o.title || "Your title", textW, titleFont, 4);
  const subSize = Math.round(o.size * 0.42);
  const subLines = o.subtitle ? wrap(o.subtitle, textW, `400 ${subSize}px ${SANS}`, 2) : [];
  const lh = o.size * 1.12;
  const block = lines.length * lh + (subLines.length ? 28 + subLines.length * subSize * 1.35 : 0);
  let y = (H - block) / 2 + o.size * 0.82 + (o.tag ? 24 : 0);
  const bg =
    o.layout === "gradient"
      ? `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${o.c1}"/><stop offset="1" stop-color="${o.c2}"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#g)"/><circle cx="1080" cy="80" r="220" fill="#fff" opacity="0.08"/><circle cx="1150" cy="560" r="140" fill="#fff" opacity="0.06"/>`
      : o.layout === "split"
        ? `<rect width="${W}" height="${H}" fill="${o.c1}"/><rect x="800" width="400" height="${H}" fill="${o.c2}"/>`
        : `<rect width="${W}" height="${H}" fill="${o.c1}"/><rect x="${pad}" y="${H - pad - 6}" width="120" height="6" rx="3" fill="${o.c2}"/>`;
  const parts: string[] = [bg];
  if (o.tag) parts.push(`<text x="${pad}" y="${y - o.size - 18}" font-family="${SANS}" font-size="24" font-weight="700" letter-spacing="2" fill="${o.layout === "gradient" ? "rgba(255,255,255,0.85)" : o.c2}">${escapeXml(o.tag.toUpperCase())}</text>`);
  for (const l of lines) {
    parts.push(`<text x="${pad}" y="${y}" font-family="${SANS}" font-size="${o.size}" font-weight="800" letter-spacing="-1" fill="${textCol}">${escapeXml(l)}</text>`);
    y += lh;
  }
  y += 28 - lh + subSize * 1.35;
  for (const l of subLines) {
    parts.push(`<text x="${pad}" y="${y}" font-family="${SANS}" font-size="${subSize}" fill="${subCol}">${escapeXml(l)}</text>`);
    y += subSize * 1.35;
  }
  const footY = H - pad + 10;
  if (logo) parts.push(`<image href="${logo}" x="${o.layout === "split" ? 900 : pad}" y="${o.layout === "split" ? 215 : footY - 44}" width="${o.layout === "split" ? 200 : 56}" height="${o.layout === "split" ? 200 : 56}" preserveAspectRatio="xMidYMid meet"/>`);
  if (o.site && o.layout !== "light") parts.push(`<text x="${logo && o.layout !== "split" ? pad + 72 : pad}" y="${footY}" font-family="${SANS}" font-size="28" font-weight="600" fill="${subCol}">${escapeXml(o.site)}</text>`);
  if (o.site && o.layout === "light") parts.push(`<text x="${W - pad}" y="${footY}" text-anchor="end" font-family="${SANS}" font-size="28" font-weight="600" fill="${subCol}">${escapeXml(o.site)}</text>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${parts.join("")}</svg>`;
}

function OgMaker() {
  const [o, setO] = useState<Og>({ layout: "gradient", title: "How to file GSTR-3B without a CA", subtitle: "A step-by-step guide for small businesses, with the deadlines for 2026.", site: "example.com", tag: "Guide", c1: "#6d28d9", c2: "#db2777", size: 72 });
  const set = (p: Partial<Og>) => setO((x) => ({ ...x, ...p }));
  const logo = useImageFile();
  const [logoData, setLogoData] = useState("");
  useEffect(() => {
    let live = true;
    toDataUrl(logo.url).then((d) => live && setLogoData(d));
    return () => {
      live = false;
    };
  }, [logo.url]);
  const svg = useMemo(() => ogSvg(o, logoData), [o, logoData]);
  return (
    <StudioShell
      controls={
        <>
          <PresetChips label="Style" items={OG_PRESETS} onPick={(v) => set(v)} />
          <TextArea label="Title" value={o.title} onChange={(title) => set({ title })} rows={2} />
          <TextArea label="Subtitle" value={o.subtitle} onChange={(subtitle) => set({ subtitle })} rows={2} />
          <div className="grid grid-cols-2 gap-3">
            <TextInput label="Label above" value={o.tag} onChange={(tag) => set({ tag })} placeholder="Guide, New, v2.0" />
            <TextInput label="Site or brand" value={o.site} onChange={(site) => set({ site })} />
          </div>
          <Select<OgLayout>
            label="Layout"
            value={o.layout}
            onChange={(layout) => set({ layout })}
            options={[
              { value: "gradient", label: "Gradient" },
              { value: "dark", label: "Dark with accent" },
              { value: "light", label: "Light with accent" },
              { value: "split", label: "Split with logo panel" },
            ]}
          />
          <div className="grid grid-cols-2 gap-3">
            <ColorField label={o.layout === "gradient" ? "Colour 1" : "Background"} value={o.c1} onChange={(c1) => set({ c1 })} />
            <ColorField label={o.layout === "gradient" ? "Colour 2" : "Accent"} value={o.c2} onChange={(c2) => set({ c2 })} />
          </div>
          <Slider label="Title size" value={o.size} min={44} max={110} onChange={(size) => set({ size })} format={(v) => `${v} px`} />
          <ImagePick label="Logo (optional)" img={logo} />
        </>
      }
      preview={<img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`} alt="Open Graph image preview" className="w-full rounded-lg ring-1 ring-line" width={1200} height={630} />}
      exports={
        <div className="flex gap-2">
          <DownloadButton data={() => svg} filename="og-image.svg" type="image/svg+xml" label="SVG" />
          <PngButton svg={svg} filename="og-image.png" scale={1} />
        </div>
      }
      tabs={[
        { label: "Meta tags", code: `<meta property="og:image" content="https://your-site.com/og-image.png">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n<meta property="og:image:alt" content="${escapeXml(o.title)}">\n<meta name="twitter:card" content="summary_large_image">\n<meta name="twitter:image" content="https://your-site.com/og-image.png">` },
        { label: "SVG", code: svg },
      ]}
    />
  );
}

function PngButton({ svg, filename, scale }: { svg: string; filename: string; scale: number }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const go = async () => {
    setBusy(true);
    setErr("");
    try {
      const png = await svgToPng(svg, scale);
      const url = URL.createObjectURL(new Blob([png as BlobPart], { type: "image/png" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <button type="button" className="btn btn-primary btn-sm" onClick={go} disabled={busy} title={err || undefined}>
      {busy ? "Making PNG…" : err ? "PNG failed, retry" : "PNG"}
    </button>
  );
}

// ── Code to image ────────────────────────────────────────────────────────

interface Shot {
  code: string;
  lang: Lang | "auto";
  theme: string;
  background: "gradient" | "solid" | "none";
  bg1: string;
  bg2: string;
  padding: number;
  fontSize: number;
  lineNumbers: boolean;
  window: boolean;
  title: string;
  scale: number;
}

const SHOT_SAMPLE = `// Split a GST amount into CGST and SGST
export function splitGst(amount: number, rate = 18) {
  const tax = Math.round(amount * rate) / 100;
  return {
    cgst: tax / 2,
    sgst: tax / 2,
    total: amount + tax, // ₹ incl. GST
  };
}`;

function shotSvg(s: Shot): string {
  const theme = CODE_THEMES.find((t) => t.id === s.theme) ?? CODE_THEMES[0];
  const lang: Lang = s.lang === "auto" ? guessLang(s.code) : s.lang;
  const lines = tokenize(s.code.replace(/\t/g, "  ").replace(/\s+$/, ""), lang);
  const fs = s.fontSize;
  const lh = Math.round(fs * 1.6);
  const charW = textWidth("M", `${fs}px ${MONO}`) || fs * 0.6;
  const longest = Math.max(20, ...lines.map((l) => l.reduce((n, t) => n + [...t.text].length, 0)));
  const gutter = s.lineNumbers ? Math.ceil(String(lines.length).length * charW + fs * 1.5) : 0;
  const innerPadX = Math.round(fs * 1.6);
  const bar = s.window ? Math.round(fs * 2.8) : Math.round(fs * 0.8);
  const cardW = Math.ceil(innerPadX * 2 + gutter + longest * charW);
  const cardH = Math.ceil(bar + lines.length * lh + fs * 1.4);
  const pad = s.background === "none" ? 0 : s.padding;
  const W = cardW + pad * 2;
  const H = cardH + pad * 2;
  const out: string[] = [];
  if (s.background === "gradient") out.push(`<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${s.bg1}"/><stop offset="1" stop-color="${s.bg2}"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#bg)"/>`);
  else if (s.background === "solid") out.push(`<rect width="${W}" height="${H}" fill="${s.bg1}"/>`);
  if (pad) out.push(`<rect x="${pad}" y="${pad + 12}" width="${cardW}" height="${cardH}" rx="14" fill="#000" opacity="0.25" filter="blur(12px)"/>`);
  out.push(`<rect x="${pad}" y="${pad}" width="${cardW}" height="${cardH}" rx="${pad ? 12 : 0}" fill="${theme.bg}"/>`);
  if (s.window) {
    ["#ff5f57", "#febc2e", "#28c840"].forEach((c, i) => out.push(`<circle cx="${pad + innerPadX + i * fs * 1.25}" cy="${pad + bar / 2}" r="${fs * 0.42}" fill="${c}"/>`));
    if (s.title) out.push(`<text x="${pad + cardW / 2}" y="${pad + bar / 2 + fs * 0.35}" text-anchor="middle" font-family="${SANS}" font-size="${fs * 0.9}" fill="${theme.dim}">${escapeXml(s.title)}</text>`);
  }
  lines.forEach((line, i) => {
    const y = pad + bar + (i + 1) * lh - (lh - fs) / 2 - fs * 0.15;
    if (s.lineNumbers) out.push(`<text x="${pad + innerPadX + gutter - fs}" y="${y}" text-anchor="end" font-family="${MONO}" font-size="${fs}" fill="${theme.dim}">${i + 1}</text>`);
    const spans = line.map((t) => `<tspan fill="${theme.colors[t.kind]}"${t.kind === "comment" ? ' font-style="italic"' : ""}>${escapeXml(t.text)}</tspan>`).join("");
    out.push(`<text x="${pad + innerPadX + gutter}" y="${y}" font-family="${MONO}" font-size="${fs}" xml:space="preserve" fill="${theme.fg}">${spans}</text>`);
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${out.join("")}</svg>`;
}

const BG_PRESETS: { label: string; value: Partial<Shot> }[] = [
  { label: "Candy", value: { background: "gradient", bg1: "#a855f7", bg2: "#ec4899" } },
  { label: "Sunset", value: { background: "gradient", bg1: "#f97316", bg2: "#e11d48" } },
  { label: "Sea", value: { background: "gradient", bg1: "#22d3ee", bg2: "#2563eb" } },
  { label: "Mint", value: { background: "gradient", bg1: "#34d399", bg2: "#0f766e" } },
  { label: "Slate", value: { background: "solid", bg1: "#e2e8f0" } },
];

function CodeToImage() {
  const [s, setS] = useState<Shot>({ code: SHOT_SAMPLE, lang: "auto", theme: "midnight", background: "gradient", bg1: "#a855f7", bg2: "#ec4899", padding: 56, fontSize: 16, lineNumbers: false, window: true, title: "gst.ts", scale: 2 });
  const set = (p: Partial<Shot>) => setS((x) => ({ ...x, ...p }));
  const svg = useMemo(() => shotSvg(s), [s]);
  const detected = s.lang === "auto" ? LANGS.find((l) => l.value === guessLang(s.code))?.label : null;
  return (
    <StudioShell
      controls={
        <>
          <TextArea label="Code" value={s.code} onChange={(code) => set({ code })} rows={10} hint={`${s.code.split("\n").length} lines`} />
          <div className="grid grid-cols-2 gap-3">
            <Select<Lang | "auto"> label="Language" hint={detected ? `Detected: ${detected}` : undefined} value={s.lang} onChange={(lang) => set({ lang })} options={[{ value: "auto", label: "Detect" }, ...LANGS]} />
            <Select<string> label="Theme" value={s.theme} onChange={(theme) => set({ theme })} options={CODE_THEMES.map((t) => ({ value: t.id, label: t.label }))} />
          </div>
          <PresetChips label="Background" items={BG_PRESETS} onPick={(v) => set(v)} />
          <Segmented<Shot["background"]>
            label="Backdrop"
            value={s.background}
            onChange={(background) => set({ background })}
            options={[
              { value: "gradient", label: "Gradient" },
              { value: "solid", label: "Solid" },
              { value: "none", label: "None" },
            ]}
          />
          {s.background !== "none" && (
            <div className="grid grid-cols-2 gap-3">
              <ColorField label={s.background === "gradient" ? "From" : "Colour"} value={s.bg1} onChange={(bg1) => set({ bg1 })} />
              {s.background === "gradient" && <ColorField label="To" value={s.bg2} onChange={(bg2) => set({ bg2 })} />}
            </div>
          )}
          <Slider label="Padding" value={s.padding} min={16} max={128} step={4} onChange={(padding) => set({ padding })} format={(v) => `${v} px`} />
          <Slider label="Font size" value={s.fontSize} min={11} max={28} onChange={(fontSize) => set({ fontSize })} format={(v) => `${v} px`} />
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            <Toggle label="Window" checked={s.window} onChange={(window) => set({ window })} />
            <Toggle label="Line numbers" checked={s.lineNumbers} onChange={(lineNumbers) => set({ lineNumbers })} />
          </div>
          {s.window && <TextInput label="File name" value={s.title} onChange={(title) => set({ title })} placeholder="index.ts" />}
          <Segmented<number>
            label="PNG resolution"
            value={s.scale}
            onChange={(scale) => set({ scale })}
            options={[
              { value: 1, label: "1×" },
              { value: 2, label: "2× (sharp)" },
              { value: 3, label: "3×" },
            ]}
          />
        </>
      }
      preview={
        <div className="overflow-auto rounded-lg bg-[repeating-conic-gradient(#8881_0_25%,transparent_0_50%)] bg-[length:16px_16px] p-2">
          <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`} alt="Code image preview" className="mx-auto max-w-full" />
        </div>
      }
      exports={
        <div className="flex gap-2">
          <DownloadButton data={() => svg} filename="code.svg" type="image/svg+xml" label="SVG" />
          <PngButton svg={svg} filename="code.png" scale={s.scale} />
        </div>
      }
      tabs={[{ label: "SVG", code: svg }]}
    />
  );
}

export default function SeoPreviewTools({ tool }: { tool: ToolDef }) {
  if (tool.slug === "meta-tag-previewer") return <MetaPreviewer />;
  if (tool.slug === "og-image-maker") return <OgMaker />;
  return <CodeToImage />;
}

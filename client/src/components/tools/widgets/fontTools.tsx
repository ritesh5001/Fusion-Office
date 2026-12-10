"use client";

/**
 * Font preview / inspector and font pairing. Font files are read in the
 * browser (lib/tools/engines/fontInfo.ts) and shown with the FontFace API:
 * nothing is uploaded, and the font is only installed in this tab.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { FileUp, Shuffle } from "lucide-react";
import { cn } from "@/lib/cn";
import type { ToolDef } from "@/lib/tools/registry";
import { AXIS_LABELS, FEATURE_NAMES, coverage, readFont, type FontInfo } from "@/lib/tools/engines/fontInfo";
import { Segmented, Select, Slider, TextInput } from "../controls";
import { CopyButton, KeyValues, Panel } from "../shells/parts";

const ACCEPT = ".ttf,.otf,.woff,.woff2,.ttc,font/ttf,font/otf,font/woff,font/woff2";
const MAX = 40 * 1024 * 1024;

interface Loaded {
  family: string;
  file: string;
  bytes: number;
  info: FontInfo;
}

let counter = 0;

/** Reads a font file and installs it in this page under a private family name. */
async function loadFont(f: File): Promise<Loaded> {
  if (f.size > MAX) throw new Error("That font is over 40 MB.");
  const buf = new Uint8Array(await f.arrayBuffer());
  const info = await readFont(buf).catch(() => ({ format: "Unknown", parsed: false, names: {}, axes: [], features: [], tables: [], codepoints: [], color: [] }) as FontInfo);
  const family = `fo-font-${++counter}`;
  const face = new FontFace(family, buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer);
  try {
    await face.load();
  } catch {
    throw new Error("Your browser couldn't open this font. It may be damaged, or a format it doesn't support.");
  }
  document.fonts.add(face);
  return { family, file: f.name, bytes: f.size, info };
}

function FontPicker({ onLoad, label = "Open font file" }: { onLoad: (l: Loaded) => void; label?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const open = async (f?: File) => {
    if (!f) return;
    setErr("");
    setBusy(true);
    try {
      onLoad(await loadFont(f));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        void open(e.dataTransfer.files[0]);
      }}
    >
      <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => ref.current?.click()}>
        <FileUp className="h-3.5 w-3.5" aria-hidden="true" /> {busy ? "Opening…" : label}
      </button>
      <input ref={ref} type="file" accept={ACCEPT} className="hidden" onChange={(e) => void open(e.target.files?.[0])} />
      {err && <p className="mt-2 text-[12.5px] text-red-300">{err}</p>}
    </div>
  );
}

const kb = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);
const WEIGHTS: Record<number, string> = { 100: "Thin", 200: "Extra light", 300: "Light", 400: "Regular", 500: "Medium", 600: "Semibold", 700: "Bold", 800: "Extra bold", 900: "Black" };

// ── Font preview / inspector ────────────────────────────────────────────────

function FontInspector() {
  const [font, setFont] = useState<Loaded | null>(null);
  const [text, setText] = useState("The quick brown fox jumps over the lazy dog");
  const [size, setSize] = useState(48);
  const [axes, setAxes] = useState<Record<string, number>>({});
  const [feats, setFeats] = useState<Record<string, boolean>>({});
  const [dark, setDark] = useState(false);
  useEffect(() => {
    setAxes(Object.fromEntries((font?.info.axes ?? []).map((a) => [a.tag, a.def])));
    setFeats({});
  }, [font]);
  const info = font?.info;
  const variation = Object.entries(axes).map(([t, v]) => `"${t}" ${v}`).join(", ");
  const featureCss = Object.entries(feats).filter(([, on]) => on).map(([t]) => `"${t}"`).join(", ");
  const style = font ? { fontFamily: `"${font.family}", system-ui`, fontVariationSettings: variation || undefined, fontFeatureSettings: featureCss || undefined } : undefined;
  const glyphs = useMemo(() => (info?.codepoints ?? []).filter((c) => c > 32 && !(c >= 0x7f && c < 0xa0) && !(c >= 0xd800 && c < 0xe000)).slice(0, 480), [info]);
  const name = info?.names.typoFamily || info?.names.family || font?.file.replace(/\.[^.]+$/, "") || "";
  const ext = font?.file.split(".").pop()?.toLowerCase() ?? "woff2";
  const fmt = { ttf: "truetype", otf: "opentype", woff: "woff", woff2: "woff2", ttc: "collection" }[ext] ?? ext;
  const faceCss = font
    ? `@font-face {\n  font-family: "${name}";\n  src: url("/fonts/${font.file}") format("${fmt}");\n  font-weight: ${info?.axes.find((a) => a.tag === "wght") ? `${info.axes.find((a) => a.tag === "wght")!.min} ${info.axes.find((a) => a.tag === "wght")!.max}` : info?.weight ?? 400};\n  font-style: ${info?.italic ? "italic" : "normal"};\n  font-display: swap;\n}`
    : "";

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
        <Panel title="Font" bodyClassName="space-y-5">
          <FontPicker onLoad={setFont} label={font ? "Open another font" : "Open font file"} />
          <p className="text-[12.5px] leading-relaxed text-fg-muted">TTF, OTF, WOFF and WOFF2. The font is read in your browser and used only on this page; it isn&apos;t uploaded or installed.</p>
          {font && (
            <>
              <TextInput label="Preview text" value={text} onChange={setText} />
              <Slider label="Size" value={size} onChange={setSize} min={8} max={160} format={(v) => `${v}px`} />
              <Segmented label="Background" value={dark ? "dark" : "light"} onChange={(v) => setDark(v === "dark")} options={[{ value: "light", label: "Light" }, { value: "dark", label: "Dark" }]} />
              {info?.axes.map((a) => (
                <Slider key={a.tag} label={`${AXIS_LABELS[a.tag] ?? a.name ?? a.tag} (${a.tag})`} value={axes[a.tag] ?? a.def} onChange={(v) => setAxes((x) => ({ ...x, [a.tag]: v }))} min={a.min} max={a.max} step={a.max - a.min > 20 ? 1 : 0.1} />
              ))}
              {info && info.features.filter((f) => FEATURE_NAMES[f] && !["kern", "liga", "mark", "mkmk", "ccmp", "locl", "calt"].includes(f)).length > 0 && (
                <fieldset>
                  <legend className="mb-2 text-[13px] font-medium text-fg">OpenType features</legend>
                  <div className="flex flex-wrap gap-1.5">
                    {info.features
                      .filter((f) => FEATURE_NAMES[f] && !["kern", "liga", "mark", "mkmk", "ccmp", "locl", "calt"].includes(f))
                      .map((f) => (
                        <button key={f} type="button" onClick={() => setFeats((x) => ({ ...x, [f]: !x[f] }))} className={cn("rounded-full px-2.5 py-1 text-[12px] ring-1 ring-inset", feats[f] ? "bg-brand-500/15 text-fg ring-brand-500" : "text-fg-muted ring-line-strong")} title={f}>
                          {FEATURE_NAMES[f]}
                        </button>
                      ))}
                  </div>
                </fieldset>
              )}
            </>
          )}
        </Panel>
        <Panel title={font ? name : "Preview"}>
          {font ? (
            <div className={cn("space-y-5 rounded-xl p-5 ring-1 ring-line", dark ? "bg-[#0b0b0f] text-white" : "bg-white text-[#111]")} style={style}>
              <p className="break-words leading-tight" style={{ fontSize: size }}>
                {text || "Aa"}
              </p>
              <div className="space-y-1.5 border-t border-black/10 pt-4">
                {[12, 16, 20, 28, 36].map((s) => (
                  <p key={s} className="truncate leading-snug" style={{ fontSize: s }}>
                    <span className="mr-3 inline-block w-8 font-sans text-[11px] opacity-50">{s}</span>
                    {text}
                  </p>
                ))}
              </div>
              <p className="border-t border-black/10 pt-4 text-[22px] leading-relaxed">
                ABCDEFGHIJKLMNOPQRSTUVWXYZ
                <br />
                abcdefghijklmnopqrstuvwxyz
                <br />
                0123456789 !?&amp;@#%(){}[]€₹$
              </p>
            </div>
          ) : (
            <p className="text-[14px] text-fg-muted">Open a font file to see it in use, with its glyphs, weights and the details inside the file.</p>
          )}
        </Panel>
      </div>
      {font && info && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="Font details">
            {info.parsed ? (
              <KeyValues
                rows={[
                  ["Family", name],
                  ["Style", info.names.typoSubfamily || info.names.subfamily || "Regular"],
                  ["Format", `${info.format} · ${kb(font.bytes)}`],
                  ["Version", info.names.version ?? "Not given"],
                  ["Glyphs", info.glyphs?.toLocaleString() ?? "Unknown"],
                  ["Characters mapped", info.codepoints.length.toLocaleString()],
                  ["Weight", info.weight ? `${info.weight} (${WEIGHTS[Math.round(info.weight / 100) * 100] ?? "custom"})` : "Unknown"],
                  ["Variable", info.axes.length ? info.axes.map((a) => `${a.tag} ${a.min}–${a.max}`).join(", ") : "No"],
                  ["Units per em", String(info.unitsPerEm ?? "Unknown")],
                  ["Colour glyphs", info.color.length ? info.color.join(", ") : "No"],
                  ["Designer", info.names.designer ?? info.names.manufacturer ?? "Not given"],
                  ["Embedding", info.embedding ?? "Not given"],
                ]}
              />
            ) : (
              <p className="text-[13.5px] leading-relaxed text-fg-muted">This is a {info.format} file. Its tables are compressed in a way this tool doesn&apos;t unpack, so only the preview is shown. Open the TTF, OTF or WOFF version to see the details.</p>
            )}
            {info.names.license && <p className="mt-4 line-clamp-4 text-[12.5px] leading-relaxed text-fg-muted">Licence: {info.names.license}</p>}
          </Panel>
          <div className="space-y-4">
            {info.codepoints.length > 0 && (
              <Panel title="Languages covered">
                <ul className="space-y-1.5">
                  {coverage(info.codepoints)
                    .filter((c) => c.have > 0)
                    .map((c) => (
                      <li key={c.label} className="flex items-center justify-between gap-3 text-[13px]">
                        <span className="text-fg">{c.label}</span>
                        <span className="tabular-nums text-fg-muted">{c.have === c.of || c.have > c.of * 0.9 ? "Full" : `${Math.round((c.have / c.of) * 100)}%`}</span>
                      </li>
                    ))}
                </ul>
              </Panel>
            )}
            <Panel title="@font-face" actions={<CopyButton text={faceCss} />}>
              <pre className="overflow-x-auto rounded-lg bg-sunken px-4 py-3 font-mono text-[12.5px] leading-relaxed text-fg">{faceCss}</pre>
            </Panel>
          </div>
        </div>
      )}
      {font && glyphs.length > 0 && (
        <Panel title={`Characters (${glyphs.length < info!.codepoints.length ? `first ${glyphs.length} of ${info!.codepoints.length.toLocaleString()}` : glyphs.length})`}>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(44px,1fr))] gap-1" style={style}>
            {glyphs.map((c) => (
              <span key={c} title={`U+${c.toString(16).toUpperCase().padStart(4, "0")}`} className="flex h-11 items-center justify-center rounded-md bg-white text-[22px] text-[#111] ring-1 ring-black/5">
                {String.fromCodePoint(c)}
              </span>
            ))}
          </div>
        </Panel>
      )}
    </div>
  );
}

// ── Font pairing ────────────────────────────────────────────────────────────

interface Stack {
  id: string;
  label: string;
  css: string;
  kind: "Serif" | "Sans serif" | "Monospace" | "Your fonts";
  /** Loaded with the site, so it always shows. */
  web?: boolean;
}

const STACKS: Stack[] = [
  { id: "inter", label: "Inter", css: "var(--font-inter), Inter, system-ui, sans-serif", kind: "Sans serif", web: true },
  { id: "jakarta", label: "Plus Jakarta Sans", css: "var(--font-display-face), 'Plus Jakarta Sans', system-ui, sans-serif", kind: "Sans serif", web: true },
  { id: "system", label: "System UI", css: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif", kind: "Sans serif", web: true },
  { id: "helvetica", label: "Helvetica / Arial", css: "'Helvetica Neue', Helvetica, Arial, sans-serif", kind: "Sans serif" },
  { id: "verdana", label: "Verdana", css: "Verdana, Geneva, sans-serif", kind: "Sans serif" },
  { id: "trebuchet", label: "Trebuchet MS", css: "'Trebuchet MS', sans-serif", kind: "Sans serif" },
  { id: "gill", label: "Gill Sans", css: "'Gill Sans', 'Gill Sans MT', Calibri, sans-serif", kind: "Sans serif" },
  { id: "futura", label: "Futura / Century Gothic", css: "Futura, 'Century Gothic', 'Avenir Next', sans-serif", kind: "Sans serif" },
  { id: "avenir", label: "Avenir", css: "Avenir, 'Avenir Next', Montserrat, sans-serif", kind: "Sans serif" },
  { id: "optima", label: "Optima / Candara", css: "Optima, Candara, 'Noto Sans', sans-serif", kind: "Sans serif" },
  { id: "georgia", label: "Georgia", css: "Georgia, 'Times New Roman', serif", kind: "Serif" },
  { id: "palatino", label: "Palatino / Book Antiqua", css: "'Palatino Linotype', Palatino, 'Book Antiqua', serif", kind: "Serif" },
  { id: "garamond", label: "Garamond", css: "Garamond, 'EB Garamond', Baskerville, serif", kind: "Serif" },
  { id: "baskerville", label: "Baskerville", css: "Baskerville, 'Baskerville Old Face', 'Libre Baskerville', serif", kind: "Serif" },
  { id: "charter", label: "Charter / Iowan", css: "Charter, 'Bitstream Charter', 'Iowan Old Style', 'Sitka Text', serif", kind: "Serif" },
  { id: "didot", label: "Didot / Bodoni", css: "Didot, 'Bodoni MT', 'Bodoni 72', serif", kind: "Serif" },
  { id: "rockwell", label: "Rockwell (slab)", css: "Rockwell, 'Rockwell Nova', 'Roboto Slab', 'Courier New', serif", kind: "Serif" },
  { id: "plex", label: "IBM Plex Mono", css: "var(--font-mono-face), 'IBM Plex Mono', ui-monospace, monospace", kind: "Monospace", web: true },
  { id: "mono", label: "System monospace", css: "ui-monospace, Menlo, Consolas, monospace", kind: "Monospace", web: true },
];

const PAIRS: { label: string; head: string; body: string }[] = [
  { label: "Editorial", head: "georgia", body: "inter" },
  { label: "Classic book", head: "baskerville", body: "palatino" },
  { label: "Modern startup", head: "jakarta", body: "inter" },
  { label: "Magazine", head: "didot", body: "helvetica" },
  { label: "Friendly", head: "futura", body: "georgia" },
  { label: "Technical", head: "plex", body: "inter" },
  { label: "Humanist", head: "optima", body: "charter" },
  { label: "Slab and sans", head: "rockwell", body: "verdana" },
];

/** Whether a stack's first font is installed: text measured in it differs from the fallback. */
function installed(css: string): boolean {
  if (typeof document === "undefined" || css.startsWith("var(") || css.startsWith("system-ui") || css.startsWith("ui-")) return true;
  const first = css.split(",")[0].trim();
  const c = document.createElement("canvas").getContext("2d");
  if (!c) return true;
  const probe = "mmmmmmmmmlli WW@#1";
  return ["monospace", "serif", "sans-serif"].some((base) => {
    c.font = `72px ${base}`;
    const a = c.measureText(probe).width;
    c.font = `72px ${first}, ${base}`;
    return c.measureText(probe).width !== a;
  });
}

function FontPairing() {
  const [own, setOwn] = useState<Stack[]>([]);
  const [head, setHead] = useState("georgia");
  const [body, setBody] = useState("inter");
  const [o, setO] = useState({ headWeight: 700, bodySize: 17, lineHeight: 1.6, layout: "article" as "article" | "landing" | "card", dark: false });
  const [avail, setAvail] = useState<Record<string, boolean>>({});
  useEffect(() => setAvail(Object.fromEntries(STACKS.map((s) => [s.id, installed(s.css)]))), []);
  const all = [...STACKS, ...own];
  const H = all.find((s) => s.id === head) ?? STACKS[0];
  const B = all.find((s) => s.id === body) ?? STACKS[0];
  const opts = all.map((s) => ({ value: s.id, label: `${s.label}${s.web || s.kind === "Your fonts" || avail[s.id] !== false ? "" : " (not on this device)"}`, group: s.kind }));
  const clean = (css: string) => css.replace(/var\(--font-inter\)/, "Inter").replace(/var\(--font-display-face\)/, "'Plus Jakarta Sans'").replace(/var\(--font-mono-face\)/, "'IBM Plex Mono'").replace(/'Inter', Inter/, "Inter");
  const famOf = (s: Stack) => (s.kind === "Your fonts" ? `"${s.label}", sans-serif` : clean(s.css));
  const css = `h1, h2, h3 {\n  font-family: ${famOf(H)};\n  font-weight: ${o.headWeight};\n  line-height: 1.15;\n}\n\nbody {\n  font-family: ${famOf(B)};\n  font-size: ${o.bodySize / 16}rem;\n  line-height: ${o.lineHeight};\n}`;
  const addOwn = (l: Loaded) => {
    const s: Stack = { id: l.family, label: l.info.names.typoFamily || l.info.names.family || l.file, css: `"${l.family}", system-ui`, kind: "Your fonts" };
    setOwn((x) => [...x, s]);
    return s.id;
  };
  const shuffle = () => {
    const serif = STACKS.filter((s) => s.kind === "Serif");
    const sans = STACKS.filter((s) => s.kind === "Sans serif");
    const flip = Math.random() < 0.5;
    const pick = (l: Stack[]) => l[Math.floor(Math.random() * l.length)].id;
    setHead(pick(flip ? serif : sans));
    setBody(pick(flip ? sans : serif));
  };
  const hStyle = { fontFamily: H.css, fontWeight: o.headWeight };
  const bStyle = { fontFamily: B.css, fontSize: o.bodySize, lineHeight: o.lineHeight };
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
        <Panel title="Fonts" bodyClassName="space-y-5">
          <div>
            <span className="mb-2 block text-[13px] font-medium text-fg">Pairs that work</span>
            <div className="flex flex-wrap gap-1.5">
              {PAIRS.map((p) => (
                <button key={p.label} type="button" onClick={() => (setHead(p.head), setBody(p.body))} className="rounded-full px-2.5 py-1 text-[12.5px] text-fg-muted ring-1 ring-inset ring-line-strong hover:text-fg">
                  {p.label}
                </button>
              ))}
              <button type="button" onClick={shuffle} className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12.5px] text-fg-muted ring-1 ring-inset ring-line-strong hover:text-fg">
                <Shuffle className="h-3 w-3" aria-hidden="true" /> Shuffle
              </button>
            </div>
          </div>
          <Select label="Headings" value={head} onChange={setHead} options={opts} />
          <Select label="Body text" value={body} onChange={setBody} options={opts} />
          <div className="flex flex-wrap gap-2">
            <FontPicker label="Use my heading font" onLoad={(l) => setHead(addOwn(l))} />
            <FontPicker label="Use my body font" onLoad={(l) => setBody(addOwn(l))} />
          </div>
          <Segmented label="Heading weight" value={o.headWeight} onChange={(headWeight) => setO((x) => ({ ...x, headWeight }))} options={[{ value: 400, label: "Regular" }, { value: 600, label: "Semibold" }, { value: 700, label: "Bold" }, { value: 800, label: "Heavy" }]} />
          <Slider label="Body size" value={o.bodySize} onChange={(bodySize) => setO((x) => ({ ...x, bodySize }))} min={13} max={22} format={(v) => `${v}px`} />
          <Slider label="Line height" value={o.lineHeight} onChange={(lineHeight) => setO((x) => ({ ...x, lineHeight }))} min={1.2} max={2} step={0.05} format={(v) => v.toFixed(2)} />
          <Segmented label="Layout" value={o.layout} onChange={(layout) => setO((x) => ({ ...x, layout }))} options={[{ value: "article", label: "Article" }, { value: "landing", label: "Landing page" }, { value: "card", label: "Cards" }]} />
          <Segmented label="Background" value={o.dark ? "dark" : "light"} onChange={(v) => setO((x) => ({ ...x, dark: v === "dark" }))} options={[{ value: "light", label: "Light" }, { value: "dark", label: "Dark" }]} />
          <p className="text-[12.5px] leading-relaxed text-fg-muted">Inter, Plus Jakarta Sans and IBM Plex Mono always show. The others are fonts that come with Windows and macOS; any your device lacks are marked, and the preview falls back like a visitor&apos;s browser would. Add your own files to try any font.</p>
        </Panel>
        <Panel title={`${H.label} + ${B.label}`}>
          <div className={cn("rounded-xl p-6 ring-1 ring-line sm:p-8", o.dark ? "bg-[#111216] text-[#ececec]" : "bg-[#fbfaf7] text-[#1c1c1c]")}>
            {o.layout === "article" && (
              <article className="mx-auto max-w-[62ch]">
                <p className="mb-2 text-[12px] uppercase tracking-[0.14em] opacity-60" style={{ fontFamily: B.css }}>
                  Field notes
                </p>
                <h1 className="text-[40px] leading-[1.1]" style={hStyle}>
                  The quiet art of choosing two typefaces
                </h1>
                <p className="mt-4" style={bStyle}>
                  Good pairings share a skeleton but differ in voice. A sturdy heading face sets the tone; the text face does the long work of being read without being noticed, paragraph after paragraph.
                </p>
                <h2 className="mt-6 text-[26px] leading-tight" style={hStyle}>
                  Contrast, not conflict
                </h2>
                <p className="mt-3" style={bStyle}>
                  Pair a serif with a sans, or two weights of one family. Avoid two faces that are almost alike: the difference reads as a mistake rather than a choice.
                </p>
              </article>
            )}
            {o.layout === "landing" && (
              <div className="py-6 text-center">
                <h1 className="mx-auto max-w-[18ch] text-[48px] leading-[1.05]" style={hStyle}>
                  Tools that respect your files
                </h1>
                <p className="mx-auto mt-4 max-w-[52ch] opacity-80" style={bStyle}>
                  Merge, convert and edit documents right in your browser. Nothing is uploaded, nothing to install, and no account needed.
                </p>
                <span className="mt-6 inline-block rounded-lg bg-[#7f5af0] px-5 py-2.5 text-[15px] font-semibold text-white" style={{ fontFamily: B.css }}>
                  Get started free
                </span>
              </div>
            )}
            {o.layout === "card" && (
              <div className="grid gap-4 sm:grid-cols-3">
                {["Plan", "Design", "Ship"].map((t, i) => (
                  <div key={t} className={cn("rounded-xl p-5 ring-1", o.dark ? "bg-white/5 ring-white/10" : "bg-white ring-black/5")}>
                    <h3 className="text-[22px] leading-tight" style={hStyle}>
                      {i + 1}. {t}
                    </h3>
                    <p className="mt-2 text-[15px]" style={{ ...bStyle, fontSize: Math.min(o.bodySize, 16) }}>
                      Short supporting copy shows how the body face holds up at small sizes and in narrow columns.
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Panel>
      </div>
      <Panel title="CSS" actions={<CopyButton text={css} />}>
        <pre className="overflow-x-auto rounded-lg bg-sunken px-4 py-3 font-mono text-[13px] leading-relaxed text-fg">{css}</pre>
      </Panel>
    </div>
  );
}

const TOOLS: Record<string, () => React.JSX.Element> = {
  "font-inspector": FontInspector,
  "font-pairing": FontPairing,
};

export default function FontTools({ tool }: { tool: ToolDef }) {
  const T = TOOLS[tool.slug];
  return T ? <T /> : null;
}

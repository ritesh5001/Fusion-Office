"use client";

/**
 * SVG viewer, inspector and optimizer. The SVG is only ever shown through an
 * <img> (scripts and outside loads don't run there); the inspector reads the
 * source as text (lib/tools/engines/svg.ts); the optimizer runs SVGO, loaded
 * on demand.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CircleAlert, CircleCheck, FileUp, Loader2, ShieldAlert } from "lucide-react";
import { cn } from "@/lib/cn";
import type { ToolDef } from "@/lib/tools/registry";
import { bytesLabel, inspectSvg, looksLikeSvg, type SvgReport } from "@/lib/tools/engines/svg";
import { Slider } from "../controls";
import { CopyButton, DownloadButton, KeyValues, Panel } from "../shells/parts";
import { Check } from "./kit";

const SAMPLE = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Generator: Adobe Illustrator 27.0.0, SVG Export Plug-In -->
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" version="1.1" id="Layer_1" x="0px" y="0px" width="240px" height="240px" viewBox="0 0 240 240" style="enable-background:new 0 0 240 240;" xml:space="preserve">
<metadata>
  <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description about="logo"/></rdf:RDF>
</metadata>
<g id="Background">
  <rect x="0.000000" y="0.000000" fill="#7F5AF0" width="240.000000" height="240.000000" rx="48.000000" ry="48.000000"/>
</g>
<g id="Mark">
  <g>
    <path fill="#FFFFFF" d="M 72.000000 168.000000 L 72.000000 72.000000 L 168.000000 72.000000 L 168.000000 100.000000 L 100.000000 100.000000 L 100.000000 112.000000 L 152.000000 112.000000 L 152.000000 140.000000 L 100.000000 140.000000 L 100.000000 168.000000 Z"/>
  </g>
</g>
<circle fill="#2CB67D" cx="170.000000" cy="160.000000" r="14.000000"/>
</svg>`;

const MAX = 15 * 1024 * 1024;

function useSvgUrl(src: string) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!src || !looksLikeSvg(src)) return setUrl(null);
    const u = URL.createObjectURL(new Blob([src], { type: "image/svg+xml" }));
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [src]);
  return url;
}

type Bg = "checker" | "white" | "black";
const BG: Record<Bg, React.CSSProperties> = {
  checker: { backgroundColor: "#fff", backgroundImage: "linear-gradient(45deg,#e5e7eb 25%,transparent 25%),linear-gradient(-45deg,#e5e7eb 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#e5e7eb 75%),linear-gradient(-45deg,transparent 75%,#e5e7eb 75%)", backgroundSize: "20px 20px", backgroundPosition: "0 0,0 10px,10px -10px,-10px 0" },
  white: { background: "#ffffff" },
  black: { background: "#0b0b0f" },
};

function Preview({ src, label, height = 360 }: { src: string; label: string; height?: number }) {
  const url = useSvgUrl(src);
  const [bg, setBg] = useState<Bg>("checker");
  const [zoom, setZoom] = useState<"fit" | "1" | "2">("fit");
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {(["checker", "white", "black"] as Bg[]).map((b) => (
          <button key={b} type="button" onClick={() => setBg(b)} className={cn("rounded-md px-2 py-1 text-[12px] ring-1 ring-inset", bg === b ? "bg-brand-500/15 text-fg ring-brand-500" : "text-fg-muted ring-line-strong")}>
            {b === "checker" ? "Transparent" : b === "white" ? "White" : "Black"}
          </button>
        ))}
        <span className="mx-1 h-4 w-px bg-line" />
        {(["fit", "1", "2"] as const).map((z) => (
          <button key={z} type="button" onClick={() => setZoom(z)} className={cn("rounded-md px-2 py-1 text-[12px] ring-1 ring-inset", zoom === z ? "bg-brand-500/15 text-fg ring-brand-500" : "text-fg-muted ring-line-strong")}>
            {z === "fit" ? "Fit" : `${z}×`}
          </button>
        ))}
      </div>
      <div className={cn("flex overflow-auto rounded-xl ring-1 ring-line", zoom === "fit" ? "items-center justify-center" : "")} style={{ ...BG[bg], height }}>
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt={label} className={zoom === "fit" ? "max-h-full max-w-full object-contain p-4" : "max-w-none p-4"} style={zoom === "fit" ? undefined : { zoom: Number(zoom) }} />
        ) : (
          <span className="m-auto text-[13px] text-fg-muted">No SVG to show</span>
        )}
      </div>
    </div>
  );
}

/** Open a file or paste markup; returns the SVG source and its file name. */
function Source({ src, setSrc, name, setName }: { src: string; setSrc: (s: string) => void; name: string; setName: (s: string) => void }) {
  const pick = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState("");
  const open = async (f: File | undefined) => {
    if (!f) return;
    setErr("");
    if (f.size > MAX) return setErr("That file is over 15 MB.");
    const text = await f.text();
    if (!looksLikeSvg(text)) return setErr("That file isn't an SVG.");
    setName(f.name.replace(/\.svgz?$/i, ""));
    setSrc(text);
  };
  return (
    <div
      className="space-y-3"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        void open(e.dataTransfer.files[0]);
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => pick.current?.click()}>
          <FileUp className="h-3.5 w-3.5" aria-hidden="true" /> Open SVG file
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => {
            setSrc(SAMPLE);
            setName("logo");
          }}
        >
          Try an example
        </button>
        {src && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSrc("")}>
            Clear
          </button>
        )}
        <input ref={pick} type="file" accept=".svg,image/svg+xml" className="hidden" onChange={(e) => void open(e.target.files?.[0])} />
      </div>
      <textarea
        value={src}
        onChange={(e) => setSrc(e.target.value)}
        rows={10}
        spellCheck={false}
        placeholder="…or paste SVG markup here, or drop a .svg file"
        aria-label="SVG markup"
        className="w-full rounded-lg bg-sunken px-3 py-2 font-mono text-[12.5px] leading-relaxed text-fg ring-1 ring-line-strong outline-none focus:ring-2 focus:ring-brand-500"
      />
      {name && src && <p className="text-[12px] text-fg-muted">{name}.svg</p>}
      {err && <p className="text-[12.5px] text-red-300">{err}</p>}
    </div>
  );
}

function Alerts({ r }: { r: SvgReport }) {
  if (!r.issues.length)
    return (
      <p className="flex items-start gap-2 rounded-lg border border-emerald-400/30 bg-emerald-400/[0.07] px-3 py-2.5 text-[13.5px] text-fg">
        <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" /> No scripts, event handlers, outside loads or entities found. Safe to use inline.
      </p>
    );
  return (
    <ul className="space-y-2">
      {r.issues.map((i) => (
        <li key={i.text} className={cn("flex items-start gap-2 rounded-lg border px-3 py-2.5 text-[13.5px] text-fg", i.level === "danger" ? "border-red-400/30 bg-red-400/[0.07]" : "border-amber-400/30 bg-amber-400/[0.07]")}>
          {i.level === "danger" ? <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-300" aria-hidden="true" /> : <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />}
          {i.text}
        </li>
      ))}
    </ul>
  );
}

const sizeRows = (r: SvgReport): [ReactNode, ReactNode][] => [
  ["File size", bytesLabel(r.bytes)],
  ["Width × height", r.width || r.height ? `${r.width ?? "auto"} × ${r.height ?? "auto"}` : "Not set (scales to its container)"],
  ["viewBox", r.viewBox ? r.viewBox.join(" ") : "None: it won't scale cleanly"],
  ["Aspect ratio", r.aspect ? `${r.aspect.toFixed(3)} : 1` : "Unknown"],
  ["Elements", String(r.totalElements)],
];

function useReport(src: string) {
  return useMemo(() => {
    if (!src.trim()) return { r: null, err: "" };
    try {
      return { r: inspectSvg(src), err: "" };
    } catch (e) {
      return { r: null, err: (e as Error).message };
    }
  }, [src]);
}

// ── Viewer ──────────────────────────────────────────────────────────────────

async function toPng(src: string, scale: number): Promise<Uint8Array> {
  const url = URL.createObjectURL(new Blob([src], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const w = Math.max(1, Math.round((img.naturalWidth || 300) * scale));
    const h = Math.max(1, Math.round((img.naturalHeight || 150) * scale));
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    c.getContext("2d")!.drawImage(img, 0, 0, w, h);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/png"));
    if (!blob) throw new Error("This SVG couldn't be drawn.");
    return new Uint8Array(await blob.arrayBuffer());
  } finally {
    URL.revokeObjectURL(url);
  }
}

function Viewer() {
  const [src, setSrc] = useState("");
  const [name, setName] = useState("image");
  const { r, err } = useReport(src);
  const [png, setPng] = useState<{ bytes: Uint8Array; scale: number } | null>(null);
  const [scale, setScale] = useState(2);
  useEffect(() => setPng(null), [src, scale]);
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
      <Panel title="SVG">
        <Source src={src} setSrc={setSrc} name={name} setName={setName} />
      </Panel>
      <div className="min-w-0 space-y-4">
        <Panel title="Preview">
          <Preview src={src} label={`${name} preview`} />
          {err && <p className="mt-2 text-[13px] text-red-300">{err}</p>}
        </Panel>
        {r && (
          <Panel
            title="About this SVG"
            actions={
              <div className="flex items-center gap-2">
                <select value={scale} onChange={(e) => setScale(Number(e.target.value))} aria-label="PNG scale" className="h-8 rounded-md bg-sunken px-2 text-[12.5px] text-fg ring-1 ring-line-strong">
                  {[1, 2, 3, 4].map((s) => (
                    <option key={s} value={s}>
                      PNG {s}×
                    </option>
                  ))}
                </select>
                {png ? (
                  <DownloadButton data={png.bytes} filename={`${name}@${png.scale}x.png`} type="image/png" label="Save PNG" />
                ) : (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => toPng(src, scale).then((bytes) => setPng({ bytes, scale }))}>
                    Make PNG
                  </button>
                )}
              </div>
            }
          >
            <KeyValues rows={[...sizeRows(r), ["Made with", r.editor.join(", ") || "Unknown"], ["Colours", r.colors.length ? r.colors.slice(0, 12).join(", ") : "None set (uses currentColor or black)"]]} />
            <div className="mt-4">
              <Alerts r={r} />
            </div>
          </Panel>
        )}
      </div>
    </div>
  );
}

// ── Inspector ───────────────────────────────────────────────────────────────

function Inspector() {
  const [src, setSrc] = useState("");
  const [name, setName] = useState("image");
  const { r, err } = useReport(src);
  const elements = r ? Object.entries(r.elements).sort((a, b) => b[1] - a[1]) : [];
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-4">
        <Panel title="SVG">
          <Source src={src} setSrc={setSrc} name={name} setName={setName} />
        </Panel>
        {r && (
          <Panel title="Preview">
            <Preview src={src} label={`${name} preview`} height={220} />
          </Panel>
        )}
      </div>
      <div className="min-w-0 space-y-4">
        {err && <Panel title="Report"><p className="text-[13.5px] text-red-300">{err}</p></Panel>}
        {!r && !err && (
          <Panel title="Report">
            <p className="text-[14px] text-fg-muted">Open or paste an SVG to see its size, structure and a safety report.</p>
          </Panel>
        )}
        {r && (
          <>
            <Panel title="Safety">
              <Alerts r={r} />
              {r.externalRefs.length > 0 && <KeyValues mono rows={r.externalRefs.slice(0, 10).map((u, i) => [`Outside load ${i + 1}`, u])} />}
            </Panel>
            <Panel title="Size and shape">
              <KeyValues rows={sizeRows(r)} />
            </Panel>
            <Panel title="Contents">
              <KeyValues
                rows={[
                  ["Made with", r.editor.join(", ") || "No editor traces found"],
                  ["Path data", `${r.pathData.toLocaleString()} characters`],
                  ["Text elements", r.texts ? `${r.texts}${r.fonts.length ? ` · fonts: ${r.fonts.join(", ")}` : ""}` : "None (text is outlined or absent)"],
                  ["Embedded images", r.embeddedImages.length ? r.embeddedImages.map((i) => `${i.kind} ${bytesLabel(i.bytes)}`).join(", ") : "None"],
                  ["Editor data and comments", r.removable ? `About ${bytesLabel(r.removable)} that an optimizer would remove` : "None"],
                ]}
              />
              {r.colors.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {r.colors.map((c) => (
                    <span key={c} className="inline-flex items-center gap-1.5 rounded-md bg-sunken px-2 py-1 font-mono text-[12px] text-fg ring-1 ring-line">
                      <span className="h-3 w-3 rounded-sm ring-1 ring-black/20" style={{ background: c }} />
                      {c}
                    </span>
                  ))}
                </div>
              )}
            </Panel>
            <Panel title={`Elements (${r.totalElements})`}>
              <div className="flex flex-wrap gap-1.5">
                {elements.map(([tag, count]) => (
                  <span key={tag} className="rounded-md bg-sunken px-2 py-1 font-mono text-[12px] text-fg ring-1 ring-line">
                    &lt;{tag}&gt; × {count}
                  </span>
                ))}
              </div>
            </Panel>
          </>
        )}
      </div>
    </div>
  );
}

// ── Optimizer ───────────────────────────────────────────────────────────────

interface OptOpts {
  precision: number;
  multipass: boolean;
  keepIds: boolean;
  responsive: boolean;
  pretty: boolean;
  stripUnsafe: boolean;
}

type SvgoModule = typeof import("svgo/browser");

function Optimizer() {
  const [src, setSrc] = useState("");
  const [name, setName] = useState("image");
  const [o, setO] = useState<OptOpts>({ precision: 2, multipass: true, keepIds: false, responsive: false, pretty: false, stripUnsafe: true });
  const set = (p: Partial<OptOpts>) => setO((x) => ({ ...x, ...p }));
  const svgo = useRef<SvgoModule | null>(null);
  const [state, setState] = useState<{ out: string; err: string; busy: boolean }>({ out: "", err: "", busy: false });

  useEffect(() => {
    if (!src.trim()) return setState({ out: "", err: "", busy: false });
    let live = true;
    setState((s) => ({ ...s, busy: true }));
    const t = setTimeout(async () => {
      try {
        svgo.current ??= await import("svgo/browser");
        const plugins: NonNullable<Parameters<SvgoModule["optimize"]>[1]>["plugins"] = [
          {
            name: "preset-default",
            params: { overrides: { ...(o.keepIds ? { cleanupIds: false as const } : {}), convertPathData: { floatPrecision: o.precision }, cleanupNumericValues: { floatPrecision: o.precision } } },
          },
        ];
        if (o.responsive) plugins.push("removeDimensions");
        if (o.stripUnsafe) plugins.push("removeScripts", "removeXlink");
        const r = svgo.current.optimize(src, { multipass: o.multipass, plugins, js2svg: o.pretty ? { pretty: true, indent: 2 } : undefined });
        if (live) setState({ out: r.data, err: "", busy: false });
      } catch (e) {
        if (live) setState({ out: "", err: `This SVG couldn't be optimized: ${(e as Error).message.split("\n")[0]}`, busy: false });
      }
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [src, o]);

  const before = new TextEncoder().encode(src).length;
  const after = new TextEncoder().encode(state.out).length;
  const saved = before && after ? Math.round((1 - after / before) * 100) : 0;
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
          <Panel title="SVG">
            <Source src={src} setSrc={setSrc} name={name} setName={setName} />
          </Panel>
          <Panel title="Settings" bodyClassName="space-y-4">
            <Slider label="Number precision" value={o.precision} onChange={(precision) => set({ precision })} min={0} max={5} format={(v) => `${v} decimal${v === 1 ? "" : "s"}`} />
            <Check label="Several passes (smaller, slower)" checked={o.multipass} onChange={(multipass) => set({ multipass })} />
            <Check label="Keep IDs (for CSS or JavaScript that targets them)" checked={o.keepIds} onChange={(keepIds) => set({ keepIds })} />
            <Check label="Remove width and height (scale with CSS)" checked={o.responsive} onChange={(responsive) => set({ responsive })} />
            <Check label="Remove scripts and event handlers" checked={o.stripUnsafe} onChange={(stripUnsafe) => set({ stripUnsafe })} />
            <Check label="Readable output (indented)" checked={o.pretty} onChange={(pretty) => set({ pretty })} />
            <p className="text-[12.5px] leading-relaxed text-fg-muted">The viewBox is always kept, so the SVG still scales. Lower precision shrinks paths most; check the preview for wobbly curves below 1 decimal.</p>
          </Panel>
        </div>
        <div className="min-w-0 space-y-4">
          <Panel
            title="Result"
            actions={
              state.out ? (
                <div className="flex items-center gap-2">
                  <CopyButton text={state.out} />
                  <DownloadButton data={state.out} filename={`${name}.min.svg`} type="image/svg+xml" label="Download" />
                </div>
              ) : undefined
            }
          >
            {state.busy && !state.out && (
              <p className="flex items-center gap-2 text-[13.5px] text-fg-muted">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Loading the optimizer…
              </p>
            )}
            {state.err && <p className="text-[13.5px] text-red-300">{state.err}</p>}
            {!src && <p className="text-[14px] text-fg-muted">Open or paste an SVG.</p>}
            {state.out && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                  <span className="text-[32px] font-semibold tabular-nums leading-none text-fg">{saved > 0 ? `${saved}% smaller` : "No smaller"}</span>
                  <span className="text-[13.5px] text-fg-muted">
                    {bytesLabel(before)} → {bytesLabel(after)}
                  </span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <span className="mb-1 block text-[12px] text-fg-muted">Before</span>
                    <Preview src={src} label="Before" height={200} />
                  </div>
                  <div>
                    <span className="mb-1 block text-[12px] text-fg-muted">After</span>
                    <Preview src={state.out} label="After" height={200} />
                  </div>
                </div>
              </div>
            )}
          </Panel>
        </div>
      </div>
      {state.out && (
        <Panel title="Optimized markup">
          <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-sunken px-4 py-3 font-mono text-[12.5px] leading-relaxed text-fg">{state.out}</pre>
        </Panel>
      )}
    </div>
  );
}

const TOOLS: Record<string, () => React.JSX.Element> = {
  "svg-tools": Viewer,
  "svg-inspector": Inspector,
  "svg-optimizer": Optimizer,
};

export default function SvgTools({ tool }: { tool: ToolDef }) {
  const T = TOOLS[tool.slug];
  return T ? <T /> : null;
}

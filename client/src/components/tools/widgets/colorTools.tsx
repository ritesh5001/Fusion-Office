"use client";

/**
 * Colour tools (lib/tools/engines/color.ts): picker and converter, WCAG
 * contrast checker, contrast matrix, Tailwind 50–950 scales and harmony
 * palettes. Everything is worked out in the browser as you type.
 */
import { useMemo, useState, type ReactNode } from "react";
import { ArrowUpDown, Check, Shuffle, Wand2, X } from "lucide-react";
import { cn } from "@/lib/cn";
import type { ToolDef } from "@/lib/tools/registry";
import { HARMONIES, contrastRatio, fixContrast, formats, harmony, mixSteps, parseColor, parseColorList, readableOn, scaleCode, shadeScale, toHex, wcag, grade, type Harmony, type Rgba } from "@/lib/tools/engines/color";
import { Segmented, Select, TextArea, TextInput } from "../controls";
import { CopyButton, DownloadButton, Panel } from "../shells/parts";

const BLACK: Rgba = { r: 0, g: 0, b: 0, a: 1 };
const WHITE: Rgba = { r: 255, g: 255, b: 255, a: 1 };

/** A colour box you can type any notation into, with the native picker beside it. */
function ColorInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const parsed = parseColor(value);
  return (
    <div className="space-y-1.5">
      <span className="block text-[13px] font-medium text-fg">{label}</span>
      <div className="flex items-center gap-2">
        <input type="color" value={parsed ? toHex({ ...parsed, a: 1 }) : "#000000"} onChange={(e) => onChange(e.target.value)} aria-label={`${label} picker`} className="h-10 w-12 shrink-0 cursor-pointer rounded-lg border border-line-strong bg-transparent p-0.5" />
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          spellCheck={false}
          aria-label={label}
          aria-invalid={!parsed}
          placeholder="#7f5af0, rgb(…), hsl(…), oklch(…)"
          className={cn("h-10 min-w-0 flex-1 rounded-lg bg-sunken px-3 font-mono text-[13.5px] text-fg outline-none ring-1 focus:ring-2 focus:ring-brand-500", parsed ? "ring-line-strong" : "ring-red-400/70")}
        />
      </div>
      {!parsed && <p className="text-[12px] text-red-300">Not a colour this tool can read.</p>}
    </div>
  );
}

function Swatch({ hex, label, sub, big, onPick }: { hex: string; label?: ReactNode; sub?: ReactNode; big?: boolean; onPick?: () => void }) {
  const c = parseColor(hex) ?? BLACK;
  return (
    <button
      type="button"
      onClick={onPick ?? (() => navigator.clipboard?.writeText(hex))}
      title={onPick ? "Use this colour" : `Copy ${hex}`}
      className={cn("group flex min-w-0 flex-col justify-end rounded-lg p-2 text-left ring-1 ring-inset ring-black/10 transition-transform hover:-translate-y-0.5", big ? "h-28" : "h-20")}
      style={{ background: hex, color: readableOn(c) }}
    >
      {label && <span className="truncate text-[12px] font-semibold">{label}</span>}
      <span className="truncate font-mono text-[11.5px] opacity-90">{sub ?? hex}</span>
    </button>
  );
}

const Badge = ({ ok, children }: { ok: boolean; children: ReactNode }) => (
  <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12.5px] font-medium ring-1 ring-inset", ok ? "bg-emerald-400/10 text-emerald-300 ring-emerald-400/30" : "bg-red-400/10 text-red-300 ring-red-400/30")}>
    {ok ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <X className="h-3.5 w-3.5" aria-hidden="true" />}
    {children}
  </span>
);

const ratioText = (r: number) => `${r.toFixed(2)}:1`;

// ── Picker and converter ────────────────────────────────────────────────────

function ColorPicker() {
  const [value, setValue] = useState("#7f5af0");
  const c = parseColor(value);
  const f = c ? formats(c) : null;
  const rows: [string, string][] = f ? [["HEX", f.hex], ["RGB", f.rgb], ["HSL", f.hsl], ["HSV / HSB", f.hsv], ["HWB", f.hwb], ["OKLCH", f.oklch], ...(f.name ? ([["CSS name", f.name]] as [string, string][]) : [])] : [];
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <Panel title="Colour" bodyClassName="space-y-5">
        <ColorInput label="Pick or type a colour" value={value} onChange={setValue} />
        <p className="text-[12.5px] leading-relaxed text-fg-muted">Paste any CSS colour: HEX, rgb(), hsl(), hsv(), hwb(), oklch() or a name like “tomato”.</p>
        {c && (
          <div>
            <span className="mb-2 block text-[13px] font-medium text-fg">Tints and shades</span>
            <div className="grid grid-cols-5 gap-1.5">
              {[...mixSteps(c, "white", 4).reverse(), toHex({ ...c, a: 1 }), ...mixSteps(c, "black", 4)].slice(0, 10).map((h) => (
                <button key={h} type="button" onClick={() => setValue(h)} title={h} className="h-9 rounded-md ring-1 ring-inset ring-black/10" style={{ background: h }} aria-label={`Use ${h}`} />
              ))}
            </div>
          </div>
        )}
      </Panel>
      <div className="min-w-0 space-y-4">
        <Panel title="Preview">
          <div className="flex h-40 items-end rounded-xl p-4 ring-1 ring-line" style={{ background: c ? f!.rgb : "transparent" }}>
            {c && (
              <span className="text-[15px] font-semibold" style={{ color: readableOn(c) }}>
                Text on this colour: {readableOn(c) === "#000000" ? "black" : "white"} reads best ({ratioText(contrastRatio(parseColor(readableOn(c))!, c))})
              </span>
            )}
          </div>
        </Panel>
        <Panel title="Every format">
          <ul className="divide-y divide-line">
            {rows.map(([k, v]) => (
              <li key={k} className="flex items-center gap-3 py-2">
                <span className="w-24 shrink-0 text-[12.5px] text-fg-muted">{k}</span>
                <code className="min-w-0 flex-1 truncate font-mono text-[13.5px] text-fg">{v}</code>
                <CopyButton text={v} />
              </li>
            ))}
          </ul>
          {c && (
            <div className="mt-4 flex flex-wrap gap-2 text-[12.5px] text-fg-muted">
              <span>On white: {ratioText(contrastRatio(c, WHITE))}</span>
              <span aria-hidden="true">·</span>
              <span>On black: {ratioText(contrastRatio(c, BLACK))}</span>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}

// ── Contrast checker ────────────────────────────────────────────────────────

function ContrastChecker() {
  const [fg, setFg] = useState("#6b7280");
  const [bg, setBg] = useState("#ffffff");
  const F = parseColor(fg);
  const B = parseColor(bg);
  const w = F && B ? wcag(F, B) : null;
  const fixes = F && B ? ([["AA", 4.5], ["AAA", 7]] as const).map(([label, t]) => ({ label, t, c: fixContrast(F, B, t) })) : [];
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <Panel title="Colours" bodyClassName="space-y-5">
        <ColorInput label="Text colour" value={fg} onChange={setFg} />
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => {
            setFg(bg);
            setBg(fg);
          }}
        >
          <ArrowUpDown className="h-3.5 w-3.5" aria-hidden="true" /> Swap
        </button>
        <ColorInput label="Background" value={bg} onChange={setBg} />
        {fixes.some((x) => x.c && w && w.ratio < x.t) && (
          <div className="space-y-2">
            <span className="block text-[13px] font-medium text-fg">Closest text colour that passes</span>
            {fixes.map((x) =>
              x.c && w && w.ratio < x.t ? (
                <button key={x.label} type="button" onClick={() => setFg(toHex(x.c!))} className="flex w-full items-center gap-3 rounded-lg bg-sunken px-3 py-2 text-left ring-1 ring-line-strong hover:ring-brand-500">
                  <span className="h-6 w-6 shrink-0 rounded ring-1 ring-black/10" style={{ background: toHex(x.c) }} />
                  <span className="font-mono text-[13px] text-fg">{toHex(x.c)}</span>
                  <span className="ml-auto text-[12.5px] text-fg-muted">
                    {x.label} · {ratioText(contrastRatio(x.c, B!))}
                  </span>
                  <Wand2 className="h-3.5 w-3.5 text-fg-muted" aria-hidden="true" />
                </button>
              ) : null,
            )}
          </div>
        )}
      </Panel>
      <div className="min-w-0 space-y-4">
        <Panel title="Result">
          {w ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-baseline gap-3">
                <span className="text-[44px] font-semibold tabular-nums leading-none text-fg">{ratioText(w.ratio)}</span>
                <span className="text-[14px] text-fg-muted">{w.ratio >= 7 ? "Excellent" : w.ratio >= 4.5 ? "Good" : w.ratio >= 3 ? "Large text only" : "Too low"}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge ok={w.aaNormal}>AA normal text</Badge>
                <Badge ok={w.aaLarge}>AA large text</Badge>
                <Badge ok={w.aaaNormal}>AAA normal text</Badge>
                <Badge ok={w.aaaLarge}>AAA large text</Badge>
                <Badge ok={w.ui}>UI and icons</Badge>
              </div>
            </div>
          ) : (
            <p className="text-[14px] text-fg-muted">Enter two colours.</p>
          )}
        </Panel>
        {F && B && (
          <Panel title="Preview">
            <div className="space-y-3 rounded-xl p-5 ring-1 ring-line" style={{ background: toHex(B), color: formats(F).rgb }}>
              <p className="text-[28px] font-bold leading-tight">Large heading, 24 px bold</p>
              <p className="text-[16px] leading-relaxed">Body text at 16 px. The quick brown fox jumps over the lazy dog, and the contrast decides whether everyone can read it.</p>
              <p className="text-[13px]">Small print at 13 px is the hardest to read.</p>
              <div className="flex items-center gap-3 pt-1">
                <span className="rounded-md border-2 px-3 py-1.5 text-[14px] font-medium" style={{ borderColor: formats(F).rgb }}>
                  Button outline
                </span>
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M8 12l3 3 5-6" />
                </svg>
              </div>
            </div>
            <p className="mt-3 text-[12.5px] leading-relaxed text-fg-muted">Large text means at least 24 px, or 18.66 px bold (WCAG 2.2). See-through text colours are blended onto the background first.</p>
          </Panel>
        )}
      </div>
    </div>
  );
}

// ── Contrast matrix ─────────────────────────────────────────────────────────

const SAMPLE_PALETTE = "#0f172a\n#334155\n#64748b\n#e2e8f0\n#ffffff\n#7f5af0\n#2cb67d\n#f59e0b";

function ContrastMatrix() {
  const [text, setText] = useState(SAMPLE_PALETTE);
  const [min, setMin] = useState<"all" | "3" | "4.5" | "7">("all");
  const list = useMemo(() => parseColorList(text).slice(0, 16), [text]);
  const need = min === "all" ? 0 : Number(min);
  const csv = useMemo(() => {
    const head = ["text \\ background", ...list.map((b) => toHex(b.color))].join(",");
    return [head, ...list.map((f) => [toHex(f.color), ...list.map((b) => contrastRatio(f.color, b.color).toFixed(2))].join(","))].join("\n");
  }, [list]);
  const passing = list.flatMap((f) => list.filter((b) => b !== f && wcag(f.color, b.color).aaNormal).map((b) => [f, b])).length;
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
        <Panel title="Palette" bodyClassName="space-y-4">
          <TextArea label="Colours, one per line (up to 16)" value={text} onChange={setText} rows={9} placeholder={"#111111\n#ffffff\nrebeccapurple"} />
          <Segmented
            label="Show"
            value={min}
            onChange={setMin}
            options={[
              { value: "all", label: "All pairs" },
              { value: "3", label: "3:1+ (large, UI)" },
              { value: "4.5", label: "4.5:1+ (AA)" },
              { value: "7", label: "7:1+ (AAA)" },
            ]}
          />
        </Panel>
        <Panel title="Summary">
          <p className="text-[14px] leading-relaxed text-fg">
            {list.length} colours make {list.length * (list.length - 1)} text-on-background pairs; <strong>{passing}</strong> pass AA for normal text.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <DownloadButton data={csv} filename="contrast-matrix.csv" type="text/csv" label="Download CSV" />
          </div>
        </Panel>
      </div>
      <Panel title="Matrix: rows are text, columns are backgrounds">
        <div className="overflow-x-auto">
          <table className="border-separate border-spacing-1 text-[12px]">
            <thead>
              <tr>
                <th />
                {list.map((b) => (
                  <th key={b.input} className="min-w-[78px] px-1 pb-1 text-left font-mono font-normal text-fg-muted">
                    <span className="mb-1 block h-4 rounded ring-1 ring-inset ring-black/10" style={{ background: toHex(b.color) }} />
                    {toHex(b.color)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.map((f) => (
                <tr key={f.input}>
                  <th className="whitespace-nowrap pr-2 text-left font-mono font-normal text-fg-muted">
                    <span className="mr-1.5 inline-block h-3 w-3 rounded-sm align-middle ring-1 ring-inset ring-black/10" style={{ background: toHex(f.color) }} />
                    {toHex(f.color)}
                  </th>
                  {list.map((b) => {
                    const r = contrastRatio(f.color, b.color);
                    const same = f === b;
                    const hide = same || r < need;
                    return (
                      <td key={b.input} className="h-14 rounded-md text-center align-middle" style={{ background: hide ? "transparent" : toHex(b.color), color: toHex(f.color) }} title={`${toHex(f.color)} on ${toHex(b.color)}: ${ratioText(r)}`}>
                        {!hide && (
                          <>
                            <span className="block text-[13px] font-semibold">Aa</span>
                            <span className="block tabular-nums">{r.toFixed(1)}</span>
                            <span className="block text-[10.5px] opacity-90">{grade(r)}</span>
                          </>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

// ── Tailwind scales ─────────────────────────────────────────────────────────

function TailwindShades() {
  const [value, setValue] = useState("#7f5af0");
  const [name, setName] = useState("brand");
  const [kind, setKind] = useState<"theme" | "oklch" | "vars" | "v3">("theme");
  const c = parseColor(value);
  const shades = c ? shadeScale(c) : [];
  const code = c ? scaleCode(name, shades, kind) : "";
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
        <Panel title="Colour" bodyClassName="space-y-5">
          <ColorInput label="Base colour" value={value} onChange={setValue} />
          <TextInput label="Colour name" value={name} onChange={setName} placeholder="brand" />
          <Select
            label="Code"
            value={kind}
            onChange={setKind}
            options={[
              { value: "theme", label: "Tailwind v4 @theme (HEX)" },
              { value: "oklch", label: "Tailwind v4 @theme (OKLCH)" },
              { value: "vars", label: "CSS custom properties" },
              { value: "v3", label: "Tailwind v3 config" },
            ]}
          />
          <p className="text-[12.5px] leading-relaxed text-fg-muted">Your colour lands, unchanged, on the step closest to its lightness. The other steps keep its hue in OKLCH, so the ramp doesn&apos;t drift toward grey or purple the way mixing with white and black does.</p>
        </Panel>
        <Panel title="Scale">
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4 md:grid-cols-6">
            {shades.map((s) => (
              <Swatch key={s.step} hex={s.hex} label={`${s.step}${s.base ? " ★" : ""}`} />
            ))}
          </div>
          <p className="mt-3 text-[12.5px] text-fg-muted">★ is your colour. Click a swatch to copy it.</p>
        </Panel>
      </div>
      <Panel title="Code" actions={<CopyButton text={code} />}>
        <pre className="overflow-x-auto rounded-lg bg-sunken px-4 py-3 font-mono text-[13px] leading-relaxed text-fg">{code}</pre>
      </Panel>
    </div>
  );
}

// ── Palette generator ───────────────────────────────────────────────────────

const randomHex = () => toHex({ r: Math.floor(Math.random() * 256), g: Math.floor(Math.random() * 256), b: Math.floor(Math.random() * 256), a: 1 });

function PaletteGenerator() {
  const [value, setValue] = useState("#2cb67d");
  const [kind, setKind] = useState<Harmony>("analogous");
  const [out, setOut] = useState<"css" | "scss" | "json" | "tailwind">("css");
  const c = parseColor(value);
  const colors = c ? harmony(c, kind) : [];
  const tints = c ? mixSteps(c, "white", 5) : [];
  const shades = c ? mixSteps(c, "black", 5) : [];
  const named = colors.map((h, i) => [`color-${i + 1}`, h] as const);
  const code =
    out === "css"
      ? `:root {\n${named.map(([k, h]) => `  --${k}: ${h};`).join("\n")}\n}`
      : out === "scss"
        ? named.map(([k, h]) => `$${k}: ${h};`).join("\n")
        : out === "json"
          ? JSON.stringify(Object.fromEntries(named), null, 2)
          : `@theme {\n${named.map(([k, h]) => `  --${k.replace("color-", "color-palette-")}: ${h};`).join("\n")}\n}`;
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
        <Panel title="Base" bodyClassName="space-y-5">
          <ColorInput label="Base colour" value={value} onChange={setValue} />
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setValue(randomHex())}>
            <Shuffle className="h-3.5 w-3.5" aria-hidden="true" /> Random base
          </button>
          <Select label="Harmony" value={kind} onChange={setKind} options={Object.entries(HARMONIES).map(([v, h]) => ({ value: v as Harmony, label: h.label }))} />
          <p className="text-[12.5px] leading-relaxed text-fg-muted">Harmonies are worked out on the HSL colour wheel, the way design apps do. Click any swatch to copy it, or a tint to make it the base.</p>
        </Panel>
        <Panel title={HARMONIES[kind].label}>
          <div className={cn("grid gap-2", colors.length > 3 ? "grid-cols-2 sm:grid-cols-5" : "grid-cols-2 sm:grid-cols-3")}>
            {colors.map((h, i) => (
              <Swatch key={`${h}-${i}`} hex={h} big label={i === (kind === "analogous" ? 1 : kind === "monochrome" ? 2 : 0) ? "Base" : undefined} />
            ))}
          </div>
          <span className="mb-2 mt-5 block text-[13px] font-medium text-fg">Tints and shades of the base</span>
          <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
            {[...tints.reverse(), ...shades].map((h) => (
              <Swatch key={h} hex={h} sub={h} onPick={() => setValue(h)} />
            ))}
          </div>
        </Panel>
      </div>
      <Panel
        title="Code"
        actions={
          <div className="flex items-center gap-2">
            <select value={out} onChange={(e) => setOut(e.target.value as typeof out)} aria-label="Code format" className="h-8 rounded-md bg-sunken px-2 text-[12.5px] text-fg ring-1 ring-line-strong">
              <option value="css">CSS variables</option>
              <option value="scss">SCSS</option>
              <option value="json">JSON</option>
              <option value="tailwind">Tailwind v4</option>
            </select>
            <CopyButton text={code} />
          </div>
        }
      >
        <pre className="overflow-x-auto rounded-lg bg-sunken px-4 py-3 font-mono text-[13px] leading-relaxed text-fg">{code}</pre>
      </Panel>
    </div>
  );
}

const TOOLS: Record<string, () => React.JSX.Element> = {
  "color-tools": ColorPicker,
  "contrast-checker": ContrastChecker,
  "wcag-contrast-matrix": ContrastMatrix,
  "tailwind-color-shades": TailwindShades,
  "palette-generator": PaletteGenerator,
};

export default function ColorTools({ tool }: { tool: ToolDef }) {
  const T = TOOLS[tool.slug];
  return T ? <T /> : null;
}

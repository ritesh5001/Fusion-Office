"use client";

/** 1D barcodes (lib/tools/engines/barcode.ts): Code 128, EAN-13, EAN-8, UPC-A and Code 39, as SVG and PNG. */
import { Download } from "lucide-react";
import { encode, renderSvg, type Symbology } from "@/lib/tools/engines/barcode";
import { downloadFile } from "@/lib/tools/files";
import type { ToolDef } from "@/lib/tools/registry";
import { ColorField, Segmented, Select, Slider, Toggle } from "../controls";
import { CalcShell } from "../shells/CalcShell";
import { useHashState } from "../shells/hashState";
import { CopyButton, DownloadButton, KeyValues } from "../shells/parts";
import { TextBox } from "./calcKit";

const SYMS: { value: Symbology; label: string; hint: string; sample: string }[] = [
  { value: "code128", label: "Code 128", hint: "Any text: SKUs, shipping, inventory", sample: "FO-2026-00042" },
  { value: "ean13", label: "EAN-13", hint: "Retail products (12 or 13 digits)", sample: "890123456789" },
  { value: "ean8", label: "EAN-8", hint: "Small packs (7 or 8 digits)", sample: "9638507" },
  { value: "upca", label: "UPC-A", hint: "US and Canada retail (11 or 12 digits)", sample: "03600029145" },
  { value: "code39", label: "Code 39", hint: "A–Z, 0–9 and - . $ / + % space", sample: "ASSET-1047" },
];

const INPUT_LABEL: Record<Symbology, string> = {
  code128: "Text to encode",
  ean13: "First 12 digits (the check digit is added)",
  ean8: "First 7 digits (the check digit is added)",
  upca: "First 11 digits (the check digit is added)",
  code39: "Text to encode",
};

function pngFromSvg(svg: string, scale: number): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      const ctx = c.getContext("2d")!;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, 0, 0, c.width, c.height);
      c.toBlob(async (b) => (b ? resolve(new Uint8Array(await b.arrayBuffer())) : reject(new Error("PNG failed"))), "image/png");
    };
    img.onerror = () => reject(new Error("Couldn't draw the barcode"));
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}

function BarcodeMaker({ only }: { only?: Symbology[] }) {
  const first = only?.[0] ?? "code128";
  const [s, set, reset] = useHashState({ sym: first as string, text: SYMS.find((x) => x.value === first)!.sample, mw: 2, h: 80, label: true as boolean, fg: "#000000", bg: "#ffffff", check: false as boolean });
  const sym = (only && !only.includes(s.sym as Symbology) ? first : s.sym) as Symbology;
  const r = encode(sym, s.text.trim(), { code39Check: s.check });
  const ok = !("error" in r);
  const svg = ok ? renderSvg(r, { moduleWidth: s.mw, height: s.h, showText: s.label, fg: s.fg, bg: s.bg }) : "";
  const name = `barcode-${sym}-${(ok ? r.text : "").replace(/[^\w-]+/g, "_").slice(0, 40) || "code"}`;
  const choices = SYMS.filter((x) => !only || only.includes(x.value));

  return (
    <CalcShell
      onReset={reset}
      inputs={
        <>
          {choices.length > 1 &&
            (choices.length > 3 ? (
              <Select label="Barcode type" hint={choices.find((x) => x.value === sym)?.hint} value={sym} onChange={(v) => set({ sym: v, text: SYMS.find((x) => x.value === v)!.sample })} options={choices.map((x) => ({ value: x.value, label: x.label }))} />
            ) : (
              <Segmented label="Barcode type" value={sym} onChange={(v) => set({ sym: v, text: SYMS.find((x) => x.value === v)!.sample })} options={choices.map((x) => ({ value: x.value, label: x.label, hint: x.hint }))} />
            ))}
          <TextBox label={INPUT_LABEL[sym]} value={s.text} onChange={(text) => set({ text })} mono />
          {sym === "code39" && <Toggle label="Add a mod 43 check character" hint="Only if your scanner expects one." checked={s.check} onChange={(check) => set({ check })} />}
          <Slider label="Bar width" value={s.mw} onChange={(mw) => set({ mw })} min={1} max={6} format={(v) => `${v} px per bar`} />
          <Slider label="Height" value={s.h} onChange={(h) => set({ h })} min={30} max={240} step={5} format={(v) => `${v} px`} />
          <Toggle label="Show the text under the bars" checked={s.label} onChange={(label) => set({ label })} />
          <div className="grid grid-cols-2 gap-3">
            <ColorField label="Bars" value={s.fg} onChange={(fg) => set({ fg })} />
            <ColorField label="Background" value={s.bg} onChange={(bg) => set({ bg })} />
          </div>
        </>
      }
      results={
        !ok ? (
          <p className="text-[14px] leading-relaxed text-fg-muted">{r.error}</p>
        ) : (
          <div className="space-y-4">
            <div className="overflow-x-auto rounded-xl bg-white p-4 ring-1 ring-line">
              {/* The SVG is built from our own encoder output, with the text escaped. */}
              <div className="mx-auto w-max max-w-none" role="img" aria-label={`${choices.find((x) => x.value === sym)?.label ?? "Barcode"} for ${r.text}`} dangerouslySetInnerHTML={{ __html: svg }} />
            </div>
            <div className="flex flex-wrap gap-2">
              <DownloadButton data={svg} filename={`${name}.svg`} type="image/svg+xml" label="SVG" />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={async () => {
                  try {
                    downloadFile({ name: `${name}.png`, bytes: await pngFromSvg(svg, 3), type: "image/png" });
                  } catch {
                    /* the SVG download still works */
                  }
                }}
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" /> PNG (3×)
              </button>
              <CopyButton text={svg} label="Copy SVG" />
            </div>
            <KeyValues
              rows={[
                ["Encoded", <span key="e" className="font-mono">{r.digits ?? r.text}</span>],
                ...(r.digits ? [["Check digit", r.digits.slice(-1)] as [string, string]] : []),
                ["Size", `${r.modules.length + 20} × ${s.h} modules wide/tall · ${(r.modules.length + 20) * s.mw} px wide`],
              ]}
            />
          </div>
        )
      }
    >
      <div className="card p-4 text-[13px] leading-relaxed text-fg-muted">
        {sym === "ean13" || sym === "upca" || sym === "ean8" ? (
          <p>For products sold in shops, the number must come from GS1 (GS1 India for Indian brands), so it&apos;s unique worldwide. Print at 100% or larger, keep the white margins, and test with a phone scanner before a big print run.</p>
        ) : (
          <p>Code 128 packs letters and digits densely and suits shipping labels and stock tags. Code 39 is older but read by nearly every scanner. Keep the white margin on both sides; scanners need it to find the start.</p>
        )}
      </div>
    </CalcShell>
  );
}

export default function BarcodeTools({ tool }: { tool: ToolDef }) {
  if (tool.slug === "ean-barcode") return <BarcodeMaker only={["ean13", "ean8"]} />;
  if (tool.slug === "upc-barcode") return <BarcodeMaker only={["upca"]} />;
  if (tool.slug === "barcode-generator") return <BarcodeMaker />;
  return null;
}

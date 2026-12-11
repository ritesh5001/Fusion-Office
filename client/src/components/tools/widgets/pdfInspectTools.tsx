"use client";

/**
 * PDF inspectors: size breakdown, structure, page counter, page sizes,
 * version, fonts, colour spaces and word count. Read-only, on the device.
 */
import { useState } from "react";
import { FileText } from "lucide-react";
import type { ToolDef } from "@/lib/tools/registry";
import {
  pdfColours,
  pdfSizeReport,
  pdfStructureReport,
  rangesLabel,
  SIZE_LABEL,
  textCounts,
  topWords,
} from "@/lib/tools/processors/pdfInspect";
import { formatBytes } from "@/lib/tools/files";
import { dimensionsReport as dimensionsOf, fail, fontsReport as fontsOf, n, versionReport as versionOf, yes } from "@/lib/tools/processors/pdfReports";
import { InspectorShell, type Report } from "../shells/InspectorShell";
import { DataTable, Donut, type Slice } from "../shells/parts";
import { ErrorNote, MediaDrop, Working } from "./mediaKit";
import { StatGrid } from "./kit";

const PDF = "application/pdf,.pdf";
const read = async (f: File) => new Uint8Array(await f.arrayBuffer());
const dimensionsReport = async (file: File) => dimensionsOf(await read(file));
const versionReport = async (file: File) => versionOf(await read(file));
const fontsReport = async (file: File) => fontsOf(await read(file));
const pct = (part: number, total: number) => (total ? `${((part / total) * 100).toFixed(1)}%` : "–");
const COLORS = ["#7f5af0", "#2cb67d", "#ff8906", "#3da9fc", "#ef4565", "#f9c74f", "#94a1b2", "#e16162"];


async function sizeReport(file: File): Promise<Report> {
  try {
    const r = await pdfSizeReport(await read(file));
    const total = r.fileBytes;
    const biggest = r.byKind[0];
    const alerts: Report["alerts"] = [];
    if (biggest && biggest.bytes / total > 0.5) alerts.push({ tone: "info", text: `${SIZE_LABEL[biggest.kind]} take ${pct(biggest.bytes, total)} of the file.${biggest.kind === "images" ? " Compress PDF or lower the image quality to make it smaller." : biggest.kind === "fonts" ? " Fully embedded fonts are big; a PDF printer that subsets fonts makes them smaller." : ""}` });
    if (r.structure / total > 0.3) alerts.push({ tone: "info", text: `${pct(r.structure, total)} is file structure and old saved versions. Re-saving the PDF usually removes most of it.` });
    const slices: Slice[] = [...r.byKind.filter((k) => k.bytes > 0).map((k, i) => ({ label: SIZE_LABEL[k.kind], value: k.bytes, color: COLORS[i % COLORS.length] })), { label: "Structure and old versions", value: r.structure, color: "#5f6c7b" }];
    return {
      alerts,
      actions: <Donut slices={slices} format={formatBytes} label="What takes space in this PDF" />,
      sections: [
        { title: "File", rows: [["Size", `${formatBytes(total)} (${n(total)} bytes)`], ["Pages", n(r.pages)], ["Average per page", formatBytes(r.pages ? Math.round(total / r.pages) : 0)], ["Objects", n(r.objects)]] },
        { title: "Where the space goes", rows: [...r.byKind.map((k) => [`${SIZE_LABEL[k.kind]} (${n(k.count)})`, `${formatBytes(k.bytes)} · ${pct(k.bytes, total)}`] as [string, string]), ["Structure and old versions", `${formatBytes(r.structure)} · ${pct(r.structure, total)}`]] },
        ...(r.images.length
          ? [{ title: `Largest images (${n(r.images.length)})`, collapsed: r.images.length > 8, rows: r.images.slice(0, 20).map((im) => [`${im.width} × ${im.height}`, `${formatBytes(im.bytes)} · ${im.filter} · ${im.colorSpace}${im.bits ? ` · ${im.bits}-bit` : ""}`] as [string, string]) }]
          : []),
        ...(r.fonts.length ? [{ title: `Embedded fonts (${n(r.fonts.length)})`, collapsed: true, rows: r.fonts.slice(0, 30).map((f) => [f.name, formatBytes(f.bytes)] as [string, string]) }] : []),
      ],
    };
  } catch (e) {
    return fail(e);
  }
}

async function structureReport(file: File): Promise<Report> {
  try {
    const s = await pdfStructureReport(await read(file));
    const alerts: Report["alerts"] = [];
    if (s.javascript) alerts.push({ tone: "warn", text: "This PDF contains JavaScript. Most viewers block it, but be careful with files from strangers." });
    if (s.attachments) alerts.push({ tone: "info", text: `It has ${n(s.attachments)} attached file${s.attachments === 1 ? "" : "s"} inside.` });
    if (!alerts.length) alerts.push({ tone: "ok", text: `${n(s.objects)} objects, no scripts.` });
    return {
      alerts,
      sections: [
        { title: "Document", rows: [["Objects", n(s.objects)], ["Streams", n(s.streams)], ["Bookmarks", n(s.outlines)], ["Page labels", yes(s.pageLabels)], ["Language", s.language ?? "Not set"], ["Layers", n(s.layers)]] },
        { title: "Interactive parts", rows: [["Form fields", n(s.formFields)], ["Signatures", n(s.signatures)], ["Attached files", n(s.attachments)], ["JavaScript", yes(s.javascript)], ["Opens with", s.openAction ?? "First page"]] },
        { title: "Accessibility", rows: [["Tagged", yes(s.tagged)], ["Structure tree", yes(s.structTree)]] },
        { title: "Viewer settings", rows: [["Page layout", s.pageLayout ?? "Default"], ["Page mode", s.pageMode ?? "Default"], ...(s.viewer.length ? ([["Preferences", s.viewer.join(", ")]] as [string, string][]) : [])] },
        ...(s.annotations.length ? [{ title: "Annotations", rows: s.annotations.map(([k, v]) => [k, n(v)] as [string, string]) }] : []),
        { title: "Object types", collapsed: true, mono: true, rows: s.types.map(([k, v]) => [k, n(v)] as [string, string]) },
      ],
    };
  } catch (e) {
    return fail(e);
  }
}




async function colourReport(file: File): Promise<Report> {
  try {
    const c = await pdfColours(await read(file));
    const fams = new Set(c.spaces.map((s) => s.family));
    if (c.operators.rgb) fams.add("RGB");
    if (c.operators.cmyk) fams.add("CMYK");
    const alerts: Report["alerts"] = [];
    if (fams.has("RGB") && fams.has("CMYK")) alerts.push({ tone: "info", text: "This PDF mixes RGB and CMYK colour. For professional print, ask the printer whether everything should be CMYK." });
    else if (fams.has("CMYK")) alerts.push({ tone: "ok", text: "CMYK colour: ready for print." });
    else if (fams.has("RGB")) alerts.push({ tone: "ok", text: "RGB colour: right for screens. A print shop may want it converted to CMYK." });
    if (c.spotNames.length) alerts.push({ tone: "info", text: `Spot colours: ${c.spotNames.join(", ")}.` });
    return {
      alerts,
      sections: [
        { title: "Colour spaces", rows: c.spaces.length ? c.spaces.map((s) => [s.name, `${s.family}${s.images ? ` · ${n(s.images)} image${s.images === 1 ? "" : "s"}` : ""}${s.pages.length ? ` · pages ${rangesLabel(s.pages)}` : ""}`] as [string, string]) : [["None declared", "Only device colours set directly"]] },
        { title: "Colours set in page content", rows: [["RGB", n(c.operators.rgb)], ["CMYK", n(c.operators.cmyk)], ["Gray", n(c.operators.gray)]] },
        { title: "Print", rows: [["Output intent", c.outputIntent ?? "None"], ["Spot colours", c.spotNames.join(", ") || "None"]] },
      ],
    };
  } catch (e) {
    return fail(e);
  }
}

async function wordsReport(file: File): Promise<Report> {
  try {
    const { openPdf } = await import("@/lib/tools/pdfjs");
    const doc = await openPdf(await read(file));
    const perPage: number[] = [];
    let all = "";
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const tc = await page.getTextContent();
      const text = tc.items.map((it) => ("str" in it ? it.str + (it.hasEOL ? "\n" : " ") : "")).join("");
      perPage.push(textCounts(text).words);
      all += text + "\n";
    }
    const c = textCounts(all);
    const blank = perPage.filter((w) => w === 0).length;
    const alerts: Report["alerts"] = [];
    if (!c.words) alerts.push({ tone: "warn", text: "No text found. The pages are probably scanned images: run OCR PDF first to count the words." });
    else if (blank) alerts.push({ tone: "info", text: `${n(blank)} page${blank === 1 ? " has" : "s have"} no text (maybe images or blank pages), so they aren't counted.` });
    const top = topWords(all);
    return {
      alerts,
      actions: c.words ? <StatGrid items={[{ label: "Words", value: n(c.words), strong: true }, { label: "Characters", value: n(c.charsWithSpaces) }, { label: "Pages", value: n(doc.numPages) }, { label: "Reading time", value: `${c.readingMinutes} min` }]} /> : undefined,
      sections: [
        { title: "Counts", rows: [["Words", n(c.words)], ["Characters with spaces", n(c.charsWithSpaces)], ["Characters without spaces", n(c.chars)], ["Sentences", n(c.sentences)], ["Average words per page", n(Math.round(c.words / Math.max(1, doc.numPages)))], ["Reading time", `about ${c.readingMinutes} min at 230 words a minute`]] },
        ...(top.length ? [{ title: "Most used words", rows: top.map(([w, k]) => [w, n(k)] as [string, string]) }] : []),
        { title: "Words on each page", collapsed: doc.numPages > 10, rows: perPage.slice(0, 500).map((w, i) => [`Page ${i + 1}`, n(w)] as [string, string]) },
      ],
    };
  } catch (e) {
    return fail(e);
  }
}

// ── Page counter (many files) ───────────────────────────────────────────

interface Counted {
  name: string;
  size: number;
  pages: number | null;
  error?: string;
}

function PageCounter() {
  const [rows, setRows] = useState<Counted[]>([]);
  const [busy, setBusy] = useState(false);
  const add = async (files: File[]) => {
    setBusy(true);
    const { PDFDocument } = await import("pdf-lib");
    const out: Counted[] = [];
    for (const f of files) {
      try {
        const doc = await PDFDocument.load(await read(f), { ignoreEncryption: true, updateMetadata: false, throwOnInvalidObject: false });
        out.push({ name: f.name, size: f.size, pages: doc.getPageCount() });
      } catch {
        out.push({ name: f.name, size: f.size, pages: null, error: "Couldn't read" });
      }
    }
    setRows((cur) => [...cur, ...out]);
    setBusy(false);
  };
  const ok = rows.filter((r) => r.pages !== null);
  const total = ok.reduce((s, r) => s + (r.pages ?? 0), 0);
  return (
    <div className="space-y-4">
      <MediaDrop accept={PDF} multiple onFiles={add} label="Choose PDFs" hint="Count the pages in one PDF or hundreds at once. Files stay on this device." icon={<FileText className="h-9 w-9 text-fg-subtle" aria-hidden="true" />} compact={rows.length > 0} />
      {busy && <Working label="Counting pages…" />}
      {rows.length > 0 && (
        <>
          <StatGrid items={[{ label: "Files", value: n(rows.length) }, { label: "Total pages", value: n(total), strong: true }, { label: "Average", value: ok.length ? n(Math.round(total / ok.length)) : "–" }, { label: "Total size", value: formatBytes(rows.reduce((s, r) => s + r.size, 0)) }]} />
          {rows.some((r) => r.error) && <ErrorNote>Some files couldn&apos;t be read as PDFs and aren&apos;t counted.</ErrorNote>}
          <DataTable
            caption="Pages per file"
            csvName="page-counts.csv"
            rows={rows}
            columns={[
              { label: "File", value: (r) => r.name },
              { label: "Pages", value: (r) => r.pages ?? -1, render: (r) => (r.pages === null ? <span className="text-amber-300">{r.error}</span> : n(r.pages)), align: "right" },
              { label: "Size", value: (r) => r.size, render: (r) => formatBytes(r.size), align: "right" },
            ]}
          />
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRows([])}>
            Start again
          </button>
        </>
      )}
    </div>
  );
}

const INSPECT: Record<string, (f: File) => Promise<Report>> = {
  "pdf-size-analyzer": sizeReport,
  "pdf-structure": structureReport,
  "pdf-page-dimensions": dimensionsReport,
  "pdf-version": versionReport,
  "pdf-fonts": fontsReport,
  "pdf-color-space": colourReport,
  "pdf-word-counter": wordsReport,
};

export default function PdfInspectTools({ tool }: { tool: ToolDef }) {
  if (tool.slug === "pdf-page-counter") return <PageCounter />;
  const inspect = INSPECT[tool.slug];
  return inspect ? <InspectorShell accept={PDF} label="Choose a PDF" inspect={inspect} /> : null;
}

"use client";

import { PDFDocument } from "pdf-lib";
import { loadPdf, save } from "./common";
import { canvasToBytes, openPdf, renderToCanvas } from "../pdfjs";
import { flattenPdf, type FlattenOptions, type FlattenResult } from "./pages";

export interface BrowserFlattenOptions extends FlattenOptions {
  /** Turn every page into one image: nothing left to select, edit or hide. */
  asImages: boolean;
  /** Resolution for pages rendered as images. */
  dpi: number;
}

export interface BrowserFlattenResult extends FlattenResult {
  /** Pages that ended up as images. */
  imagePages: number;
}

/**
 * Rebuild the PDF with the given pages (0-based) replaced by a picture of how
 * they look now. pdf.js draws them with the document's default layer
 * visibility, so hidden layers stay hidden. The PDF is rebuilt rather than
 * edited so the replaced pages' old content doesn't linger in the file.
 */
async function pagesToImages(
  bytes: Uint8Array,
  which: number[] | "all",
  dpi: number,
  progress?: (message: string, fraction?: number) => void,
): Promise<Uint8Array> {
  const pdf = await openPdf(bytes);
  try {
    const src = await loadPdf(bytes);
    const doc = await PDFDocument.create();
    const title = src.getTitle();
    if (title) doc.setTitle(title);
    const n = src.getPageCount();
    const set = new Set(which === "all" ? Array.from({ length: n }, (_, i) => i) : which);
    const kept = await doc.copyPages(src, [...Array(n).keys()].filter((i) => !set.has(i)));
    const scale = dpi / 72;
    let done = 0;
    for (let i = 0; i < n; i++) {
      if (!set.has(i)) {
        doc.addPage(kept.shift()!);
        continue;
      }
      progress?.(`Rendering page ${done + 1} of ${set.size}…`, done / set.size);
      const canvas = await renderToCanvas(pdf, i, scale);
      const img = await doc.embedJpg(await canvasToBytes(canvas, "image/jpeg", 0.9));
      // Page size as shown (rotation applied), not the rounded canvas size.
      const { width: W, height: H } = (await pdf.getPage(i + 1)).getViewport({ scale: 1 });
      canvas.width = canvas.height = 0; // free the pixels right away
      doc.addPage([W, H]).drawImage(img, { x: 0, y: 0, width: W, height: H });
      done++;
    }
    return await save(doc);
  } finally {
    await pdf.destroy();
  }
}

/**
 * Flatten PDF in the browser: form answers, annotations and layers become part
 * of the page. Pages with hidden layers, or every page in image mode, are
 * rendered as images so they look exactly as they did. (The rebuilt PDF
 * has no layer list, so what's left of the layers is merged into the page.)
 */
export async function flattenInBrowser(
  bytes: Uint8Array,
  opts: BrowserFlattenOptions,
  progress?: (message: string, fraction?: number) => void,
): Promise<BrowserFlattenResult> {
  // Image mode: draw forms and annotations into the page first, so the picture includes them.
  const all = opts.asImages ? { ...opts, forms: true, annotations: true, scripts: true, layers: true } : opts;
  const r = await flattenPdf(bytes, all);
  let out = r.bytes;
  let imagePages = 0;
  if (opts.asImages) {
    out = await pagesToImages(out, "all", opts.dpi, progress);
    imagePages = (await loadPdf(out)).getPageCount();
  } else if (r.hiddenLayerPages.length) {
    out = await pagesToImages(out, r.hiddenLayerPages, opts.dpi, progress);
    imagePages = r.hiddenLayerPages.length;
  }
  return { ...r, bytes: out, imagePages };
}

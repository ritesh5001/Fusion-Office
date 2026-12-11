/**
 * Small PDF jobs built on pdf-lib (they run in the browser and in tests):
 * odd/even page selection, duplicating pages, adding margins, and plain text
 * to PDF.
 */
import { PDFDocument, PDFName, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import { loadPdf, save } from "./common";

// ── Page lists ──────────────────────────────────────────────────────────

/** 0-based indexes of odd (1, 3, 5…) or even (2, 4, 6…) pages. */
export function oddEvenPages(count: number, which: "odd" | "even"): number[] {
  return [...Array(count).keys()].filter((i) => (which === "odd" ? i % 2 === 0 : i % 2 === 1));
}

/**
 * Page order for duplicating: "each" repeats every page in place (1 1 2 2),
 * "whole" repeats the whole document (1 2 1 2). `only` limits the copies to
 * some pages (0-based); other pages appear once.
 */
export function duplicatePlan(count: number, copies: number, mode: "each" | "whole", only?: number[]): number[] {
  const n = Math.max(1, Math.min(50, Math.floor(copies)));
  const pick = only ? new Set(only) : null;
  if (mode === "whole") {
    const once = [...Array(count).keys()];
    const repeated = pick ? once.filter((i) => pick.has(i)) : once;
    return [...once, ...Array.from({ length: n - 1 }, () => repeated).flat()];
  }
  return [...Array(count).keys()].flatMap((i) => Array(pick && !pick.has(i) ? 1 : n).fill(i));
}

/** A new PDF with the given pages (0-based, repeats allowed), in that order. */
export async function pagesInOrder(bytes: Uint8Array, order: number[]): Promise<Uint8Array> {
  const src = await loadPdf(bytes);
  const out = await PDFDocument.create();
  const unique = [...new Set(order)];
  const copies = await out.copyPages(src, unique);
  const byIndex = new Map(unique.map((i, k) => [i, copies[k]]));
  // A page object can only be in the page tree once, so repeats get fresh copies.
  const used = new Set<number>();
  for (const i of order) {
    if (!used.has(i)) {
      out.addPage(byIndex.get(i)!);
      used.add(i);
    } else {
      const [again] = await out.copyPages(src, [i]);
      out.addPage(again);
    }
  }
  return save(out);
}

// ── Margins ─────────────────────────────────────────────────────────────

export interface MarginOptions {
  top: number;
  right: number;
  bottom: number;
  left: number;
  /** Extra space on the binding edge: left of odd pages, right of even pages. */
  gutter: number;
}

/**
 * Add white space around pages by growing their boxes. The content isn't
 * re-drawn, so text, links and form fields keep working. Sizes in points.
 */
export async function addMargins(bytes: Uint8Array, o: MarginOptions, pages?: number[]): Promise<Uint8Array> {
  const doc = await loadPdf(bytes);
  const only = pages ? new Set(pages) : null;
  doc.getPages().forEach((page, i) => {
    if (only && !only.has(i)) return;
    // Margins are given for the page as shown; map them onto the unrotated box.
    const odd = i % 2 === 0;
    const view = { top: o.top, right: o.right + (odd ? 0 : o.gutter), bottom: o.bottom, left: o.left + (odd ? o.gutter : 0) };
    const r = ((page.getRotation().angle % 360) + 360) % 360;
    const m =
      r === 90
        ? { left: view.top, top: view.right, right: view.bottom, bottom: view.left }
        : r === 180
          ? { left: view.right, top: view.bottom, right: view.left, bottom: view.top }
          : r === 270
            ? { left: view.bottom, top: view.left, right: view.top, bottom: view.right }
            : view;
    const media = page.getMediaBox();
    const crop = page.getCropBox();
    const grow = (b: { x: number; y: number; width: number; height: number }) => [b.x - m.left, b.y - m.bottom, b.width + m.left + m.right, b.height + m.bottom + m.top] as const;
    page.setMediaBox(...grow(media));
    page.setCropBox(...grow(crop));
    // Bleed, trim and art boxes would otherwise clip the new space in some viewers.
    for (const box of ["BleedBox", "TrimBox", "ArtBox"]) page.node.delete(PDFName.of(box));
  });
  return save(doc);
}

export const MM = 72 / 25.4;

// ── Text to PDF ─────────────────────────────────────────────────────────

export const TEXT_FONTS = {
  helvetica: { label: "Sans (Helvetica)", regular: StandardFonts.Helvetica, bold: StandardFonts.HelveticaBold },
  times: { label: "Serif (Times)", regular: StandardFonts.TimesRoman, bold: StandardFonts.TimesRomanBold },
  courier: { label: "Monospace (Courier)", regular: StandardFonts.Courier, bold: StandardFonts.CourierBold },
} as const;
export type TextFont = keyof typeof TEXT_FONTS;

export interface TextPdfOptions {
  font: TextFont;
  size: number;
  /** Line height as a multiple of the font size. */
  leading: number;
  paper: [number, number];
  landscape: boolean;
  margin: number;
  title: string;
  lineNumbers: boolean;
  pageNumbers: boolean;
  /** Wrap long lines (off: cut them at the margin, as code editors print). */
  wrap: boolean;
}

/** Characters the standard PDF fonts can't draw (they cover Western European text). */
export function unsupportedChars(text: string): string[] {
  const bad = new Set<string>();
  for (const ch of text) {
    const c = ch.codePointAt(0)!;
    if (c === 10 || c === 13 || c === 9) continue;
    // WinAnsi: ASCII, Latin-1 and a few typographic extras.
    if (c < 32 || (c > 126 && c < 160 && c !== 127) || (c > 255 && !"€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ".includes(ch))) bad.add(ch);
  }
  return [...bad];
}

export async function textToPdf(text: string, o: TextPdfOptions): Promise<{ bytes: Uint8Array; pages: number; replaced: number }> {
  const doc = await PDFDocument.create();
  doc.setCreator("Fusion Office");
  if (o.title) doc.setTitle(o.title);
  const fonts = TEXT_FONTS[o.font];
  const font: PDFFont = await doc.embedFont(fonts.regular);
  const bold: PDFFont = await doc.embedFont(fonts.bold);
  const [pw, ph] = o.landscape ? [Math.max(...o.paper), Math.min(...o.paper)] : [Math.min(...o.paper), Math.max(...o.paper)];
  const lineH = o.size * o.leading;
  let replaced = 0;
  const safe = (s: string) =>
    [...s.replace(/\t/g, "    ")]
      .map((ch) => {
        try {
          font.encodeText(ch);
          return ch;
        } catch {
          replaced++;
          return "?";
        }
      })
      .join("");
  const source = text.replace(/\r\n?/g, "\n").split("\n");
  const gutter = o.lineNumbers ? font.widthOfTextAtSize(String(source.length), o.size * 0.8) + 10 : 0;
  const maxW = pw - 2 * o.margin - gutter;
  // Break each source line into printed lines, remembering where each source line starts.
  const printed: { text: string; n: number | null }[] = [];
  source.forEach((line, idx) => {
    const s = safe(line);
    if (!o.wrap || font.widthOfTextAtSize(s, o.size) <= maxW) {
      let cut = s;
      if (!o.wrap) while (cut && font.widthOfTextAtSize(cut, o.size) > maxW) cut = cut.slice(0, -1);
      printed.push({ text: cut, n: idx + 1 });
      return;
    }
    let first = true;
    let rest = s;
    while (rest) {
      // Longest prefix that fits, broken at a space when there is one.
      let lo = 1, hi = rest.length;
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        if (font.widthOfTextAtSize(rest.slice(0, mid), o.size) <= maxW) lo = mid;
        else hi = mid - 1;
      }
      let end = lo;
      if (end < rest.length) {
        const sp = rest.lastIndexOf(" ", end);
        if (sp > end * 0.5) end = sp + 1;
      }
      printed.push({ text: rest.slice(0, end).trimEnd(), n: first ? idx + 1 : null });
      first = false;
      rest = rest.slice(end);
    }
  });
  const titleH = o.title ? o.size * 1.6 + lineH : 0;
  const footer = o.pageNumbers ? 18 : 0;
  let page = doc.addPage([pw, ph]);
  let y = ph - o.margin;
  let pageNo = 1;
  if (o.title) {
    page.drawText(safe(o.title), { x: o.margin, y: y - o.size * 1.4, size: o.size * 1.4, font: bold, color: rgb(0.08, 0.09, 0.12) });
    y -= titleH;
  }
  for (const line of printed) {
    if (y - lineH < o.margin + footer) {
      page = doc.addPage([pw, ph]);
      pageNo++;
      y = ph - o.margin;
    }
    y -= lineH;
    if (line.n !== null && o.lineNumbers) {
      const label = String(line.n);
      page.drawText(label, { x: o.margin + gutter - 10 - font.widthOfTextAtSize(label, o.size * 0.8), y: y + (lineH - o.size) / 2, size: o.size * 0.8, font, color: rgb(0.55, 0.57, 0.62) });
    }
    if (line.text) page.drawText(line.text, { x: o.margin + gutter, y: y + (lineH - o.size) / 2, size: o.size, font, color: rgb(0.08, 0.09, 0.12) });
  }
  if (o.pageNumbers) {
    const pages = doc.getPages();
    pages.forEach((p, i) => {
      const label = `${i + 1} / ${pages.length}`;
      p.drawText(label, { x: (pw - font.widthOfTextAtSize(label, 8)) / 2, y: o.margin / 2, size: 8, font, color: rgb(0.45, 0.47, 0.52) });
    });
  }
  return { bytes: await save(doc), pages: pageNo, replaced };
}

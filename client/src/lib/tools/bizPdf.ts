/**
 * A plain A4 business document → PDF (expense reports, timesheet invoices,
 * packing slips), with pdf-lib and the standard fonts. Long tables continue
 * on more pages with the header row repeated. Same look as the GST invoice.
 */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";

const W = 595.28;
const H = 841.89;
const M = 40;
const INK = rgb(0.09, 0.1, 0.13);
const SOFT = rgb(0.38, 0.41, 0.47);
const RULE = rgb(0.82, 0.84, 0.88);
const BAND = rgb(0.95, 0.96, 0.98);
const BRAND = rgb(0.18, 0.33, 0.92);

export interface DocColumn {
  label: string;
  /** Share of the table width. */
  width: number;
  align?: "left" | "right" | "center";
}

export interface BizDoc {
  title: string;
  /** Big name top left (your business, or the employee). */
  issuer: string;
  issuerLines: string[];
  /** Number, dates and other facts, top right. */
  meta: [string, string][];
  /** Up to two address blocks under the header (Bill to, Ship to…). */
  parties: { heading: string; lines: string[] }[];
  columns: DocColumn[];
  rows: string[][];
  /** Right-aligned sums under the table; the last one is highlighted when `grand` is set. */
  totals: [string, string][];
  grand?: boolean;
  /** Small text blocks under the totals (notes, payment details). */
  notes: { heading: string; text: string }[];
  /** Labels for signature lines at the bottom (e.g. "Employee", "Approved by"). */
  signatures?: string[];
  footer?: string;
  author?: string;
}

export async function bizDocPdf(d: BizDoc): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(d.title);
  if (d.author) doc.setAuthor(d.author);
  doc.setCreator("Fusion Office");
  const reg = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const clean = (font: PDFFont, s: string) =>
    [...String(s ?? "").replace(/₹/g, "Rs.").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/[×]/g, "x")]
      .map((ch) => {
        try {
          font.encodeText(ch);
          return ch;
        } catch {
          return "?";
        }
      })
      .join("");
  const width = (s: string, size: number, font = reg) => font.widthOfTextAtSize(clean(font, s), size);
  const wrap = (s: string, maxW: number, size: number, font = reg) => {
    const out: string[] = [];
    for (const para of String(s ?? "").split("\n")) {
      let line = "";
      for (const word of para.split(/\s+/).filter(Boolean)) {
        const next = line ? `${line} ${word}` : word;
        if (width(next, size, font) <= maxW || !line) line = next;
        else {
          out.push(line);
          line = word;
        }
      }
      out.push(line);
    }
    return out;
  };

  let page: PDFPage = doc.addPage([W, H]);
  let y = H - M;
  const text = (s: string, x: number, yy: number, size = 9, font = reg, color = INK) => page.drawText(clean(font, s), { x, y: yy, size, font, color });
  const right = (s: string, xr: number, yy: number, size = 9, font = reg, color = INK) => text(s, xr - width(s, size, font), yy, size, font, color);
  const hline = (yy: number, x1 = M, x2 = W - M, color = RULE) => page.drawLine({ start: { x: x1, y: yy }, end: { x: x2, y: yy }, thickness: 0.7, color });

  // ── Header ──
  text(d.issuer || " ", M, y - 14, 16, bold);
  right(d.title, W - M, y - 12, 14, bold, BRAND);
  y -= 22;
  let ly = y;
  for (const l of d.issuerLines.flatMap((s) => wrap(s, 290, 8.5)).filter(Boolean)) {
    ly -= 11;
    text(l, M, ly, 8.5, reg, SOFT);
  }
  let ry = y;
  for (const [k, v] of d.meta.filter(([, v]) => v)) {
    ry -= 12;
    right(k, W - M - 110, ry, 8.5, reg, SOFT);
    right(v, W - M, ry, 8.5, bold);
  }
  y = Math.min(ly, ry) - 16;
  hline(y);
  y -= 6;

  // ── Parties ──
  const parties = d.parties.filter((p) => p.lines.some(Boolean));
  if (parties.length) {
    const colW = (W - 2 * M) / parties.length;
    let bottom = y;
    parties.forEach((p, i) => {
      const x = M + i * colW;
      let py = y - 12;
      text(p.heading.toUpperCase(), x, py, 7.5, bold, SOFT);
      p.lines
        .filter(Boolean)
        .flatMap((l, k) => wrap(l, colW - 16, k === 0 ? 10 : 8.5, k === 0 ? bold : reg).map((s) => [s, k] as const))
        .forEach(([l, k]) => {
          py -= k === 0 ? 13 : 11;
          text(l, x, py, k === 0 ? 10 : 8.5, k === 0 ? bold : reg, k === 0 ? INK : SOFT);
        });
      bottom = Math.min(bottom, py);
    });
    y = bottom - 16;
  }

  // ── Table ──
  const tableW = W - 2 * M;
  const totalShare = d.columns.reduce((s, c) => s + c.width, 0);
  const cols = d.columns.map((c) => ({ ...c, w: (c.width / totalShare) * tableW }));
  const xs = cols.reduce<number[]>((acc, c, i) => [...acc, i ? acc[i - 1] + cols[i - 1].w : M], []);
  const PAD = 5;
  const cellX = (i: number, s: string, size: number, font: PDFFont) => {
    const c = cols[i];
    if (c.align === "right") return xs[i] + c.w - PAD - width(s, size, font);
    if (c.align === "center") return xs[i] + (c.w - width(s, size, font)) / 2;
    return xs[i] + PAD;
  };
  const headerRow = () => {
    page.drawRectangle({ x: M, y: y - 18, width: tableW, height: 18, color: BAND });
    cols.forEach((c, i) => text(c.label, cellX(i, c.label, 8, bold), y - 12.5, 8, bold, SOFT));
    y -= 18;
  };
  const newPage = () => {
    page = doc.addPage([W, H]);
    y = H - M;
    text(`${d.title} (continued)`, M, y - 10, 10, bold);
    y -= 24;
  };
  headerRow();
  for (const row of d.rows) {
    const lines = row.map((cell, i) => (cols[i].align === "right" ? [cell] : wrap(cell, cols[i].w - 2 * PAD, 8.5)));
    const h = Math.max(...lines.map((l) => l.length)) * 11 + 8;
    if (y - h < M + 40) {
      newPage();
      headerRow();
    }
    lines.forEach((ls, i) => ls.forEach((l, k) => text(l, cellX(i, l, 8.5, reg), y - 13 - k * 11, 8.5)));
    y -= h;
    hline(y);
  }
  if (!d.rows.length) {
    text("No items.", M + PAD, y - 13, 8.5, reg, SOFT);
    y -= 20;
  }

  // ── Totals ──
  y -= 8;
  const ensure = (need: number) => {
    if (y - need < M + 30) newPage();
  };
  d.totals.forEach(([k, v], i) => {
    const last = d.grand && i === d.totals.length - 1;
    ensure(24);
    if (last) {
      page.drawRectangle({ x: W - M - 230, y: y - 22, width: 230, height: 22, color: BRAND });
      text(k, W - M - 222, y - 15, 10, bold, rgb(1, 1, 1));
      right(v, W - M - 8, y - 15, 11, bold, rgb(1, 1, 1));
      y -= 28;
    } else {
      right(k, W - M - 110, y - 12, 9, reg, SOFT);
      right(v, W - M - 8, y - 12, 9, bold);
      y -= 16;
    }
  });

  // ── Notes ──
  for (const n of d.notes.filter((n) => n.text.trim())) {
    const lines = wrap(n.text, W - 2 * M, 8.5);
    ensure(20 + lines.length * 11);
    y -= 12;
    text(n.heading.toUpperCase(), M, y, 7.5, bold, SOFT);
    for (const l of lines) {
      y -= 11;
      text(l, M, y, 8.5);
    }
  }

  // ── Signatures ──
  if (d.signatures?.length) {
    ensure(70);
    y = Math.min(y - 50, M + 80);
    const sw = (W - 2 * M - 30 * (d.signatures.length - 1)) / d.signatures.length;
    d.signatures.forEach((s, i) => {
      const x = M + i * (sw + 30);
      hline(y, x, x + sw, SOFT);
      text(s, x, y - 12, 8, reg, SOFT);
    });
  }

  // ── Footer on every page ──
  const pages = doc.getPages();
  pages.forEach((p, i) => {
    if (d.footer) p.drawText(clean(reg, d.footer), { x: M, y: 22, size: 7.5, font: reg, color: SOFT });
    if (pages.length > 1) {
      const label = `Page ${i + 1} of ${pages.length}`;
      p.drawText(label, { x: W - M - reg.widthOfTextAtSize(label, 7.5), y: 22, size: 7.5, font: reg, color: SOFT });
    }
  });
  return doc.save();
}

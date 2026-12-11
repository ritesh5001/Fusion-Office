/**
 * PDF reports as plain data (titles, rows, notes), shared by the website's
 * inspectors and the mobile app: page sizes, version and fonts.
 */
import { groupSizes, isStandard14, pdfFonts, pdfPageSizes, pdfVersionInfo, rangesLabel } from "./pdfInspect";

export interface PlainReport {
  alerts?: { tone: "warn" | "ok" | "info"; text: string }[];
  sections: { title: string; rows: [string, string][]; mono?: boolean; collapsed?: boolean }[];
}
type Report = PlainReport;

export const n = (v: number) => v.toLocaleString("en-IN");
export const yes = (b: boolean) => (b ? "Yes" : "No");
export const mm = (pt: number) => Math.round((pt / 72) * 25.4);
export const inch = (pt: number) => (pt / 72).toFixed(2);

export const fail = (e: unknown): Report => ({
  alerts: [{ tone: "warn", text: /password|encrypt/i.test(String((e as Error)?.message)) ? "This PDF is password-protected. Unlock it first with Unlock PDF, then inspect it." : "This file couldn't be read as a PDF. It may be damaged." }],
  sections: [],
});

export async function dimensionsReport(bytes: Uint8Array): Promise<Report> {
  try {
    const pages = await pdfPageSizes(bytes);
    const groups = groupSizes(pages);
    const alerts: Report["alerts"] = [groups.length === 1 ? { tone: "ok", text: `All ${n(pages.length)} pages are the same size.` } : { tone: "info", text: `${n(groups.length)} different page sizes in ${n(pages.length)} pages.` }];
    if (pages.some((p) => p.cropped)) alerts.push({ tone: "info", text: "Some pages are cropped: the visible area is smaller than the full page." });
    return {
      alerts,
      sections: [
        ...groups.map((g) => ({
          title: `${g.paper ?? "Custom size"} · ${g.orientation}`,
          rows: [
            ["Pages", `${rangesLabel(g.pages)} (${n(g.pages.length)})`],
            ["Millimetres", `${mm(g.width)} × ${mm(g.height)} mm`],
            ["Inches", `${inch(g.width)} × ${inch(g.height)} in`],
            ["Points", `${g.width} × ${g.height} pt`],
            ["Pixels at 96 dpi", `${Math.round((g.width / 72) * 96)} × ${Math.round((g.height / 72) * 96)}`],
          ] as [string, string][],
        })),
        { title: "Every page", collapsed: pages.length > 12, rows: pages.slice(0, 500).map((p) => [`Page ${p.page}`, `${mm(p.width)} × ${mm(p.height)} mm${p.paper ? ` · ${p.paper}` : ""}${p.rotation ? ` · rotated ${p.rotation}°` : ""}${p.cropped ? " · cropped" : ""}`] as [string, string]) },
      ],
    };
  } catch (e) {
    return fail(e);
  }
}

export async function versionReport(bytes: Uint8Array): Promise<Report> {
  try {
    const v = await pdfVersionInfo(bytes);
    return {
      alerts: [{ tone: "ok", text: `PDF ${v.effective}${v.about ? `: ${v.about}` : ""}.` }],
      sections: [
        { title: "Version", rows: [["Version", v.effective], ["In the header", v.header], ["In the catalog", v.catalog ?? "Not set"], ["Released", v.about || "–"]] },
        { title: "Standards", rows: [["PDF/A (archiving)", v.pdfA ?? "No"], ["PDF/X (printing)", v.pdfX ?? "No"], ["Tagged (accessible)", yes(v.tagged)]] },
        { title: "File", rows: [["Fast web view (linearized)", yes(v.linearized)], ["Saved versions", n(v.revisions)], ["Compressed object streams", yes(v.objectStreams)], ["Cross-reference streams", yes(v.xrefStreams)], ["Encryption", v.encryption ?? "None"], ["Pages", n(v.pages)]] },
        { title: "Made with", rows: [["Producer", v.producer ?? "–"], ["Creator", v.creator ?? "–"]] },
      ],
    };
  } catch (e) {
    return fail(e);
  }
}

export async function fontsReport(bytes: Uint8Array): Promise<Report> {
  try {
    const fonts = await pdfFonts(bytes);
    const missing = fonts.filter((f) => !f.embedded && !isStandard14(f.name));
    const alerts: Report["alerts"] = [];
    if (!fonts.length) alerts.push({ tone: "info", text: "No fonts: this PDF has no real text. It may be scanned images; use OCR PDF to make the text selectable." });
    else if (missing.length) alerts.push({ tone: "warn", text: `${n(missing.length)} font${missing.length === 1 ? " isn't" : "s aren't"} embedded, so the text may look different on other computers and printers.` });
    else alerts.push({ tone: "ok", text: `${n(fonts.length)} font${fonts.length === 1 ? "" : "s"}, all embedded or standard.` });
    return {
      alerts,
      sections: fonts.map((f) => ({
        title: f.name,
        rows: [
          ["Type", f.type],
          ["Embedded", f.embedded ? (f.subset ? "Yes, subset (only the letters used)" : "Yes, the whole font") : isStandard14(f.name) ? "No, but it's a standard font every viewer has" : "No"],
          ["Encoding", f.encoding],
          ["Used on pages", f.pages.length ? rangesLabel(f.pages) : "–"],
        ] as [string, string][],
      })),
    };
  } catch (e) {
    return fail(e);
  }
}

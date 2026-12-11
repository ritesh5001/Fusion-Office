/**
 * Read-only PDF reports with pdf-lib (run in the browser and in tests):
 * version and features, what takes up the file size, object structure,
 * page sizes, fonts and colour spaces.
 */
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, PDFRawStream, PDFRef, PDFStream, decodePDFRawStream, type PDFObject } from "pdf-lib";
import { loadPdf } from "./common";

const nameOf = (o: PDFObject | undefined) => (o instanceof PDFName ? o.decodeText() : undefined);
const numOf = (o: PDFObject | undefined) => (o instanceof PDFNumber ? o.asNumber() : undefined);
/** Bytes as a one-char-per-byte string, for finding ASCII markers (no TextDecoder: not every engine has latin1). */
const latin = (b: Uint8Array) => {
  let out = "";
  for (let i = 0; i < b.length; i += 0x8000) out += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000) as unknown as number[]);
  return out;
};

// ── Version ─────────────────────────────────────────────────────────────

export const PDF_VERSIONS: Record<string, string> = {
  "1.0": "1993, Acrobat 1",
  "1.1": "1994, Acrobat 2: passwords, links",
  "1.2": "1996, Acrobat 3: forms",
  "1.3": "2000, Acrobat 4: digital signatures, ICC colour",
  "1.4": "2001, Acrobat 5: transparency, 128-bit encryption, tagged PDF",
  "1.5": "2003, Acrobat 6: object and cross-reference streams (smaller files), layers",
  "1.6": "2004, Acrobat 7: AES encryption, 3D, OpenType fonts",
  "1.7": "2006, Acrobat 8: ISO 32000-1, the most common version",
  "2.0": "2017, ISO 32000-2: AES-256 only, deprecated features removed",
};

export interface VersionInfo {
  header: string;
  /** /Version in the catalog, which overrides a lower header version. */
  catalog: string | null;
  effective: string;
  about: string;
  linearized: boolean;
  /** Times the file was saved with changes appended (incremental updates). */
  revisions: number;
  xrefStreams: boolean;
  objectStreams: boolean;
  encryption: string | null;
  pdfA: string | null;
  pdfX: string | null;
  tagged: boolean;
  producer: string | null;
  creator: string | null;
  pages: number;
}

export async function pdfVersionInfo(bytes: Uint8Array): Promise<VersionInfo> {
  const head = latin(bytes.subarray(0, 2048));
  const header = /%PDF-(\d\.\d)/.exec(head)?.[1] ?? "unknown";
  const raw = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false, throwOnInvalidObject: false });
  const cat = raw.catalog;
  const catalog = nameOf(cat.lookup(PDFName.of("Version"))) ?? null;
  const effective = catalog && Number(catalog) > Number(header) ? catalog : header;
  const tail = latin(bytes.subarray(Math.max(0, bytes.length - 4 * 1024 * 1024)));
  const revisions = Math.max(1, (latin(bytes).match(/%%EOF/g) ?? []).length);
  let encryption: string | null = null;
  const enc = raw.context.trailerInfo.Encrypt;
  if (enc) {
    const d = raw.context.lookup(enc);
    if (d instanceof PDFDict) {
      const v = numOf(d.lookup(PDFName.of("V"))) ?? 0;
      const r = numOf(d.lookup(PDFName.of("R"))) ?? 0;
      const len = numOf(d.lookup(PDFName.of("Length"))) ?? 40;
      encryption = v >= 5 ? "AES-256" : v === 4 ? (r >= 4 && latin(bytes).includes("/AESV2") ? "AES-128" : "RC4 128-bit or AES-128") : v === 2 ? `RC4 ${len}-bit` : v === 1 ? "RC4 40-bit (weak)" : "Unknown";
    }
  }
  let xrefStreams = false, objectStreams = false;
  for (const [, obj] of raw.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFStream)) continue;
    const t = nameOf(obj.dict.lookup(PDFName.of("Type")));
    if (t === "XRef") xrefStreams = true;
    if (t === "ObjStm") objectStreams = true;
  }
  // pdf-lib unpacks object streams on load, so also look at the raw bytes.
  if (/\/Type\s*\/ObjStm/.test(tail) || /\/Type\s*\/ObjStm/.test(head)) objectStreams = true;
  if (/\/Type\s*\/XRef/.test(tail)) xrefStreams = true;
  const xmp = latin(bytes).match(/<x:xmpmeta[\s\S]*?<\/x:xmpmeta>/)?.[0] ?? "";
  const part = /pdfaid:part(?:="|>)(\d)/.exec(xmp)?.[1];
  const conf = /pdfaid:conformance(?:="|>)([A-Za-z])/.exec(xmp)?.[1];
  const pdfx = /pdfxid:GTS_PDFXVersion(?:="|>)([^"<]+)/.exec(xmp)?.[1] ?? /\/GTS_PDFXVersion\s*\(([^)]+)\)/.exec(latin(bytes))?.[1] ?? null;
  const mark = cat.lookup(PDFName.of("MarkInfo"));
  const tagged = mark instanceof PDFDict && String(mark.get(PDFName.of("Marked"))) === "true";
  let producer: string | null = null, creator: string | null = null, pages = 0;
  try {
    producer = raw.getProducer() ?? null;
    creator = raw.getCreator() ?? null;
    pages = raw.getPageCount();
  } catch {
    /* encrypted info */
  }
  return {
    header,
    catalog,
    effective,
    about: PDF_VERSIONS[effective] ?? "",
    linearized: /\/Linearized\s/.test(head),
    revisions,
    xrefStreams,
    objectStreams,
    encryption,
    pdfA: part ? `PDF/A-${part}${(conf ?? "").toLowerCase()}` : null,
    pdfX: pdfx,
    tagged,
    producer,
    creator,
    pages,
  };
}

// ── Size breakdown ──────────────────────────────────────────────────────

export type SizeKind = "images" | "fonts" | "content" | "attachments" | "forms" | "colour" | "metadata" | "other";

export const SIZE_LABEL: Record<SizeKind, string> = {
  images: "Images",
  fonts: "Embedded fonts",
  content: "Page content (text and drawings)",
  attachments: "Attached files",
  forms: "Reused graphics (form XObjects)",
  colour: "Colour profiles (ICC)",
  metadata: "Metadata (XMP)",
  other: "Other streams",
};

export interface ImageInfo {
  ref: string;
  width: number;
  height: number;
  bytes: number;
  filter: string;
  colorSpace: string;
  bits: number;
}

export interface SizeReport {
  fileBytes: number;
  byKind: { kind: SizeKind; bytes: number; count: number }[];
  /** File size not in streams: object syntax, cross-reference table, old revisions. */
  structure: number;
  images: ImageInfo[];
  fonts: { name: string; bytes: number }[];
  objects: number;
  pages: number;
}

const refKey = (r: PDFRef) => `${r.objectNumber} ${r.generationNumber}`;
const filterOf = (d: PDFDict) => {
  const f = d.lookup(PDFName.of("Filter"));
  if (f instanceof PDFName) return f.decodeText();
  if (f instanceof PDFArray) return f.asArray().map((x) => nameOf(x) ?? "?").join(" + ");
  return "None";
};
const colorSpaceName = (doc: PDFDocument, cs: PDFObject | undefined): string => {
  const v = cs instanceof PDFRef ? doc.context.lookup(cs) : cs;
  if (v instanceof PDFName) return v.decodeText();
  if (v instanceof PDFArray) {
    const first = nameOf(v.get(0)) ?? "?";
    if (first === "ICCBased") {
      const s = doc.context.lookup(v.get(1));
      const n = s instanceof PDFStream ? numOf(s.dict.lookup(PDFName.of("N"))) : undefined;
      return `ICCBased (${n === 4 ? "CMYK" : n === 1 ? "Gray" : "RGB"})`;
    }
    if (first === "Indexed") return `Indexed on ${colorSpaceName(doc, v.get(1))}`;
    if (first === "Separation") return `Separation (${nameOf(v.get(1)) ?? "spot"})`;
    return first;
  }
  return "—";
};

export async function pdfSizeReport(bytes: Uint8Array): Promise<SizeReport> {
  const doc = await loadPdf(bytes);
  const kindOf = new Map<string, SizeKind>();
  const fontNames = new Map<string, string>();
  // Mark the streams other objects point at as fonts, content, colour profiles.
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFDict)) continue;
    const type = nameOf(obj.lookup(PDFName.of("Type")));
    if (type === "FontDescriptor") {
      for (const k of ["FontFile", "FontFile2", "FontFile3"]) {
        const r = obj.get(PDFName.of(k));
        if (r instanceof PDFRef) {
          kindOf.set(refKey(r), "fonts");
          fontNames.set(refKey(r), (nameOf(obj.lookup(PDFName.of("FontName"))) ?? "unnamed").replace(/^[A-Z]{6}\+/, ""));
        }
      }
    }
    if (type === "Page") {
      const c = obj.get(PDFName.of("Contents"));
      const refs = c instanceof PDFRef ? [c] : c instanceof PDFArray ? c.asArray().filter((x): x is PDFRef => x instanceof PDFRef) : [];
      for (const r of refs) kindOf.set(refKey(r), "content");
      const arr = c instanceof PDFRef ? doc.context.lookup(c) : undefined;
      if (arr instanceof PDFArray) for (const x of arr.asArray()) if (x instanceof PDFRef) kindOf.set(refKey(x), "content");
    }
  }
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFArray) || nameOf(obj.get(0)) !== "ICCBased") continue;
    const r = obj.get(1);
    if (r instanceof PDFRef) kindOf.set(refKey(r), "colour");
  }
  const totals = new Map<SizeKind, { bytes: number; count: number }>();
  const images: ImageInfo[] = [];
  const fonts: { name: string; bytes: number }[] = [];
  let streamBytes = 0, objects = 0;
  for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
    objects++;
    if (!(obj instanceof PDFStream)) continue;
    const size = obj instanceof PDFRawStream ? obj.contents.length : obj.getContentsSize();
    const d = obj.dict;
    const type = nameOf(d.lookup(PDFName.of("Type")));
    const sub = nameOf(d.lookup(PDFName.of("Subtype")));
    let kind: SizeKind = kindOf.get(refKey(ref)) ?? "other";
    if (type === "XRef" || type === "ObjStm") continue;
    if (sub === "Image") kind = "images";
    else if (sub === "Form" && kind === "other") kind = "forms";
    else if (type === "EmbeddedFile") kind = "attachments";
    else if (type === "Metadata") kind = "metadata";
    streamBytes += size;
    const t = totals.get(kind) ?? { bytes: 0, count: 0 };
    t.bytes += size;
    t.count++;
    totals.set(kind, t);
    if (kind === "images")
      images.push({
        ref: refKey(ref),
        width: numOf(d.lookup(PDFName.of("Width"))) ?? 0,
        height: numOf(d.lookup(PDFName.of("Height"))) ?? 0,
        bytes: size,
        filter: filterOf(d),
        colorSpace: d.has(PDFName.of("ImageMask")) ? "Mask" : colorSpaceName(doc, d.get(PDFName.of("ColorSpace"))),
        bits: numOf(d.lookup(PDFName.of("BitsPerComponent"))) ?? 1,
      });
    if (kind === "fonts") fonts.push({ name: fontNames.get(refKey(ref)) ?? "unnamed", bytes: size });
  }
  const byKind = (Object.keys(SIZE_LABEL) as SizeKind[]).map((kind) => ({ kind, ...(totals.get(kind) ?? { bytes: 0, count: 0 }) })).filter((k) => k.count);
  return {
    fileBytes: bytes.length,
    byKind: byKind.sort((a, b) => b.bytes - a.bytes),
    structure: Math.max(0, bytes.length - streamBytes),
    images: images.sort((a, b) => b.bytes - a.bytes),
    fonts: fonts.sort((a, b) => b.bytes - a.bytes),
    objects,
    pages: doc.getPageCount(),
  };
}

// ── Structure ───────────────────────────────────────────────────────────

export interface StructureReport {
  objects: number;
  streams: number;
  types: [string, number][];
  annotations: [string, number][];
  outlines: number;
  pageLabels: boolean;
  tagged: boolean;
  structTree: boolean;
  language: string | null;
  openAction: string | null;
  pageLayout: string | null;
  pageMode: string | null;
  viewer: string[];
  javascript: boolean;
  layers: number;
  formFields: number;
  attachments: number;
  signatures: number;
}

export async function pdfStructureReport(bytes: Uint8Array): Promise<StructureReport> {
  const doc = await loadPdf(bytes);
  const cat = doc.catalog;
  const types = new Map<string, number>();
  const annotations = new Map<string, number>();
  let objects = 0, streams = 0, signatures = 0, attachments = 0;
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    objects++;
    const d = obj instanceof PDFStream ? obj.dict : obj instanceof PDFDict ? obj : null;
    if (obj instanceof PDFStream) streams++;
    if (!d) continue;
    const t = nameOf(d.lookup(PDFName.of("Type")));
    const s = nameOf(d.lookup(PDFName.of("Subtype")));
    const key = t ? (s && ["XObject", "Font", "Annot"].includes(t) ? `${t} / ${s}` : t) : s && obj instanceof PDFStream ? `Stream / ${s}` : null;
    if (key) types.set(key, (types.get(key) ?? 0) + 1);
    if (t === "Annot" || (s && d.has(PDFName.of("Rect")) && d.has(PDFName.of("Subtype")) && !t && ["Link", "Widget", "Text", "Highlight", "Popup", "FreeText", "Ink", "Stamp", "Square", "Circle", "Line"].includes(s))) annotations.set(s ?? "Unknown", (annotations.get(s ?? "Unknown") ?? 0) + 1);
    if (t === "Sig" || (s === "Widget" && nameOf(d.lookup(PDFName.of("FT"))) === "Sig")) signatures++;
    if (t === "Filespec" || t === "EmbeddedFile") attachments += t === "EmbeddedFile" ? 1 : 0;
  }
  let outlines = 0;
  const o = cat.lookup(PDFName.of("Outlines"));
  if (o instanceof PDFDict) {
    const walk = (node: PDFObject | undefined, depth = 0) => {
      let cur = node instanceof PDFRef ? doc.context.lookup(node) : node;
      let guard = 0;
      while (cur instanceof PDFDict && guard++ < 10000) {
        outlines++;
        if (depth < 20) walk(cur.get(PDFName.of("First")), depth + 1);
        const next = cur.get(PDFName.of("Next"));
        cur = next instanceof PDFRef ? doc.context.lookup(next) : undefined;
      }
    };
    walk(o.get(PDFName.of("First")));
  }
  const mark = cat.lookup(PDFName.of("MarkInfo"));
  const lang = cat.lookup(PDFName.of("Lang"));
  const vp = cat.lookup(PDFName.of("ViewerPreferences"));
  const ocp = cat.lookup(PDFName.of("OCProperties"));
  const ocgs = ocp instanceof PDFDict ? ocp.lookup(PDFName.of("OCGs")) : undefined;
  const oa = cat.get(PDFName.of("OpenAction"));
  let formFields = 0;
  try {
    formFields = doc.getForm().getFields().length;
  } catch {
    /* no form */
  }
  const text = latin(bytes);
  return {
    objects,
    streams,
    types: [...types.entries()].sort((a, b) => b[1] - a[1]),
    annotations: [...annotations.entries()].sort((a, b) => b[1] - a[1]),
    outlines,
    pageLabels: cat.has(PDFName.of("PageLabels")),
    tagged: mark instanceof PDFDict && String(mark.get(PDFName.of("Marked"))) === "true",
    structTree: cat.has(PDFName.of("StructTreeRoot")),
    language: lang ? String(lang).replace(/^\(|\)$/g, "") : null,
    openAction: oa ? (oa instanceof PDFArray ? "Opens at a set page" : "Runs an action when opened") : null,
    pageLayout: nameOf(cat.lookup(PDFName.of("PageLayout"))) ?? null,
    pageMode: nameOf(cat.lookup(PDFName.of("PageMode"))) ?? null,
    viewer: vp instanceof PDFDict ? vp.keys().map((k) => `${k.decodeText()}: ${String(vp.get(k))}`) : [],
    javascript: /\/JavaScript|\/JS\s*[(<]/.test(text),
    layers: ocgs instanceof PDFArray ? ocgs.size() : 0,
    formFields,
    attachments,
    signatures,
  };
}

// ── Page sizes ──────────────────────────────────────────────────────────

export const PAPER_SIZES: [string, number, number][] = [
  ["A0", 841, 1189], ["A1", 594, 841], ["A2", 420, 594], ["A3", 297, 420], ["A4", 210, 297], ["A5", 148, 210], ["A6", 105, 148],
  ["B4", 250, 353], ["B5", 176, 250], ["Letter", 215.9, 279.4], ["Legal", 215.9, 355.6], ["Tabloid", 279.4, 431.8], ["Executive", 184.2, 266.7],
  ["Government Legal (Foolscap)", 215.9, 330.2], ["ID-1 card", 85.6, 53.98],
];
const PT_MM = 25.4 / 72;

/** Paper name for a size in points (either orientation), within 2 mm. */
export function paperName(wPt: number, hPt: number): string | null {
  const w = wPt * PT_MM, h = hPt * PT_MM;
  const [a, b] = [Math.min(w, h), Math.max(w, h)];
  const hit = PAPER_SIZES.find(([, pw, ph]) => Math.abs(Math.min(pw, ph) - a) <= 2 && Math.abs(Math.max(pw, ph) - b) <= 2);
  return hit ? hit[0] : null;
}

export interface PageSize {
  page: number;
  /** As displayed (after rotation), in points. */
  width: number;
  height: number;
  rotation: number;
  paper: string | null;
  orientation: "Portrait" | "Landscape" | "Square";
  /** The media box differs from the visible crop box. */
  cropped: boolean;
}

export async function pdfPageSizes(bytes: Uint8Array): Promise<PageSize[]> {
  const doc = await loadPdf(bytes);
  return doc.getPages().map((p, i) => {
    const crop = p.getCropBox();
    const media = p.getMediaBox();
    const rotation = ((p.getRotation().angle % 360) + 360) % 360;
    const swap = rotation === 90 || rotation === 270;
    const width = Math.round((swap ? crop.height : crop.width) * 100) / 100;
    const height = Math.round((swap ? crop.width : crop.height) * 100) / 100;
    const cropped = Math.abs(crop.width - media.width) > 0.5 || Math.abs(crop.height - media.height) > 0.5;
    return { page: i + 1, width, height, rotation, paper: paperName(width, height), orientation: Math.abs(width - height) < 1 ? "Square" : width > height ? "Landscape" : "Portrait", cropped };
  });
}

/** Pages grouped by identical size. */
export function groupSizes(pages: PageSize[]) {
  const groups = new Map<string, { width: number; height: number; paper: string | null; orientation: string; pages: number[] }>();
  for (const p of pages) {
    const key = `${Math.round(p.width)}x${Math.round(p.height)}`;
    const g = groups.get(key) ?? { width: p.width, height: p.height, paper: p.paper, orientation: p.orientation, pages: [] };
    g.pages.push(p.page);
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => b.pages.length - a.pages.length);
}

/** "1-3, 5, 7-9" */
export function rangesLabel(nums: number[]): string {
  const out: string[] = [];
  for (let i = 0; i < nums.length; i++) {
    let j = i;
    while (j + 1 < nums.length && nums[j + 1] === nums[j] + 1) j++;
    out.push(j > i ? `${nums[i]}–${nums[j]}` : String(nums[i]));
    i = j;
  }
  return out.join(", ");
}

// ── Fonts ───────────────────────────────────────────────────────────────

export interface FontInfo {
  name: string;
  subset: boolean;
  type: string;
  embedded: boolean;
  encoding: string;
  pages: number[];
}

const STANDARD_14 = /^(Times|Helvetica|Courier|Symbol|ZapfDingbats)/;

function fontInfo(doc: PDFDocument, font: PDFDict): Omit<FontInfo, "pages"> {
  const sub = nameOf(font.lookup(PDFName.of("Subtype"))) ?? "Unknown";
  const base = nameOf(font.lookup(PDFName.of("BaseFont"))) ?? (sub === "Type3" ? "Type 3 font" : "unnamed");
  let desc = font.lookup(PDFName.of("FontDescriptor"));
  let type = sub;
  if (sub === "Type0") {
    const d = font.lookup(PDFName.of("DescendantFonts"));
    const first = d instanceof PDFArray ? doc.context.lookup(d.get(0)) : undefined;
    if (first instanceof PDFDict) {
      desc = first.lookup(PDFName.of("FontDescriptor"));
      type = `Type0 (${nameOf(first.lookup(PDFName.of("Subtype"))) === "CIDFontType2" ? "TrueType" : "CFF"} CID)`;
    }
  }
  let embedded = sub === "Type3";
  if (desc instanceof PDFDict) {
    if (desc.get(PDFName.of("FontFile2"))) {
      embedded = true;
      if (sub !== "Type0") type = "TrueType";
    } else if (desc.get(PDFName.of("FontFile3"))) {
      embedded = true;
      const s = desc.lookup(PDFName.of("FontFile3"));
      const st = s instanceof PDFStream ? nameOf(s.dict.lookup(PDFName.of("Subtype"))) : undefined;
      if (sub !== "Type0") type = st === "OpenType" ? "OpenType" : "Type 1 (CFF)";
    } else if (desc.get(PDFName.of("FontFile"))) {
      embedded = true;
      type = "Type 1";
    }
  }
  const encRaw = font.lookup(PDFName.of("Encoding"));
  const encoding = encRaw instanceof PDFName ? encRaw.decodeText() : encRaw instanceof PDFDict ? `Custom (${nameOf(encRaw.lookup(PDFName.of("BaseEncoding"))) ?? "differences"})` : sub === "Type3" ? "Custom" : "Built-in";
  return { name: base.replace(/^[A-Z]{6}\+/, ""), subset: /^[A-Z]{6}\+/.test(base), type, embedded, encoding };
}

/** Resources dict of a page or form XObject, following inheritance for pages. */
const resourcesOf = (d: PDFDict) => {
  let node: PDFDict | undefined = d;
  for (let k = 0; node && k < 32; k++) {
    const r = node.lookup(PDFName.of("Resources"));
    if (r instanceof PDFDict) return r;
    const parent: PDFObject | undefined = node.lookup(PDFName.of("Parent"));
    node = parent instanceof PDFDict ? parent : undefined;
  }
  return undefined;
};

/** Visit a page's resources and those of the forms it draws (to a few levels). */
function walkResources(doc: PDFDocument, res: PDFDict | undefined, visit: (res: PDFDict) => void, seen = new Set<PDFDict>(), depth = 0) {
  if (!res || seen.has(res) || depth > 6) return;
  seen.add(res);
  visit(res);
  const xo = res.lookup(PDFName.of("XObject"));
  if (!(xo instanceof PDFDict)) return;
  for (const k of xo.keys()) {
    const s = xo.lookup(k);
    if (s instanceof PDFStream && nameOf(s.dict.lookup(PDFName.of("Subtype"))) === "Form") walkResources(doc, resourcesOf(s.dict), visit, seen, depth + 1);
  }
}

export async function pdfFonts(bytes: Uint8Array): Promise<FontInfo[]> {
  const doc = await loadPdf(bytes);
  const found = new Map<PDFDict, FontInfo>();
  doc.getPages().forEach((p, i) => {
    walkResources(doc, resourcesOf(p.node), (res) => {
      const fonts = res.lookup(PDFName.of("Font"));
      if (!(fonts instanceof PDFDict)) return;
      for (const k of fonts.keys()) {
        const f = fonts.lookup(k);
        if (!(f instanceof PDFDict)) continue;
        const info = found.get(f) ?? { ...fontInfo(doc, f), pages: [] };
        if (!info.pages.includes(i + 1)) info.pages.push(i + 1);
        found.set(f, info);
      }
    });
  });
  // Merge entries for the same font name and type (subsets are often split per page).
  const merged = new Map<string, FontInfo>();
  for (const f of found.values()) {
    const key = `${f.name}|${f.type}|${f.embedded}`;
    const m = merged.get(key);
    if (m) m.pages = [...new Set([...m.pages, ...f.pages])].sort((a, b) => a - b);
    else merged.set(key, { ...f, pages: [...f.pages] });
  }
  return [...merged.values()].sort((a, b) => b.pages.length - a.pages.length || a.name.localeCompare(b.name));
}

export const isStandard14 = (name: string) => STANDARD_14.test(name);

// ── Colour spaces ───────────────────────────────────────────────────────

export interface ColourReport {
  /** Colour space → where it's used. */
  spaces: { name: string; family: "RGB" | "CMYK" | "Gray" | "Spot" | "Lab" | "Pattern" | "Other"; images: number; pages: number[] }[];
  /** Device colours set directly in page content (rg, k, g operators). */
  operators: { rgb: number; cmyk: number; gray: number };
  outputIntent: string | null;
  spotNames: string[];
}

const familyOf = (n: string): ColourReport["spaces"][number]["family"] =>
  /CMYK/.test(n) ? "CMYK" : /Gray|Grey/.test(n) ? "Gray" : /RGB|CalRGB/.test(n) ? "RGB" : /Separation|DeviceN/.test(n) ? "Spot" : /Lab/.test(n) ? "Lab" : /Pattern/.test(n) ? "Pattern" : "Other";

const DEVICE: Record<string, string> = { DeviceRGB: "DeviceRGB", DeviceCMYK: "DeviceCMYK", DeviceGray: "DeviceGray", RGB: "DeviceRGB", CMYK: "DeviceCMYK", G: "DeviceGray" };

export async function pdfColours(bytes: Uint8Array): Promise<ColourReport> {
  const doc = await loadPdf(bytes);
  const spaces = new Map<string, { images: number; pages: Set<number> }>();
  const spot = new Set<string>();
  const add = (name: string, page: number, image = false) => {
    const s = spaces.get(name) ?? { images: 0, pages: new Set<number>() };
    s.pages.add(page);
    if (image) s.images++;
    spaces.set(name, s);
  };
  const ops = { rgb: 0, cmyk: 0, gray: 0 };
  const seenImages = new Set<PDFStream>();
  doc.getPages().forEach((p, i) => {
    const page = i + 1;
    walkResources(doc, resourcesOf(p.node), (res) => {
      const cs = res.lookup(PDFName.of("ColorSpace"));
      if (cs instanceof PDFDict)
        for (const k of cs.keys()) {
          const v = cs.get(k);
          const n = colorSpaceName(doc, v);
          add(n, page);
          const arr = v instanceof PDFRef ? doc.context.lookup(v) : v;
          if (arr instanceof PDFArray && ["Separation", "DeviceN"].includes(nameOf(arr.get(0)) ?? "")) {
            const sn = arr.get(1);
            if (sn instanceof PDFName) spot.add(sn.decodeText());
            else if (sn instanceof PDFArray) sn.asArray().forEach((x) => x instanceof PDFName && spot.add(x.decodeText()));
          }
        }
      const xo = res.lookup(PDFName.of("XObject"));
      if (xo instanceof PDFDict)
        for (const k of xo.keys()) {
          const s = xo.lookup(k);
          if (!(s instanceof PDFStream) || nameOf(s.dict.lookup(PDFName.of("Subtype"))) !== "Image") continue;
          const n = s.dict.has(PDFName.of("ImageMask")) ? "Image mask (stencil)" : colorSpaceName(doc, s.dict.get(PDFName.of("ColorSpace")));
          add(n, page, !seenImages.has(s));
          seenImages.add(s);
        }
    });
    // Count colour operators in the page's own content (capped, for speed).
    try {
      const c = p.node.Contents();
      const list = c instanceof PDFArray ? c.asArray().map((x) => doc.context.lookup(x)) : c ? [c] : [];
      let budget = 4 * 1024 * 1024;
      for (const s of list) {
        if (!(s instanceof PDFRawStream) || budget <= 0) continue;
        const raw = latin(decodePDFRawStream(s).decode().subarray(0, budget));
        budget -= raw.length;
        const r = (raw.match(/(?:^|\s)(?:rg|RG)(?=\s|$)/g) ?? []).length;
        const k = (raw.match(/(?:^|\s)(?:k|K)(?=\s|$)/g) ?? []).length;
        const g = (raw.match(/(?:^|\s)(?:g|G)(?=\s|$)/g) ?? []).length;
        ops.rgb += r;
        ops.cmyk += k;
        ops.gray += g;
        if (r) add("DeviceRGB", page);
        if (k) add("DeviceCMYK", page);
        if (g) add("DeviceGray", page);
      }
    } catch {
      /* unreadable content */
    }
  });
  const oi = doc.catalog.lookup(PDFName.of("OutputIntents"));
  let outputIntent: string | null = null;
  if (oi instanceof PDFArray && oi.size()) {
    const first = doc.context.lookup(oi.get(0));
    if (first instanceof PDFDict) outputIntent = String(first.lookup(PDFName.of("OutputConditionIdentifier")) ?? first.lookup(PDFName.of("Info")) ?? "Present").replace(/^\(|\)$/g, "");
  }
  return {
    spaces: [...spaces.entries()].map(([name, s]) => ({ name: DEVICE[name] ?? name, family: familyOf(DEVICE[name] ?? name), images: s.images, pages: [...s.pages].sort((a, b) => a - b) })).sort((a, b) => b.pages.length - a.pages.length),
    operators: ops,
    outputIntent,
    spotNames: [...spot],
  };
}

// ── Words ───────────────────────────────────────────────────────────────

/** Words, characters and lines in extracted text. */
export function textCounts(text: string) {
  const words = text.match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}'’-]*/gu) ?? [];
  const chars = [...text.replace(/\s/g, "")].length;
  const sentences = text.split(/[.!?।]+(?:\s|$)/).filter((s) => /[\p{L}\p{N}]/u.test(s)).length;
  return { words: words.length, chars, charsWithSpaces: [...text].length, sentences, readingMinutes: Math.max(words.length ? 1 : 0, Math.round(words.length / 230)) };
}

/** Most used words of 4+ letters, skipping common English words. */
export function topWords(text: string, limit = 15): [string, number][] {
  const STOP = new Set("this that with from have will your they their there which would about been were what when into more than them then some these also other such only could should its it's".split(" "));
  const freq = new Map<string, number>();
  for (const w of text.toLowerCase().match(/[\p{L}][\p{L}\p{M}'’-]{3,}/gu) ?? []) if (!STOP.has(w)) freq.set(w, (freq.get(w) ?? 0) + 1);
  return [...freq.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, limit);
}

/**
 * Reads a font file's tables (TrueType / OpenType, TTC and WOFF): names,
 * glyph count, weight, variable axes, OpenType features and which characters
 * it covers. WOFF2 is detected but not unpacked (its tables are Brotli
 * compressed and transformed), so only the browser preview works for it.
 */

export type FontFormat = "TrueType" | "OpenType (CFF)" | "TrueType collection" | "WOFF" | "WOFF2" | "Unknown";

export interface Axis {
  tag: string;
  min: number;
  def: number;
  max: number;
  name: string;
}

export interface FontInfo {
  format: FontFormat;
  /** WOFF2 and unknown files: only the format is known. */
  parsed: boolean;
  names: Partial<Record<NameKey, string>>;
  glyphs?: number;
  unitsPerEm?: number;
  weight?: number;
  width?: number;
  italic?: boolean;
  /** OS/2 fsType embedding rule. */
  embedding?: string;
  axes: Axis[];
  features: string[];
  tables: string[];
  /** Code points the font maps to a glyph. */
  codepoints: number[];
  color: string[];
}

export type NameKey = "copyright" | "family" | "subfamily" | "uniqueId" | "fullName" | "version" | "postScript" | "trademark" | "manufacturer" | "designer" | "description" | "vendorUrl" | "designerUrl" | "license" | "licenseUrl" | "typoFamily" | "typoSubfamily";

const NAME_IDS: Record<number, NameKey> = { 0: "copyright", 1: "family", 2: "subfamily", 3: "uniqueId", 4: "fullName", 5: "version", 6: "postScript", 7: "trademark", 8: "manufacturer", 9: "designer", 10: "description", 11: "vendorUrl", 12: "designerUrl", 13: "license", 14: "licenseUrl", 16: "typoFamily", 17: "typoSubfamily" };

const tagAt = (v: DataView, o: number) => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3));

/** Inflates zlib data (WOFF tables). The browser uses DecompressionStream; tests pass node's zlib. */
export type Inflate = (data: Uint8Array) => Promise<Uint8Array>;

export const browserInflate: Inflate = async (data) => {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
};

/** Table tag → bytes, from a plain sfnt (optionally inside a collection) or a WOFF. */
async function tablesOf(bytes: Uint8Array, inflate: Inflate): Promise<{ format: FontFormat; tables: Map<string, DataView> } | { format: FontFormat; tables: null }> {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 12) return { format: "Unknown", tables: null };
  const sig = tagAt(v, 0);
  const tables = new Map<string, DataView>();
  if (sig === "wOF2") return { format: "WOFF2", tables: null };
  if (sig === "wOFF") {
    const n = v.getUint16(12);
    for (let i = 0; i < n; i++) {
      const e = 44 + i * 20;
      const tag = tagAt(v, e);
      const off = v.getUint32(e + 4);
      const comp = v.getUint32(e + 8);
      const orig = v.getUint32(e + 12);
      let data = bytes.subarray(off, off + comp);
      if (comp < orig) data = await inflate(data);
      tables.set(tag, new DataView(data.buffer, data.byteOffset, data.byteLength));
    }
    return { format: "WOFF", tables };
  }
  let base = 0;
  let format: FontFormat;
  if (sig === "ttcf") {
    base = v.getUint32(12);
    format = "TrueType collection";
  } else if (sig === "OTTO") format = "OpenType (CFF)";
  else if (sig === "true" || v.getUint32(0) === 0x00010000) format = "TrueType";
  else return { format: "Unknown", tables: null };
  const n = v.getUint16(base + 4);
  for (let i = 0; i < n; i++) {
    const e = base + 12 + i * 16;
    const off = v.getUint32(e + 8);
    const len = v.getUint32(e + 12);
    if (off + len > bytes.length) continue;
    tables.set(tagAt(v, e), new DataView(bytes.buffer, bytes.byteOffset + off, len));
  }
  return { format, tables };
}

function readNames(t: DataView): Partial<Record<NameKey, string>> {
  const count = t.getUint16(2);
  const strOff = t.getUint16(4);
  const best = new Map<NameKey, { score: number; text: string }>();
  for (let i = 0; i < count; i++) {
    const r = 6 + i * 12;
    if (r + 12 > t.byteLength) break;
    const platform = t.getUint16(r);
    const lang = t.getUint16(r + 4);
    const key = NAME_IDS[t.getUint16(r + 6)];
    if (!key) continue;
    const len = t.getUint16(r + 8);
    const off = strOff + t.getUint16(r + 10);
    if (off + len > t.byteLength) continue;
    let text = "";
    if (platform === 3 || platform === 0) for (let k = 0; k + 1 < len; k += 2) text += String.fromCharCode(t.getUint16(off + k));
    else if (platform === 1) for (let k = 0; k < len; k++) text += String.fromCharCode(t.getUint8(off + k));
    else continue;
    const score = (platform === 3 ? 4 : platform === 0 ? 2 : 1) + (lang === 0x409 || lang === 0 ? 2 : 0);
    const prev = best.get(key);
    if (!prev || score > prev.score) best.set(key, { score, text: text.trim() });
  }
  return Object.fromEntries([...best].map(([k, v]) => [k, v.text]));
}

function readCmap(t: DataView): number[] {
  const n = t.getUint16(2);
  let pick = -1;
  let rank = -1;
  for (let i = 0; i < n; i++) {
    const r = 4 + i * 8;
    const p = t.getUint16(r);
    const e = t.getUint16(r + 2);
    const off = t.getUint32(r + 4);
    if (off + 2 > t.byteLength) continue;
    const fmt = t.getUint16(off);
    const score = fmt === 12 ? 3 : fmt === 4 && (p === 3 || p === 0) && e !== 0 ? 2 : fmt === 4 ? 1 : -1;
    if (score > rank) {
      rank = score;
      pick = off;
    }
  }
  if (pick < 0) return [];
  const out: number[] = [];
  const fmt = t.getUint16(pick);
  if (fmt === 12) {
    const groups = t.getUint32(pick + 12);
    for (let g = 0; g < groups; g++) {
      const o = pick + 16 + g * 12;
      const start = t.getUint32(o);
      const end = Math.min(t.getUint32(o + 4), start + 65535);
      for (let c = start; c <= end && out.length < 200000; c++) out.push(c);
    }
  } else if (fmt === 4) {
    const segX2 = t.getUint16(pick + 6);
    const ends = pick + 14;
    const starts = ends + segX2 + 2;
    const deltas = starts + segX2;
    const ranges = deltas + segX2;
    for (let s = 0; s < segX2 / 2; s++) {
      const end = t.getUint16(ends + s * 2);
      const start = t.getUint16(starts + s * 2);
      const delta = t.getInt16(deltas + s * 2);
      const rangeOff = t.getUint16(ranges + s * 2);
      for (let c = start; c <= end && c !== 0xffff; c++) {
        let glyph: number;
        if (rangeOff === 0) glyph = (c + delta) & 0xffff;
        else {
          const at = ranges + s * 2 + rangeOff + (c - start) * 2;
          glyph = at + 1 < t.byteLength ? t.getUint16(at) : 0;
          if (glyph) glyph = (glyph + delta) & 0xffff;
        }
        if (glyph) out.push(c);
      }
    }
  }
  return out;
}

function readFeatures(t: DataView): string[] {
  const listOff = t.getUint16(6);
  if (!listOff || listOff + 2 > t.byteLength) return [];
  const n = t.getUint16(listOff);
  const tags = new Set<string>();
  for (let i = 0; i < n; i++) {
    const r = listOff + 2 + i * 6;
    if (r + 4 > t.byteLength) break;
    tags.add(tagAt(t, r));
  }
  return [...tags];
}

const fixed = (v: DataView, o: number) => Math.round((v.getInt32(o) / 65536) * 1000) / 1000;

function readAxes(t: DataView, names: (id: number) => string): Axis[] {
  const axesOff = t.getUint16(4);
  const count = t.getUint16(8);
  const size = t.getUint16(10);
  const out: Axis[] = [];
  for (let i = 0; i < count; i++) {
    const o = axesOff + i * size;
    if (o + 20 > t.byteLength) break;
    out.push({ tag: tagAt(t, o), min: fixed(t, o + 4), def: fixed(t, o + 8), max: fixed(t, o + 12), name: names(t.getUint16(o + 18)) });
  }
  return out;
}

/** Any name-table string by its numeric id (axis names live above 255). */
function nameById(t: DataView | undefined, id: number): string {
  if (!t) return "";
  const count = t.getUint16(2);
  const strOff = t.getUint16(4);
  for (let i = 0; i < count; i++) {
    const r = 6 + i * 12;
    if (t.getUint16(r + 6) !== id || t.getUint16(r) !== 3) continue;
    const len = t.getUint16(r + 8);
    const off = strOff + t.getUint16(r + 10);
    let s = "";
    for (let k = 0; k + 1 < len; k += 2) s += String.fromCharCode(t.getUint16(off + k));
    return s;
  }
  return "";
}

const EMBEDDING: Record<number, string> = { 0: "Installable: can be embedded and installed", 2: "Restricted: may not be embedded without permission", 4: "Preview and print: embedded read-only", 8: "Editable: embedded for editing" };

export const AXIS_LABELS: Record<string, string> = { wght: "Weight", wdth: "Width", ital: "Italic", slnt: "Slant", opsz: "Optical size", GRAD: "Grade" };

export async function readFont(bytes: Uint8Array, inflate: Inflate = browserInflate): Promise<FontInfo> {
  const { format, tables } = await tablesOf(bytes, inflate);
  const empty: FontInfo = { format, parsed: false, names: {}, axes: [], features: [], tables: [], codepoints: [], color: [] };
  if (!tables) return empty;
  const name = tables.get("name");
  const names = name ? readNames(name) : {};
  const info: FontInfo = { ...empty, parsed: true, names, tables: [...tables.keys()].sort() };
  if (format !== "WOFF" && format !== "TrueType collection") info.format = tables.has("CFF ") || tables.has("CFF2") ? "OpenType (CFF)" : "TrueType";
  if (format === "WOFF") info.format = "WOFF";
  const maxp = tables.get("maxp");
  if (maxp && maxp.byteLength >= 6) info.glyphs = maxp.getUint16(4);
  const head = tables.get("head");
  if (head && head.byteLength >= 20) info.unitsPerEm = head.getUint16(18);
  const os2 = tables.get("OS/2");
  if (os2 && os2.byteLength >= 10) {
    info.weight = os2.getUint16(4);
    info.width = os2.getUint16(6);
    const fs = os2.getUint16(8) & 0x000f;
    info.embedding = EMBEDDING[fs & 8 ? 8 : fs & 4 ? 4 : fs & 2 ? 2 : 0];
    if (os2.byteLength >= 64) info.italic = (os2.getUint16(62) & 1) === 1;
  }
  const fvar = tables.get("fvar");
  if (fvar) info.axes = readAxes(fvar, (id) => nameById(name, id));
  const feats = new Set<string>();
  for (const tag of ["GSUB", "GPOS"]) {
    const t = tables.get(tag);
    if (t && t.byteLength >= 10) for (const f of readFeatures(t)) feats.add(f);
  }
  info.features = [...feats].sort();
  const cmap = tables.get("cmap");
  if (cmap) info.codepoints = readCmap(cmap);
  info.color = ["COLR", "CPAL", "SVG ", "sbix", "CBDT"].filter((t) => tables.has(t)).map((t) => t.trim());
  return info;
}

/** What scripts a font covers, judged from its characters. */
export function coverage(codepoints: number[]): { label: string; have: number; of: number }[] {
  const set = new Set(codepoints);
  const blocks: [string, number, number][] = [
    ["Basic Latin", 0x20, 0x7e],
    ["Latin-1 (Western European)", 0xa0, 0xff],
    ["Latin Extended-A", 0x100, 0x17f],
    ["Greek", 0x370, 0x3ff],
    ["Cyrillic", 0x400, 0x4ff],
    ["Devanagari (Hindi, Marathi)", 0x900, 0x97f],
    ["Bengali", 0x980, 0x9ff],
    ["Tamil", 0xb80, 0xbff],
    ["Arabic", 0x600, 0x6ff],
    ["Hebrew", 0x590, 0x5ff],
    ["Thai", 0xe00, 0xe7f],
    ["CJK ideographs", 0x4e00, 0x9fff],
  ];
  return blocks.map(([label, a, b]) => {
    let have = 0;
    for (let c = a; c <= b; c++) if (set.has(c)) have++;
    return { label, have, of: b - a + 1 };
  });
}

export const FEATURE_NAMES: Record<string, string> = {
  liga: "Standard ligatures", dlig: "Discretionary ligatures", kern: "Kerning", smcp: "Small caps", c2sc: "Caps to small caps", tnum: "Tabular figures", pnum: "Proportional figures", onum: "Old-style figures", lnum: "Lining figures", frac: "Fractions", sups: "Superscript", subs: "Subscript", ordn: "Ordinals", zero: "Slashed zero", case: "Case-sensitive forms", calt: "Contextual alternates", swsh: "Swashes", salt: "Stylistic alternates", ss01: "Stylistic set 1", ss02: "Stylistic set 2", ss03: "Stylistic set 3", ss04: "Stylistic set 4", ss05: "Stylistic set 5", locl: "Localised forms", mark: "Mark positioning", mkmk: "Mark to mark", ccmp: "Glyph composition",
};

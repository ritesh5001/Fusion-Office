/**
 * Remove metadata from JPEG, PNG and WebP files by dropping the blocks that
 * carry it. The picture data is copied byte for byte, so quality never
 * changes and the file usually gets a little smaller. Pure (no DOM): tested
 * in Node.
 *
 * Kept on purpose: the colour profile (ICC), which changes how colours look,
 * and the JPEG orientation, rewritten as a tiny EXIF block holding only that
 * one value so phone photos don't turn sideways.
 */

export type StripFormat = "jpeg" | "png" | "webp";

export interface StripResult {
  bytes: Uint8Array;
  format: StripFormat;
  /** Human-readable names of what was removed, e.g. "EXIF (camera, date, GPS)". */
  removed: string[];
  /** EXIF orientation that was kept (1 = upright), JPEG only. */
  orientation?: number;
}

export function sniffFormat(b: Uint8Array): StripFormat | null {
  if (b[0] === 0xff && b[1] === 0xd8) return "jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "png";
  if (b.length > 12 && str(b, 0, 4) === "RIFF" && str(b, 8, 4) === "WEBP") return "webp";
  return null;
}

const str = (b: Uint8Array, at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n));

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** Strip a file; null when the format isn't one of JPEG, PNG or WebP. */
export function stripMetadata(bytes: Uint8Array): StripResult | null {
  const format = sniffFormat(bytes);
  if (format === "jpeg") return stripJpeg(bytes);
  if (format === "png") return stripPng(bytes);
  if (format === "webp") return stripWebp(bytes);
  return null;
}

// ─── JPEG ───────────────────────────────────────────────────────────

/** The orientation tag (0x0112) from an EXIF APP1 body ("Exif\0\0" + TIFF), or 1. */
export function exifOrientation(app1: Uint8Array): number {
  if (str(app1, 0, 4) !== "Exif" || app1.length < 14) return 1;
  const t = app1.subarray(6);
  const le = t[0] === 0x49;
  const u16 = (o: number) => (le ? t[o] | (t[o + 1] << 8) : (t[o] << 8) | t[o + 1]);
  const u32 = (o: number) => (le ? (t[o] | (t[o + 1] << 8) | (t[o + 2] << 16)) + t[o + 3] * 0x1000000 : t[o] * 0x1000000 + ((t[o + 1] << 16) | (t[o + 2] << 8) | t[o + 3]));
  const ifd = u32(4);
  if (ifd + 2 > t.length) return 1;
  const n = u16(ifd);
  for (let k = 0; k < n; k++) {
    const e = ifd + 2 + k * 12;
    if (e + 12 > t.length) break;
    if (u16(e) === 0x0112) {
      const v = u16(e + 8);
      return v >= 1 && v <= 8 ? v : 1;
    }
  }
  return 1;
}

/** A minimal APP1 segment holding only the orientation (big-endian TIFF, one IFD entry). */
export function orientationApp1(orientation: number): Uint8Array {
  const body = [
    0x45, 0x78, 0x69, 0x66, 0, 0, // "Exif\0\0"
    0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, // TIFF header, IFD at 8
    0, 1, // one entry
    0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, orientation, 0, 0, // Orientation SHORT ×1
    0, 0, 0, 0, // no next IFD
  ];
  const len = body.length + 2;
  return new Uint8Array([0xff, 0xe1, len >> 8, len & 255, ...body]);
}

function stripJpeg(b: Uint8Array): StripResult {
  const parts: Uint8Array[] = [b.subarray(0, 2)];
  const removed = new Set<string>();
  let orientation = 1;
  let i = 2;
  let insertAt = 1; // after SOI and JFIF/Adobe markers
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) break;
    const marker = b[i + 1];
    if (marker === 0xff) {
      i++;
      continue;
    }
    // Start of scan: the rest is image data (and the end marker), copied as is.
    if (marker === 0xda || marker === 0xd9) {
      parts.push(b.subarray(i));
      i = b.length;
      break;
    }
    const len = (b[i + 2] << 8) | b[i + 3];
    const seg = b.subarray(i, i + 2 + len);
    const body = seg.subarray(4);
    let drop: string | null = null;
    if (marker === 0xe1) {
      if (str(body, 0, 4) === "Exif") {
        orientation = exifOrientation(body);
        drop = "EXIF (camera, date, GPS)";
      } else if (str(body, 0, 28).startsWith("http://ns.adobe.com/xap")) drop = "XMP (editing history, rights)";
      else drop = "Other APP1 data";
    } else if (marker === 0xed) drop = "IPTC / Photoshop (captions, keywords, author)";
    else if (marker === 0xfe) drop = "Comments";
    else if (marker === 0xe2 && str(body, 0, 11) === "ICC_PROFILE") drop = null;
    else if (marker >= 0xe1 && marker <= 0xef && marker !== 0xee) drop = `APP${marker - 0xe0} data (maker notes, thumbnails)`;
    if (drop) removed.add(drop);
    else {
      parts.push(seg);
      if (marker === 0xe0 || marker === 0xee) insertAt = parts.length;
    }
    i += 2 + len;
  }
  if (i < b.length) parts.push(b.subarray(i));
  if (orientation !== 1) parts.splice(insertAt, 0, orientationApp1(orientation));
  return { bytes: concat(parts), format: "jpeg", removed: [...removed], orientation };
}

// ─── PNG ────────────────────────────────────────────────────────────

const PNG_META: Record<string, string> = {
  tEXt: "Text notes (author, software, comments)",
  zTXt: "Text notes (author, software, comments)",
  iTXt: "Text notes and XMP",
  eXIf: "EXIF (camera, date, GPS)",
  tIME: "Last-modified time",
};

function stripPng(b: Uint8Array): StripResult {
  const parts: Uint8Array[] = [b.subarray(0, 8)];
  const removed = new Set<string>();
  let i = 8;
  while (i + 12 <= b.length) {
    const len = ((b[i] << 24) >>> 0) + ((b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]);
    const type = str(b, i + 4, 4);
    const end = i + 12 + len;
    if (PNG_META[type]) removed.add(PNG_META[type]);
    else parts.push(b.subarray(i, end));
    i = end;
    if (type === "IEND") break;
  }
  return { bytes: concat(parts), format: "png", removed: [...removed] };
}

// ─── WebP ───────────────────────────────────────────────────────────

function stripWebp(b: Uint8Array): StripResult {
  const removed = new Set<string>();
  const chunks: Uint8Array[] = [];
  let i = 12;
  while (i + 8 <= b.length) {
    const type = str(b, i, 4);
    const len = b[i + 4] | (b[i + 5] << 8) | (b[i + 6] << 16) | (b[i + 7] << 24);
    const end = i + 8 + len + (len & 1);
    const chunk = b.slice(i, Math.min(end, b.length));
    if (type === "EXIF") removed.add("EXIF (camera, date, GPS)");
    else if (type === "XMP ") removed.add("XMP (editing history, rights)");
    else {
      // Clear the "has EXIF" (0x08) and "has XMP" (0x04) flags in the extended header.
      if (type === "VP8X") chunk[8] &= ~0x0c;
      chunks.push(chunk);
    }
    i = end;
  }
  const size = 4 + chunks.reduce((n, c) => n + c.length, 0);
  const header = new Uint8Array(12);
  header.set(b.subarray(0, 12));
  header[4] = size & 255;
  header[5] = (size >> 8) & 255;
  header[6] = (size >> 16) & 255;
  header[7] = (size >>> 24) & 255;
  return { bytes: concat([header, ...chunks]), format: "webp", removed: [...removed] };
}

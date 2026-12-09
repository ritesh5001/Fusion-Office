"use client";

/** Photo metadata (EXIF, GPS, XMP, IPTC), read on the device with exifr, and image dimensions. */
import Link from "next/link";
import { MapPin } from "lucide-react";
import type { ToolDef } from "@/lib/tools/registry";
import { InspectorShell, type Report } from "../shells/InspectorShell";

type Tags = Record<string, unknown>;

const ACCEPT = "image/jpeg,image/png,image/webp,image/tiff,image/heic,image/heif,image/avif,.jpg,.jpeg,.png,.webp,.tif,.tiff,.heic,.heif,.avif";

/** A readable value: dates in Indian format, exposure as a fraction, bytes as a count. */
function show(key: string, v: unknown): string | null {
  if (v == null || v === "") return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "medium" });
  if (v instanceof Uint8Array || v instanceof ArrayBuffer) return `${v.byteLength.toLocaleString("en-IN")} bytes of data`;
  if (typeof v === "number") {
    if (key === "ExposureTime") return v >= 1 ? `${v} s` : `1/${Math.round(1 / v)} s`;
    if (key === "FNumber") return `f/${v}`;
    if (key === "FocalLength" || key === "FocalLengthIn35mmFormat") return `${Math.round(v * 10) / 10} mm`;
    if (key === "GPSAltitude") return `${Math.round(v)} m`;
    return String(Math.round(v * 1e6) / 1e6);
  }
  if (Array.isArray(v)) return v.length > 12 ? `${v.length} values` : v.map((x) => show(key, x) ?? "").join(", ");
  if (typeof v === "object") {
    const s = JSON.stringify(v);
    return s.length > 200 ? `${s.slice(0, 200)}…` : s;
  }
  return String(v).replace(/\0+$/, "").trim() || null;
}

const LABELS: Record<string, string> = {
  Make: "Make",
  Model: "Model",
  LensMake: "Lens make",
  LensModel: "Lens",
  BodySerialNumber: "Camera serial number",
  SerialNumber: "Serial number",
  LensSerialNumber: "Lens serial number",
  DateTimeOriginal: "Taken",
  OffsetTimeOriginal: "Time zone",
  CreateDate: "Digitised",
  ModifyDate: "Last changed",
  ExposureTime: "Shutter speed",
  FNumber: "Aperture",
  ISO: "ISO",
  FocalLength: "Focal length",
  FocalLengthIn35mmFormat: "35 mm equivalent",
  Flash: "Flash",
  ExposureProgram: "Exposure program",
  MeteringMode: "Metering",
  WhiteBalance: "White balance",
  ExposureCompensation: "Exposure compensation",
  latitude: "Latitude",
  longitude: "Longitude",
  GPSAltitude: "Altitude",
  GPSImgDirection: "Facing (degrees)",
  GPSDateStamp: "GPS date",
  ExifImageWidth: "Width (px)",
  ExifImageHeight: "Height (px)",
  ImageWidth: "Width (px)",
  ImageHeight: "Height (px)",
  Orientation: "Orientation",
  ColorSpace: "Colour space",
  XResolution: "Resolution (dpi)",
  Artist: "Artist",
  Copyright: "Copyright",
  OwnerName: "Owner",
  CameraOwnerName: "Camera owner",
  XPAuthor: "Author",
  creator: "Creator",
  rights: "Rights",
  Software: "Software",
  CreatorTool: "Edited with",
  ImageDescription: "Description",
  UserComment: "Comment",
};

const GROUPS: [string, string[]][] = [
  ["Camera", ["Make", "Model", "LensMake", "LensModel", "BodySerialNumber", "SerialNumber", "LensSerialNumber"]],
  ["When and how it was taken", ["DateTimeOriginal", "OffsetTimeOriginal", "ExposureTime", "FNumber", "ISO", "FocalLength", "FocalLengthIn35mmFormat", "Flash", "ExposureProgram", "MeteringMode", "WhiteBalance", "ExposureCompensation"]],
  ["Location", ["latitude", "longitude", "GPSAltitude", "GPSImgDirection", "GPSDateStamp"]],
  ["Image", ["ExifImageWidth", "ExifImageHeight", "ImageWidth", "ImageHeight", "Orientation", "ColorSpace", "XResolution"]],
  ["People and rights", ["Artist", "Copyright", "OwnerName", "CameraOwnerName", "XPAuthor", "creator", "rights", "ImageDescription", "UserComment"]],
  ["Editing", ["Software", "CreatorTool", "CreateDate", "ModifyDate"]],
];

const PERSONAL = ["Artist", "OwnerName", "CameraOwnerName", "XPAuthor", "creator", "BodySerialNumber", "SerialNumber", "LensSerialNumber"];

async function inspectPhoto(file: File): Promise<Report> {
  const { default: exifr } = await import("exifr");
  let tags: Tags | undefined;
  try {
    tags = (await exifr.parse(file, { tiff: true, exif: true, gps: true, xmp: true, iptc: true, icc: false, interop: false, ifd1: false, makerNote: false, userComment: true, translateValues: true, reviveValues: true, mergeOutput: true })) as Tags | undefined;
  } catch {
    throw new Error("This file couldn't be read as a photo. It may be damaged, or not an image.");
  }
  const t: Tags = tags ?? {};
  const previewUrl = /^image\/(jpeg|png|webp|gif|avif)$/.test(file.type) ? URL.createObjectURL(file) : undefined;

  const used = new Set<string>();
  const sections = GROUPS.map(([title, keys]) => ({
    title,
    rows: keys.flatMap((k): [string, string][] => {
      const v = show(k, t[k]);
      if (v == null) return [];
      used.add(k);
      return [[LABELS[k] ?? k, v]];
    }),
  }));
  const rest = Object.keys(t)
    .filter((k) => !used.has(k))
    .sort()
    .flatMap((k): [string, string][] => {
      const v = show(k, t[k]);
      return v == null ? [] : [[k, v]];
    });

  const lat = typeof t.latitude === "number" ? t.latitude : null;
  const lon = typeof t.longitude === "number" ? t.longitude : null;
  const alerts: NonNullable<Report["alerts"]> = [];
  if (lat != null && lon != null) {
    alerts.push({
      tone: "warn",
      text: (
        <>
          <strong>This photo shows where it was taken:</strong> {lat.toFixed(5)}, {lon.toFixed(5)}. Anyone you send the original file to can see this location.
        </>
      ),
    });
  }
  const personal = PERSONAL.filter((k) => show(k, t[k]));
  if (personal.length) alerts.push({ tone: "info", text: <>It also names a person or a device: {personal.map((k) => LABELS[k]).join(", ").toLowerCase()}.</> });
  if (!Object.keys(t).length) alerts.push({ tone: "ok", text: "No EXIF, GPS or other metadata found in this file. Many apps (WhatsApp, Instagram, screenshots) remove it." });

  return {
    previewUrl,
    alerts,
    actions: Object.keys(t).length ? (
      <>
        <Link href="/tools/remove-metadata" className="btn btn-secondary btn-sm">
          Save a copy without metadata
        </Link>
        {lat != null && lon != null && (
          <a href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=16/${lat}/${lon}`} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">
            <MapPin className="h-3.5 w-3.5" aria-hidden="true" /> Show on a map (opens OpenStreetMap)
          </a>
        )}
      </>
    ) : undefined,
    sections: [...sections, { title: "Every field in the file", rows: rest, mono: true, collapsed: true }],
  };
}

// ─── Dimensions ─────────────────────────────────────────────────────

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

/** A familiar name for common aspect ratios. */
const RATIO_NAMES: [number, string][] = [
  [1, "1:1 square"], [4 / 3, "4:3"], [3 / 2, "3:2"], [16 / 9, "16:9 widescreen"], [16 / 10, "16:10"], [21 / 9, "21:9 ultrawide"], [5 / 4, "5:4"], [4 / 5, "4:5 portrait"], [2 / 3, "2:3"], [3 / 4, "3:4"], [9 / 16, "9:16 vertical"], [1.91, "1.91:1 link preview"],
];

export function aspect(w: number, h: number): { exact: string; named: string | null; decimal: string } {
  const g = gcd(w, h) || 1;
  const r = w / h;
  const hit = RATIO_NAMES.find(([v]) => Math.abs(v - r) / v < 0.01);
  return { exact: `${w / g}:${h / g}`, named: hit ? hit[1] : null, decimal: r.toFixed(3).replace(/\.?0+$/, "") };
}

async function inspectDimensions(file: File): Promise<Report> {
  const [{ toToolFile, formatBytes }, { decodeImage }] = await Promise.all([import("@/lib/tools/files"), import("@/lib/image/canvas")]);
  const tf = await toToolFile(file);
  let img;
  try {
    img = await decodeImage(tf);
  } catch {
    throw new Error("This file couldn't be opened as an image.");
  }
  const { width: w, height: h } = img;
  // Does it use transparency? Sample a small copy.
  let alpha = false;
  try {
    const k = Math.min(1, 256 / Math.max(w, h));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w * k));
    c.height = Math.max(1, Math.round(h * k));
    const ctx = c.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(img.source, 0, 0, c.width, c.height);
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    for (let i = 3; i < d.length; i += 4) if (d[i] < 250) { alpha = true; break; }
  } catch {
    /* optional */
  }
  img.close();
  let dpi: number | null = null;
  try {
    const { default: exifr } = await import("exifr");
    const t = (await exifr.parse(file, { tiff: true, exif: false, gps: false, xmp: false, iptc: false, jfif: true, ihdr: true })) as Record<string, unknown> | undefined;
    const x = Number(t?.XResolution ?? t?.Xdensity);
    if (x > 0 && x < 10000) dpi = Math.round(x);
  } catch {
    /* no metadata */
  }
  const a = aspect(w, h);
  const mp = (w * h) / 1e6;
  const cm = (px: number, d: number) => `${((px / d) * 2.54).toFixed(1)} cm`;
  const inch = (px: number, d: number) => `${(px / d).toFixed(2)} in`;
  const print = [300, 150, 72].map((d): [string, string] => [`At ${d} dpi${d === 300 ? " (photo quality)" : d === 150 ? " (posters)" : " (screens)"}`, `${cm(w, d)} × ${cm(h, d)} (${inch(w, d)} × ${inch(h, d)})`]);
  const previewUrl = /^image\/(jpeg|png|webp|gif|avif|svg\+xml|bmp)$/.test(file.type) ? URL.createObjectURL(file) : undefined;
  const orientation = w === h ? "Square" : w > h ? "Landscape (wider than tall)" : "Portrait (taller than wide)";
  return {
    previewUrl,
    alerts: [{ tone: "info", text: <><strong>{w.toLocaleString("en-IN")} × {h.toLocaleString("en-IN")} pixels</strong>, {mp >= 0.1 ? `${mp.toFixed(1)} megapixels` : `${(w * h).toLocaleString("en-IN")} pixels`}, aspect ratio {a.named ?? a.exact}.</> }],
    sections: [
      {
        title: "Size",
        rows: [
          ["Width", `${w.toLocaleString("en-IN")} px`],
          ["Height", `${h.toLocaleString("en-IN")} px`],
          ["Aspect ratio", `${a.exact}${a.named && a.named !== a.exact ? ` (${a.named})` : ""} · ${a.decimal}`],
          ["Megapixels", mp.toFixed(2)],
          ["Orientation", orientation],
        ],
      },
      { title: "Print size", rows: print },
      {
        title: "File",
        rows: [
          ["Type", file.type || file.name.split(".").pop()?.toUpperCase() || "Unknown"],
          ["File size", formatBytes(file.size)],
          ["Bytes per pixel", (file.size / (w * h)).toFixed(2)],
          ["Transparency", alpha ? "Yes, has see-through areas" : "No"],
          ["Resolution in the file", dpi ? `${dpi} dpi` : "Not recorded (only matters for printing)"],
        ],
      },
    ],
    actions: (
      <>
        <Link href="/tools/resize-image" className="btn btn-secondary btn-sm">
          Resize this image
        </Link>
        <Link href="/tools/batch-crop" className="btn btn-ghost btn-sm">
          Crop to a ratio
        </Link>
      </>
    ),
  };
}

export default function ExifTools({ tool }: { tool: ToolDef }) {
  if (tool.slug === "image-dimensions") return <InspectorShell accept={`${ACCEPT},image/gif,image/svg+xml,image/bmp,.gif,.svg,.bmp`} label="Choose an image" inspect={inspectDimensions} />;
  if (tool.slug !== "exif-viewer" && tool.slug !== "image-metadata") return null;
  return <InspectorShell accept={ACCEPT} label="Choose a photo" inspect={inspectPhoto} />;
}

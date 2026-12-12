import { PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { fetch } from "expo/fetch";
import { File } from "expo-file-system";
import { guessMime, readBytes, stem, type PickedFile } from "./files";
import { API_URL } from "./tools";
import { RESIZE_DEFAULTS, resizeOne, resizeProblem } from "./resize";
import { FILE_EXT, decryptFile, encryptFile, VaultError } from "./vault";
import { hasNativeMedia, transformVideo, videoInfo, type VideoOptions } from "../../modules/fo-media";
import { dimensionsReport, fontsReport, versionReport, type PlainReport } from "@shared/processors/pdfReports";

/**
 * Tools that run natively in the app. Device tools never upload anything;
 * server tools call the same conversion API as the website. Every other tool
 * opens the website's version inside the app (see app/web.tsx).
 */
/** A result: bytes in memory, or (for big files such as videos) a file already on disk, moved into the outputs. */
export type Output = { name: string; mimeType: string } & ({ bytes: Uint8Array; uri?: undefined } | { uri: string; bytes?: undefined });

export type Choice<V extends string | number> = { value: V; label: string; hint?: string };
export type OptionDef =
  | { key: string; label: string; kind: "choice"; choices: Choice<string | number>[] }
  | { key: string; label: string; kind: "text"; placeholder: string; secure?: boolean };

export type Progress = (fraction: number) => void;

export interface NativeTool {
  slug: string;
  /** Status line while running, e.g. "Merging PDFs". */
  verb: string;
  runs: "device" | "server";
  minFiles?: number;
  /** What the picker should offer. */
  pick: "pdf" | "image" | "video" | "document";
  options: OptionDef[];
  /** A tool with richer settings than `options` draws its own panel (see ToolRunnerScreen). */
  panel?: "resize";
  defaults: Record<string, string | number>;
  /** Why the current options can't run yet, shown on the button; null when ready. */
  validate?: (options: Record<string, string | number>) => string | null;
  /** Makes files. Tools that answer a question about a file use `inspect` instead. */
  run?: (files: PickedFile[], options: Record<string, string | number>, progress: Progress) => Promise<Output[]>;
  /** A report about the file (page sizes, fonts…), shown in the app; nothing is saved. */
  inspect?: (files: PickedFile[]) => Promise<PlainReport>;
  /** Which files the tool takes, when its registry entry has no accept list. */
  fits?: (file: PickedFile) => boolean;
  /** Label for the files it takes, e.g. "any file". */
  takes?: { what: string; formats: string };
}

const PDF = "application/pdf";
const load = async (f: PickedFile) => PDFDocument.load(await readBytes(f.uri), { ignoreEncryption: true });

/** Any picked photo (HEIC, WebP, PNG…) as JPEG bytes pdf-lib can embed, plus its size. */
async function asJpeg(f: PickedFile, maxSide?: number, quality = 0.92) {
  const ctx = ImageManipulator.manipulate(f.uri);
  let img = await ctx.renderAsync();
  if (maxSide && Math.max(img.width, img.height) > maxSide) {
    ctx.resize(img.width >= img.height ? { width: maxSide } : { height: maxSide });
    img = await ctx.renderAsync();
  }
  const saved = await img.saveAsync({ format: SaveFormat.JPEG, compress: quality });
  return { bytes: await new File(saved.uri).bytes(), width: saved.width, height: saved.height };
}

async function eachFile(files: PickedFile[], progress: Progress, fn: (f: PickedFile) => Promise<Output>) {
  const out: Output[] = [];
  for (const [i, f] of files.entries()) {
    progress(i / files.length);
    out.push(await fn(f));
  }
  return out;
}

export const NATIVE: Record<string, NativeTool> = {
  "merge-pdf": {
    slug: "merge-pdf",
    verb: "Merging PDFs",
    runs: "device",
    minFiles: 2,
    pick: "pdf",
    options: [],
    defaults: {},
    run: async (files, _o, progress) => {
      const out = await PDFDocument.create();
      for (const [i, f] of files.entries()) {
        progress(i / files.length);
        const src = await load(f);
        (await out.copyPages(src, src.getPageIndices())).forEach((p) => out.addPage(p));
      }
      return [{ name: "merged.pdf", bytes: await out.save(), mimeType: PDF }];
    },
  },

  "split-pdf": {
    slug: "split-pdf",
    verb: "Splitting PDF",
    runs: "device",
    pick: "pdf",
    options: [{ key: "every", label: "Pages per file", kind: "choice", choices: [{ value: 1, label: "1" }, { value: 2, label: "2" }, { value: 5, label: "5" }, { value: 10, label: "10" }] }],
    defaults: { every: 1 },
    run: async ([f], o, progress) => {
      const src = await load(f);
      const total = src.getPageCount();
      const every = Number(o.every) || 1;
      const out: Output[] = [];
      for (let start = 0; start < total; start += every) {
        progress(start / total);
        const doc = await PDFDocument.create();
        const idx = Array.from({ length: Math.min(every, total - start) }, (_, k) => start + k);
        (await doc.copyPages(src, idx)).forEach((p) => doc.addPage(p));
        const label = idx.length === 1 ? `${start + 1}` : `${start + 1}-${start + idx.length}`;
        out.push({ name: `${stem(f.name)}-pages-${label}.pdf`, bytes: await doc.save(), mimeType: PDF });
      }
      return out;
    },
  },

  "rotate-pdf": {
    slug: "rotate-pdf",
    verb: "Rotating pages",
    runs: "device",
    pick: "pdf",
    options: [{ key: "angle", label: "Rotate", kind: "choice", choices: [{ value: 90, label: "90° right" }, { value: 180, label: "180°" }, { value: 270, label: "90° left" }] }],
    defaults: { angle: 90 },
    run: (files, o, progress) =>
      eachFile(files, progress, async (f) => {
        const doc = await load(f);
        doc.getPages().forEach((p) => p.setRotation(degrees((p.getRotation().angle + Number(o.angle)) % 360)));
        return { name: `${stem(f.name)}-rotated.pdf`, bytes: await doc.save(), mimeType: PDF };
      }),
  },

  "page-numbers": {
    slug: "page-numbers",
    verb: "Numbering pages",
    runs: "device",
    pick: "pdf",
    options: [{ key: "style", label: "Format", kind: "choice", choices: [{ value: "n", label: "1" }, { value: "n-of", label: "1 of 9" }, { value: "page-n", label: "Page 1" }] }],
    defaults: { style: "n-of" },
    run: (files, o, progress) =>
      eachFile(files, progress, async (f) => {
        const doc = await load(f);
        const font = await doc.embedFont(StandardFonts.Helvetica);
        const pages = doc.getPages();
        pages.forEach((p, i) => {
          const text = o.style === "n" ? `${i + 1}` : o.style === "page-n" ? `Page ${i + 1}` : `${i + 1} of ${pages.length}`;
          const { width } = p.getSize();
          const size = 10;
          p.drawText(text, { x: width / 2 - font.widthOfTextAtSize(text, size) / 2, y: 24, size, font, color: rgb(0.3, 0.3, 0.33) });
        });
        return { name: `${stem(f.name)}-numbered.pdf`, bytes: await doc.save(), mimeType: PDF };
      }),
  },

  "watermark-pdf": {
    slug: "watermark-pdf",
    verb: "Adding watermark",
    runs: "device",
    pick: "pdf",
    options: [
      { key: "text", label: "Watermark text", kind: "text", placeholder: "CONFIDENTIAL" },
      { key: "opacity", label: "Strength", kind: "choice", choices: [{ value: 0.12, label: "Light" }, { value: 0.22, label: "Medium" }, { value: 0.35, label: "Strong" }] },
    ],
    defaults: { text: "CONFIDENTIAL", opacity: 0.22 },
    run: (files, o, progress) =>
      eachFile(files, progress, async (f) => {
        const doc = await load(f);
        const font = await doc.embedFont(StandardFonts.HelveticaBold);
        const text = String(o.text || "CONFIDENTIAL");
        for (const p of doc.getPages()) {
          const { width, height } = p.getSize();
          const size = Math.min(width, height) / Math.max(6, text.length * 0.55);
          const w = font.widthOfTextAtSize(text, size);
          p.drawText(text, { x: width / 2 - (w / 2) * Math.cos(Math.PI / 4), y: height / 2 - (w / 2) * Math.sin(Math.PI / 4), size, font, rotate: degrees(45), color: rgb(0.45, 0.45, 0.5), opacity: Number(o.opacity) });
        }
        return { name: `${stem(f.name)}-watermarked.pdf`, bytes: await doc.save(), mimeType: PDF };
      }),
  },

  "jpg-to-pdf": {
    slug: "jpg-to-pdf",
    verb: "Building PDF",
    runs: "device",
    pick: "image",
    options: [{ key: "page", label: "Page size", kind: "choice", choices: [{ value: "fit", label: "Fit photo" }, { value: "a4", label: "A4" }] }],
    defaults: { page: "fit" },
    run: async (files, o, progress) => {
      const doc = await PDFDocument.create();
      for (const [i, f] of files.entries()) {
        progress(i / files.length);
        const img = await asJpeg(f, 2400);
        const embedded = await doc.embedJpg(img.bytes);
        if (o.page === "a4") {
          const [W, H, m] = [595.28, 841.89, 28];
          const s = Math.min((W - 2 * m) / img.width, (H - 2 * m) / img.height);
          const page = doc.addPage([W, H]);
          page.drawImage(embedded, { x: (W - img.width * s) / 2, y: (H - img.height * s) / 2, width: img.width * s, height: img.height * s });
        } else {
          const s = 595.28 / Math.max(img.width, img.height) * 1.4142;
          const page = doc.addPage([img.width * s, img.height * s]);
          page.drawImage(embedded, { x: 0, y: 0, width: img.width * s, height: img.height * s });
        }
      }
      const name = files.length === 1 ? `${stem(files[0].name)}.pdf` : "photos.pdf";
      return [{ name, bytes: await doc.save(), mimeType: PDF }];
    },
  },

  "compress-image": {
    slug: "compress-image",
    verb: "Compressing image",
    runs: "device",
    pick: "image",
    options: [{ key: "level", label: "Compression", kind: "choice", choices: [{ value: "less", label: "Less", hint: "Best quality" }, { value: "recommended", label: "Balanced", hint: "Good quality" }, { value: "extreme", label: "Smallest", hint: "Smallest file" }] }],
    defaults: { level: "recommended" },
    run: (files, o, progress) =>
      eachFile(files, progress, async (f) => {
        const [side, q] = o.level === "less" ? [3000, 0.82] : o.level === "extreme" ? [1600, 0.5] : [2200, 0.68];
        const img = await asJpeg(f, side, q);
        return { name: `${stem(f.name)}-compressed.jpg`, bytes: img.bytes, mimeType: "image/jpeg" };
      }),
  },

  "resize-image": {
    slug: "resize-image",
    verb: "Resizing image",
    runs: "device",
    pick: "image",
    options: [],
    panel: "resize",
    defaults: RESIZE_DEFAULTS,
    validate: resizeProblem,
    run: (files, o, progress) => eachFile(files, progress, (f) => resizeOne(f, o)),
  },

  "convert-image": {
    slug: "convert-image",
    verb: "Converting image",
    runs: "device",
    pick: "image",
    options: [{ key: "format", label: "Convert to", kind: "choice", choices: [{ value: "jpg", label: "JPG" }, { value: "png", label: "PNG" }] }],
    defaults: { format: "jpg" },
    run: (files, o, progress) =>
      eachFile(files, progress, async (f) => {
        const png = o.format === "png";
        const saved = await (await ImageManipulator.manipulate(f.uri).renderAsync()).saveAsync({ format: png ? SaveFormat.PNG : SaveFormat.JPEG, compress: 0.92 });
        return { name: `${stem(f.name)}.${png ? "png" : "jpg"}`, bytes: await new File(saved.uri).bytes(), mimeType: png ? "image/png" : "image/jpeg" };
      }),
  },

  "rotate-image": {
    slug: "rotate-image",
    verb: "Rotating image",
    runs: "device",
    pick: "image",
    options: [{ key: "angle", label: "Rotate", kind: "choice", choices: [{ value: 90, label: "90° right" }, { value: 180, label: "180°" }, { value: 270, label: "90° left" }] }],
    defaults: { angle: 90 },
    run: (files, o, progress) =>
      eachFile(files, progress, async (f) => {
        const saved = await (await ImageManipulator.manipulate(f.uri).rotate(Number(o.angle)).renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.92 });
        return { name: `${stem(f.name)}-rotated.jpg`, bytes: await new File(saved.uri).bytes(), mimeType: "image/jpeg" };
      }),
  },
};

/** Word, Excel and PowerPoint to PDF: converted on the Fusion Office server, then deleted there. */
const officeTo = (slug: string, verb: string): NativeTool => ({
  slug,
  verb,
  runs: "server",
  pick: "document",
  options: [],
  defaults: {},
  run: (files, _o, progress) =>
    eachFile(files, progress, async (f) => {
      const res = await fetch(`${API_URL}/api/convert/office`, {
        method: "POST",
        headers: { "content-type": "application/octet-stream", "x-filename": encodeURIComponent(f.name) },
        body: new File(f.uri),
      });
      if (!res.ok) {
        let msg = `The server couldn't convert ${f.name} (${res.status}).`;
        try {
          msg = ((await res.json()) as { error?: string }).error ?? msg;
        } catch {}
        throw new Error(msg);
      }
      return { name: `${stem(f.name)}.pdf`, bytes: await res.bytes(), mimeType: PDF };
    }),
});
NATIVE["word-to-pdf"] = officeTo("word-to-pdf", "Converting to PDF");
NATIVE["excel-to-pdf"] = officeTo("excel-to-pdf", "Converting to PDF");
NATIVE["powerpoint-to-pdf"] = officeTo("powerpoint-to-pdf", "Converting to PDF");
/** CorelDRAW drawings: PDF in the app (PNG, JPG and SVG are on the website version). */
NATIVE["cdr-converter"] = officeTo("cdr-converter", "Converting the drawing");

/** "Scan to PDF" in the app is the camera feeding JPG to PDF. */
NATIVE["scan-to-pdf"] = { ...NATIVE["jpg-to-pdf"], slug: "scan-to-pdf", verb: "Building your scan" };

// ── Encrypt and decrypt files (the website's .fov format) ──────────────

/** Whole files are read into memory to encrypt them; above this the phone may run out. */
const VAULT_MAX = 300 * 1024 * 1024;
const vaultRead = async (f: PickedFile) => {
  if (f.size > VAULT_MAX) throw new Error("Files over 300 MB are too large to encrypt on the phone.");
  return readBytes(f.uri);
};
const vaultError = (e: unknown) => (e instanceof VaultError ? new Error(e.message) : e);

NATIVE["encrypt-file"] = {
  slug: "encrypt-file",
  verb: "Locking the file",
  runs: "device",
  pick: "document",
  fits: () => true,
  takes: { what: "any file", formats: "Any file, up to 300 MB" },
  options: [
    { key: "password", label: "Password", kind: "text", placeholder: "A password you'll remember", secure: true },
    { key: "confirm", label: "Type it again", kind: "text", placeholder: "The same password", secure: true },
  ],
  defaults: { password: "", confirm: "" },
  validate: (o) => (!String(o.password) ? "Type a password" : String(o.password).length < 6 ? "Use at least 6 characters" : o.password !== o.confirm ? "The passwords don't match" : null),
  run: async ([f], o) => {
    const sealed = await encryptFile(f.name, await vaultRead(f), String(o.password)).catch((e) => Promise.reject(vaultError(e)));
    return [{ name: `${f.name}${FILE_EXT}`, bytes: sealed, mimeType: "application/octet-stream" }];
  },
};

NATIVE["decrypt-file"] = {
  slug: "decrypt-file",
  verb: "Unlocking the file",
  runs: "device",
  pick: "document",
  fits: (f) => f.name.toLowerCase().endsWith(FILE_EXT),
  takes: { what: "encrypted .fov files", formats: "Files locked with Encrypt file (.fov)" },
  options: [{ key: "password", label: "Password", kind: "text", placeholder: "The password it was locked with", secure: true }],
  defaults: { password: "" },
  validate: (o) => (!String(o.password) ? "Type the password" : null),
  run: async ([f], o) => {
    const { name, data } = await decryptFile(await vaultRead(f), String(o.password)).catch((e) => Promise.reject(vaultError(e)));
    return [{ name, bytes: data, mimeType: guessMime(name) }];
  },
};

// ── PDF reports (the website's inspectors), instant on a shared PDF ────

const report = (slug: string, verb: string, make: (bytes: Uint8Array) => Promise<PlainReport>): NativeTool => ({
  slug,
  verb,
  runs: "device",
  pick: "pdf",
  options: [],
  defaults: {},
  inspect: async ([f]) => make(await readBytes(f.uri)),
});
NATIVE["pdf-page-dimensions"] = report("pdf-page-dimensions", "Measuring pages", dimensionsReport);
NATIVE["pdf-version"] = report("pdf-version", "Reading the PDF", versionReport);
NATIVE["pdf-fonts"] = report("pdf-fonts", "Finding fonts", fontsReport);
NATIVE["pdf-page-counter"] = report("pdf-page-counter", "Counting pages", async (bytes) => {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const pages = doc.getPageCount();
  return { alerts: [{ tone: "ok", text: `${pages.toLocaleString("en-IN")} page${pages === 1 ? "" : "s"}.` }], sections: [{ title: "Pages", rows: [["Pages", pages.toLocaleString("en-IN")], ["Title", doc.getTitle() || "–"], ["Author", doc.getAuthor() || "–"]] }] };
});

// ── Video (Media3 Transformer on the phone's hardware encoder) ─────────
// Only in builds with the native media module; older builds keep the web versions.

/** "1:05", "65", "0:01:05" or "65.5" as milliseconds; null when it isn't a time. */
export function parseTime(text: string): number | null {
  const t = text.trim();
  if (!/^\d+(:\d{1,2}){0,2}(\.\d+)?$/.test(t)) return null;
  const [main, frac = ""] = t.split(".");
  const secs = main.split(":").reduce((n, part) => n * 60 + Number(part), 0);
  return Math.round((secs + (frac ? Number(`0.${frac}`) : 0)) * 1000);
}

export const clock = (ms: number) => {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

const MP4 = "video/mp4";

const videoTool = (
  slug: string,
  verb: string,
  suffix: string,
  options: OptionDef[],
  defaults: Record<string, string | number>,
  settings: (o: Record<string, string | number>, durationMs: number) => VideoOptions,
  extra: Partial<NativeTool> = {},
): NativeTool => ({
  slug,
  verb,
  runs: "device",
  pick: "video",
  fits: (f) => f.kind === "video",
  takes: { what: "videos", formats: "MP4, MOV, 3GP, WEBM, MKV" },
  options,
  defaults,
  ...extra,
  run: async ([f], o, progress) => {
    const info = await videoInfo(f.uri).catch(() => Promise.reject(new Error("This video couldn't be read.")));
    if (!info.hasVideo) throw new Error("This file has no video in it.");
    const result = await transformVideo(f.uri, `${stem(f.name)}-${suffix}.mp4`, settings(o, info.durationMs), progress);
    return [{ name: `${stem(f.name)}-${suffix}.mp4`, uri: result.uri, mimeType: MP4 }];
  },
});

if (hasNativeMedia()) {
  const QUALITY: Record<string, { shortSide: number; bitrate: number }> = {
    small: { shortSide: 480, bitrate: 1_000_000 },
    balanced: { shortSide: 720, bitrate: 2_000_000 },
    high: { shortSide: 1080, bitrate: 4_500_000 },
  };
  NATIVE["video-compress"] = videoTool(
    "video-compress",
    "Compressing video",
    "compressed",
    [
      { key: "quality", label: "Size", kind: "choice", choices: [
        { value: "small", label: "Smallest", hint: "480p, for chat apps" },
        { value: "balanced", label: "Balanced", hint: "720p" },
        { value: "high", label: "Sharp", hint: "1080p" },
      ] },
      { key: "sound", label: "Sound", kind: "choice", choices: [{ value: "keep", label: "Keep" }, { value: "remove", label: "Remove" }] },
    ],
    { quality: "balanced", sound: "keep" },
    (o) => ({ ...QUALITY[String(o.quality)], mute: o.sound === "remove" }),
  );

  NATIVE["video-trim"] = videoTool(
    "video-trim",
    "Trimming video",
    "trimmed",
    [
      { key: "start", label: "Start (minutes:seconds)", kind: "text", placeholder: "0:00" },
      { key: "end", label: "End (leave empty for the end)", kind: "text", placeholder: "0:30" },
    ],
    { start: "0:00", end: "" },
    (o, durationMs) => {
      const start = parseTime(String(o.start) || "0") ?? 0;
      const end = String(o.end).trim() ? parseTime(String(o.end)) : null;
      if (start >= durationMs) throw new Error(`The video is only ${clock(durationMs)} long. Pick a start before that.`);
      return { startMs: start, endMs: end == null ? undefined : Math.min(end, durationMs) };
    },
    {
      validate: (o) => {
        const start = parseTime(String(o.start) || "0");
        if (start == null) return "Write the start like 1:05";
        if (!String(o.end).trim()) return null;
        const end = parseTime(String(o.end));
        if (end == null) return "Write the end like 1:30";
        return end <= start ? "The end must be after the start" : null;
      },
    },
  );

  NATIVE["video-resize"] = videoTool(
    "video-resize",
    "Resizing video",
    "resized",
    [{ key: "size", label: "Size", kind: "choice", choices: [
      { value: 360, label: "360p" },
      { value: 480, label: "480p" },
      { value: 720, label: "720p" },
      { value: 1080, label: "1080p" },
    ] }],
    { size: 720 },
    (o) => ({ shortSide: Number(o.size) }),
  );

  NATIVE["mute-video"] = videoTool("mute-video", "Removing the sound", "muted", [], {}, () => ({ mute: true }));
}

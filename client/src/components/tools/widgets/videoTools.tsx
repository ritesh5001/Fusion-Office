"use client";

/**
 * Video tools on WebCodecs (through Mediabunny, loaded on demand): inspect,
 * trim, crop, resize, rotate, compress, convert, mute, change speed, pull
 * frames, contact sheets, GIFs and the soundtrack. Files are read and written
 * in the browser (lib/media/video.ts); nothing is uploaded.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Camera, Download, Film, Scissors } from "lucide-react";
import type { ToolDef } from "@/lib/tools/registry";
import { formatBytes, stem, zipFiles, downloadFile } from "@/lib/tools/files";
import { fade, timeLabel } from "@/lib/tools/engines/audio";
import { audioPairBySlug } from "@/lib/media/audioPairs";
import { encodeAudio, type AudioFormat } from "@/lib/media/audioIo";
import {
  CONTAINERS, NO_WEBCODECS, canvasToBlob, changeVideoSpeed, containerOf, convertVideo, decodeSoundtrack, framesAt, probeVideo, quality, spread, webCodecsReady,
  type Container, type ConvertOptions, type Converted, type QualityName, type VideoInfo,
} from "@/lib/media/video";
import { ColorField, NumberField, Segmented, Select, Slider, Toggle } from "../controls";
import { DownloadButton, KeyValues, Panel } from "../shells/parts";
import { StatGrid } from "./kit";
import { ErrorNote, MediaDrop, Note, Progress, RangeFields, ResultFile, VIDEO_ACCEPT, Working, nextPaint, type Range } from "./mediaKit";

// ── Shared ──────────────────────────────────────────────────────────────────

interface Source {
  file: File;
  url: string;
  info: VideoInfo;
}

function useVideoFile() {
  const [src, setSrc] = useState<Source | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => () => void (src && URL.revokeObjectURL(src.url)), [src]);
  const open = async (file: File) => {
    setError("");
    setBusy(true);
    try {
      if (!webCodecsReady()) throw new Error(NO_WEBCODECS);
      const info = await probeVideo(file);
      if (!info.width && !info.audioCodec) throw new Error("No video or audio was found in this file.");
      setSrc({ file, url: URL.createObjectURL(file), info });
    } catch (e) {
      const msg = (e as Error).message || "";
      setError(/unsupported|unrecogni|no format/i.test(msg) ? "This file's format isn't supported. Try MP4, MOV, WebM or MKV." : msg || "That file couldn't be opened.");
    } finally {
      setBusy(false);
    }
  };
  return { src, busy, error, open, clear: () => setSrc(null) };
}

type FileState = ReturnType<typeof useVideoFile>;

const res = (i: Pick<VideoInfo, "width" | "height">) => `${i.width} × ${i.height}`;
const kbps = (b: number | null | undefined) => (b ? (b >= 1e6 ? `${(b / 1e6).toFixed(1)} Mbps` : `${Math.round(b / 1000)} kbps`) : "–");
const CODEC_NAMES: Record<string, string> = { avc: "H.264", hevc: "H.265 / HEVC", vp9: "VP9", vp8: "VP8", av1: "AV1", prores: "ProRes", aac: "AAC", opus: "Opus", mp3: "MP3", vorbis: "Vorbis", flac: "FLAC", ac3: "Dolby Digital", eac3: "Dolby Digital Plus" };
const codecName = (c: string | null | undefined) => (c ? (CODEC_NAMES[c] ?? c.toUpperCase()) : "–");
const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

function OpenVideo({ state, hint }: { state: FileState; hint?: string }) {
  if (state.src) {
    const i = state.src.info;
    return (
      <div className="flex items-center justify-between gap-2 rounded-lg bg-sunken px-3 py-2 ring-1 ring-line">
        <div className="min-w-0">
          <p className="truncate text-[13.5px] font-medium text-fg">{state.src.file.name}</p>
          <p className="text-[12px] text-fg-muted">
            {timeLabel(i.duration)} · {i.width ? `${res(i)} · ` : ""}
            {formatBytes(i.size)}
          </p>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={state.clear}>
          Close
        </button>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <MediaDrop accept={VIDEO_ACCEPT} onFiles={([f]) => state.open(f)} label="Open video" hint={hint ?? "MP4, MOV, WebM or MKV. It's processed on this device and never uploaded."} compact icon={<Film className="h-9 w-9 text-fg-subtle" aria-hidden="true" />} />
      {state.busy && <Working label="Reading the video…" />}
      {state.error && <ErrorNote>{state.error}</ErrorNote>}
    </div>
  );
}

function EmptyStage({ children }: { children: ReactNode }) {
  return (
    <div className="flex aspect-video flex-col items-center justify-center gap-3 rounded-xl bg-sunken p-6 text-center ring-1 ring-line">
      <Film className="h-10 w-10 text-fg-subtle" aria-hidden="true" />
      <p className="max-w-[44ch] text-[14px] text-fg-muted">{children}</p>
    </div>
  );
}

/** The source video with controls; `overlay` draws on top (crop box). */
function Stage({ src, videoRef, overlay }: { src: Source; videoRef: React.RefObject<HTMLVideoElement | null>; overlay?: ReactNode }) {
  return (
    <div className="relative overflow-hidden rounded-xl bg-black ring-1 ring-line">
      <video ref={videoRef} src={src.url} controls={!overlay} playsInline preload="metadata" className="block max-h-[480px] w-full object-contain" aria-label="Video preview" />
      {overlay}
    </div>
  );
}

function useCurrentTime(ref: React.RefObject<HTMLVideoElement | null>, src: Source | null) {
  const [t, setT] = useState(0);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const on = () => setT(v.currentTime);
    v.addEventListener("timeupdate", on);
    v.addEventListener("seeked", on);
    return () => {
      v.removeEventListener("timeupdate", on);
      v.removeEventListener("seeked", on);
    };
  }, [ref, src]);
  return t;
}

/** Start/end controls: typed times, two sliders, and "use the current frame" buttons. */
function TrimControls({ range, setRange, total, now, max }: { range: Range; setRange: (r: Range) => void; total: number; now: number; max?: number }) {
  const step = total > 600 ? 1 : 0.05;
  const clampMax = (r: Range): Range => (max && r[1] - r[0] > max ? [r[0], r[0] + max] : r);
  return (
    <div className="space-y-3">
      <RangeFields value={range} total={total} onChange={(r) => setRange(clampMax(r))} />
      <Slider label="Start" value={range[0]} onChange={(v) => setRange(clampMax([Math.min(v, range[1] - step), range[1]]))} min={0} max={total} step={step} format={(v) => timeLabel(v, true)} />
      <Slider label="End" value={range[1]} onChange={(v) => setRange(clampMax([range[0], Math.max(v, range[0] + step)]))} min={0} max={total} step={step} format={(v) => timeLabel(v, true)} />
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => now < range[1] && setRange(clampMax([now, range[1]]))}>
          Start at {timeLabel(now, true)}
        </button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => now > range[0] && setRange([range[0], now])}>
          End at {timeLabel(now, true)}
        </button>
      </div>
      <Note>
        Selected: {timeLabel(range[1] - range[0], true)}
        {max && ` (up to ${max} s)`}. Play the video and use the buttons to mark the exact frames.
      </Note>
    </div>
  );
}

function saveBlob(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

function ResultVideo({ out, name, original, kind = "video" }: { out: Converted; name: string; original: number; kind?: "video" | "audio" }) {
  const url = useMemo(() => URL.createObjectURL(new Blob([out.bytes as Uint8Array<ArrayBuffer>], { type: out.mime })), [out]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  const change = out.bytes.length / original - 1;
  return (
    <div className="space-y-3">
      {kind === "video" ? <video src={url} controls playsInline className="block max-h-[420px] w-full rounded-xl bg-black ring-1 ring-line" aria-label="Result preview" /> : <audio src={url} controls className="w-full" aria-label="Result preview" />}
      {out.dropped.map((d) => (
        <Note key={d}>{d}</Note>
      ))}
      <ResultFile name={name} bytes={out.bytes} type={out.mime} extra={kind === "video" && Math.abs(change) > 0.005 ? `${change < 0 ? `${Math.round(-change * 100)}% smaller` : `${Math.round(change * 100)}% larger`} than the original` : undefined} />
    </div>
  );
}

// ── Converting tools ────────────────────────────────────────────────────────

interface Ctx<O> {
  o: O;
  set: (p: Partial<O>) => void;
  src: Source;
  now: number;
  range: Range;
  setRange: (r: Range) => void;
}

interface ConvertTool<O> {
  action: string;
  suffix: string;
  defaults: O;
  /** Show the trim range (and limit it to `maxRange` seconds). */
  usesRange?: boolean;
  usesCrop?: boolean;
  /** Pick a container (else keep the input's). */
  pickContainer?: boolean;
  Options?: (c: Ctx<O>) => ReactNode;
  build: (src: Source, o: O, range: Range, crop: CropBox | null) => Promise<ConvertOptions> | ConvertOptions;
  /** For speed, which needs its own pipeline. */
  custom?: (src: Source, o: O, container: Container, progress: (p: number, label: string) => void) => Promise<Converted>;
}

const tool = <O,>(t: ConvertTool<O>) => t as unknown as ConvertTool<Record<string, unknown>>;

const QUALITIES: { value: QualityName; label: string; hint: string }[] = [
  { value: "high", label: "High", hint: "Close to the original" },
  { value: "medium", label: "Medium", hint: "Good, much smaller" },
  { value: "low", label: "Low", hint: "Smallest that still looks fine" },
];

const HEIGHTS = [2160, 1440, 1080, 720, 540, 480, 360, 240];

type TrimO = { exact: boolean };
type CropO = { aspect: string };
type CompressO = { quality: QualityName | "size"; maxHeight: number; targetMb: number; audio: "keep" | "128" | "64" | "none" };
type ResizeO = { mode: "height" | "custom"; height: number; width: number; customH: number; fit: "contain" | "cover" | "fill" };
type RotateO = { rotate: 0 | 90 | 180 | 270; flip: boolean; bake: boolean };
type SpeedO = { speed: number; keepAudio: boolean; quality: QualityName };
type ConvertO = { codec: "auto" | "avc" | "hevc" | "vp9" | "av1" | "vp8"; quality: QualityName | "copy" };

/** Scaled size that keeps the aspect ratio, even numbers (encoders need them). */
function scaled(i: VideoInfo, maxH: number) {
  if (!maxH || maxH >= Math.min(i.width, i.height)) return null;
  // "1080p" means the short side, so portrait phone videos scale by their width.
  const portrait = i.height > i.width;
  const k = maxH / (portrait ? i.width : i.height);
  return { width: even(i.width * k), height: even(i.height * k) };
}

const CONVERT_TOOLS: Record<string, ConvertTool<Record<string, unknown>>> = {
  "video-trim": tool<TrimO>({
    action: "Trim video",
    suffix: "trimmed",
    defaults: { exact: false },
    usesRange: true,
    Options: ({ o, set }) => (
      <Segmented
        label="Cut"
        value={o.exact ? "exact" : "fast"}
        onChange={(v) => set({ exact: v === "exact" })}
        options={[
          { value: "fast", label: "Fast", hint: "No quality loss; starts at the nearest keyframe" },
          { value: "exact", label: "Exact", hint: "Frame-accurate; re-encodes, slower" },
        ]}
      />
    ),
    build: (src, o, range) => ({ container: containerOf(src.info), trim: { start: range[0], end: range[1] }, exact: o.exact }),
  }),
  "video-crop": tool<CropO>({
    action: "Crop video",
    suffix: "cropped",
    defaults: { aspect: "free" },
    usesCrop: true,
    build: async (src, _o, _r, crop) => {
      if (!crop) throw new Error("Draw the area to keep on the video first.");
      return { container: containerOf(src.info), video: { crop: { left: Math.round(crop.x), top: Math.round(crop.y), width: even(crop.w), height: even(crop.h) }, bitrate: await quality("high") } };
    },
  }),
  "video-compress": tool<CompressO>({
    action: "Compress video",
    suffix: "compressed",
    defaults: { quality: "medium", maxHeight: 1080, targetMb: 0, audio: "128" },
    pickContainer: true,
    Options: ({ o, set, src }) => {
      const sizeMb = src.info.size / 1e6;
      return (
        <>
          <Segmented label="Quality" value={o.quality} onChange={(quality) => set({ quality, targetMb: quality === "size" && !o.targetMb ? Math.max(1, Math.round(sizeMb / 3)) : o.targetMb })} options={[...QUALITIES, { value: "size" as const, label: "Target size", hint: "Aim for a file size" }]} />
          {o.quality === "size" && <NumberField label="Target size" value={o.targetMb} onChange={(targetMb) => set({ targetMb: Math.max(0.5, targetMb) })} min={0.5} step={0.5} suffix="MB" />}
          <Select label="Largest resolution" value={String(o.maxHeight)} onChange={(v) => set({ maxHeight: Number(v) })} options={[{ value: "0", label: `Keep (${res(src.info)})` }, ...HEIGHTS.filter((h) => h < Math.min(src.info.width, src.info.height)).map((h) => ({ value: String(h), label: `${h}p` }))]} />
          <Segmented label="Sound" value={o.audio} onChange={(audio) => set({ audio })} options={[{ value: "keep", label: "Keep" }, { value: "128", label: "128 kbps" }, { value: "64", label: "64 kbps", hint: "Speech" }, { value: "none", label: "Remove" }]} />
          <Note>
            Now {formatBytes(src.info.size)} at {kbps((src.info.size * 8) / src.info.duration)} overall. Lower resolution saves the most; for phone videos, 720p is usually plenty.
          </Note>
        </>
      );
    },
    build: async (src, o) => {
      const size = scaled(src.info, o.maxHeight);
      const audioBits = o.audio === "none" ? 0 : o.audio === "64" ? 64000 : 128000;
      let bitrate: number | Awaited<ReturnType<typeof quality>>;
      if (o.quality === "size") {
        const total = (o.targetMb * 8e6) / src.info.duration;
        bitrate = Math.max(150_000, total * 0.97 - audioBits);
      } else bitrate = await quality(o.quality);
      return {
        container: "mp4",
        video: { ...(size ?? {}), bitrate, forceTranscode: true },
        audio: o.audio === "none" ? { discard: true } : o.audio === "keep" ? {} : { bitrate: audioBits },
      };
    },
  }),
  "video-resize": tool<ResizeO>({
    action: "Resize video",
    suffix: "resized",
    defaults: { mode: "height", height: 720, width: 1080, customH: 1080, fit: "contain" },
    pickContainer: true,
    Options: ({ o, set, src }) => (
      <>
        <Segmented label="Size" value={o.mode} onChange={(mode) => set({ mode })} options={[{ value: "height", label: "Standard", hint: "1080p, 720p… keeps the shape" }, { value: "custom", label: "Exact size", hint: "Any width and height" }]} />
        {o.mode === "height" ? (
          <Select label="Resolution" value={String(o.height)} onChange={(v) => set({ height: Number(v) })} options={HEIGHTS.map((h) => ({ value: String(h), label: `${h}p${h > Math.min(src.info.width, src.info.height) ? " (larger than the original)" : ""}` }))} />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <NumberField label="Width" value={o.width} onChange={(width) => set({ width })} min={16} max={7680} suffix="px" />
              <NumberField label="Height" value={o.customH} onChange={(customH) => set({ customH })} min={16} max={4320} suffix="px" />
            </div>
            <Select
              label="Presets"
              value=""
              onChange={(v) => {
                const [w, h] = v.split("x").map(Number);
                if (w) set({ width: w, customH: h });
              }}
              options={[{ value: "", label: "Pick a size…" }, { value: "1080x1920", label: "1080 × 1920 · Reels, Shorts, TikTok" }, { value: "1080x1080", label: "1080 × 1080 · square post" }, { value: "1080x1350", label: "1080 × 1350 · portrait post" }, { value: "1920x1080", label: "1920 × 1080 · YouTube, Full HD" }, { value: "1280x720", label: "1280 × 720 · HD" }]}
            />
            <Segmented label="Different shape" value={o.fit} onChange={(fit) => set({ fit })} options={[{ value: "contain", label: "Fit", hint: "Black bars" }, { value: "cover", label: "Fill", hint: "Crop the edges" }, { value: "fill", label: "Stretch" }]} />
          </>
        )}
        <Note>Now {res(src.info)}.</Note>
      </>
    ),
    build: async (src, o) => {
      const i = src.info;
      let w: number, h: number;
      if (o.mode === "height") {
        const portrait = i.height > i.width;
        const k = o.height / (portrait ? i.width : i.height);
        w = even(i.width * k);
        h = even(i.height * k);
      } else {
        w = even(o.width);
        h = even(o.customH);
      }
      return { container: containerOf(i), video: { width: w, height: h, fit: o.mode === "custom" ? o.fit : "fill", bitrate: await quality("high"), forceTranscode: true } };
    },
  }),
  "mute-video": tool<Record<string, never>>({
    action: "Remove the sound",
    suffix: "muted",
    defaults: {},
    Options: ({ src }) => <Note>{src.info.audioCodec ? `The ${codecName(src.info.audioCodec)} soundtrack is removed; the picture is copied as it is, so this is quick and loses no quality.` : "This video already has no sound track."}</Note>,
    build: (src) => ({ container: containerOf(src.info), audio: { discard: true } }),
  }),
  "video-rotate": tool<RotateO>({
    action: "Rotate video",
    suffix: "rotated",
    defaults: { rotate: 90, flip: false, bake: false },
    Options: ({ o, set }) => (
      <>
        <Segmented label="Rotate" value={o.rotate} onChange={(rotate) => set({ rotate })} options={[{ value: 90, label: "90° right" }, { value: 180, label: "180°" }, { value: 270, label: "90° left" }, { value: 0, label: "None" }]} />
        <Toggle label="Mirror (flip left to right)" checked={o.flip} onChange={(flip) => set({ flip })} />
        <Toggle label="Re-encode the picture" hint="Slower, but every player and editor shows it the right way up. Without this, rotation is saved as a tag (instant, no quality loss)." checked={o.bake || o.flip} onChange={(bake) => set({ bake })} />
        <div className="flex justify-center py-1" aria-hidden="true">
          <div className="grid h-16 w-24 place-items-center rounded-md bg-sunken text-[22px] ring-1 ring-line-strong transition-transform" style={{ transform: `rotate(${o.rotate}deg) scaleX(${o.flip ? -1 : 1})` }}>
            ▲
          </div>
        </div>
      </>
    ),
    build: async (src, o) => {
      const bake = o.bake || o.flip;
      return { container: containerOf(src.info), video: { rotate: o.rotate, flip: o.flip, allowTransformationMetadata: !bake, ...(bake ? { forceTranscode: true, bitrate: await quality("high") } : {}) } };
    },
  }),
  "video-speed": tool<SpeedO>({
    action: "Change speed",
    suffix: "speed",
    defaults: { speed: 2, keepAudio: true, quality: "high" },
    pickContainer: true,
    Options: ({ o, set, src }) => (
      <>
        <Slider label="Speed" value={o.speed} onChange={(speed) => set({ speed })} min={0.25} max={4} step={0.05} format={(v) => `${v.toFixed(2)}×`} />
        <Segmented label="Presets" value={o.speed} onChange={(speed) => set({ speed })} options={[0.5, 0.75, 1.5, 2, 4].map((v) => ({ value: v, label: `${v}×` }))} />
        <Toggle label="Keep the sound" hint="Time-stretched so voices keep their pitch" checked={o.keepAudio} onChange={(keepAudio) => set({ keepAudio })} />
        <Note>New length {timeLabel(src.info.duration / o.speed, true)}. Slowing down repeats frames rather than inventing new ones, so very slow motion looks steppy.</Note>
      </>
    ),
    build: () => ({ container: "mp4" }),
    custom: (src, o, container, progress) => changeVideoSpeed(src.file, { speed: o.speed, container, keepAudio: o.keepAudio && !!src.info.audioCodec, quality: o.quality }, progress),
  }),
  "video-converter": tool<ConvertO>({
    action: "Convert",
    suffix: "",
    defaults: { codec: "auto", quality: "high" },
    pickContainer: true,
    Options: ({ o, set }) => (
      <>
        <Select
          label="Video codec"
          value={o.codec}
          onChange={(codec) => set({ codec })}
          options={[
            { value: "auto", label: "Automatic (best this browser can make)" },
            { value: "avc", label: "H.264 · plays everywhere" },
            { value: "hevc", label: "H.265 / HEVC · smaller, Apple devices" },
            { value: "vp9", label: "VP9 · web, YouTube" },
            { value: "av1", label: "AV1 · smallest, newer devices" },
            { value: "vp8", label: "VP8 · older WebM" },
          ]}
        />
        <Segmented label="Quality" value={o.quality} onChange={(quality) => set({ quality })} options={[{ value: "copy", label: "Copy", hint: "No re-encode where possible" }, ...QUALITIES]} />
      </>
    ),
    build: async (src, o) => ({
      container: "mp4",
      video: {
        ...(o.codec !== "auto" ? { codec: o.codec } : {}),
        ...(o.quality !== "copy" ? { bitrate: await quality(o.quality), forceTranscode: true } : {}),
      },
    }),
  }),
};

const CODEC_FOR: Record<Container, string[]> = { mp4: ["avc", "hevc", "vp9", "av1"], mov: ["avc", "hevc", "prores", "vp9", "av1"], webm: ["vp9", "vp8", "av1"], mkv: ["avc", "hevc", "vp9", "vp8", "av1"], ts: ["avc", "hevc"] };

function ConvertStudio({ t }: { t: ConvertTool<Record<string, unknown>> }) {
  const state = useVideoFile();
  const src = state.src;
  const video = useRef<HTMLVideoElement>(null);
  const now = useCurrentTime(video, src);
  const [o, setO] = useState(t.defaults);
  const set = (p: Partial<typeof o>) => setO((c) => ({ ...c, ...p }));
  const [range, setRange] = useState<Range>([0, 0]);
  const [crop, setCrop] = useState<CropBox | null>(null);
  const [aspect, setAspect] = useState<number | null>(null);
  const [container, setContainer] = useState<Container>("mp4");
  const [progress, setProgress] = useState<{ p: number; label: string } | null>(null);
  const [error, setError] = useState("");
  const [out, setOut] = useState<{ result: Converted; name: string } | null>(null);
  useEffect(() => {
    if (!src) return;
    setRange([0, src.info.duration]);
    setContainer(containerOf(src.info));
    setAspect(null);
    // Start with a centred box inside the frame, so there's something to drag and the fields show real numbers.
    const { width: w, height: h } = src.info;
    setCrop(t.usesCrop && w && h ? { x: Math.round(w * 0.1), y: Math.round(h * 0.1), w: Math.round(w * 0.8), h: Math.round(h * 0.8) } : null);
  }, [src, t.usesCrop]);
  useEffect(() => setOut(null), [src, o, range, crop, container]);

  const run = async () => {
    if (!src) return;
    setError("");
    setOut(null);
    setProgress({ p: 0, label: "Starting…" });
    await nextPaint();
    try {
      let result: Converted;
      if (t.custom) result = await t.custom(src, o, container, (p, label) => setProgress({ p, label }));
      else {
        const opts = await t.build(src, o, range, crop);
        if (t.pickContainer) opts.container = container;
        // A codec the container can't hold falls back to automatic.
        if (opts.video?.codec && !CODEC_FOR[opts.container].includes(opts.video.codec)) delete opts.video.codec;
        result = await convertVideo(src.file, opts, (p) => setProgress({ p, label: "Processing…" }));
      }
      setOut({ result, name: `${stem(src.file.name)}${t.suffix ? `-${t.suffix}` : ""}.${result.ext}` });
    } catch (e) {
      setError((e as Error).message || "The video couldn't be processed.");
    } finally {
      setProgress(null);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <Panel title="Video" bodyClassName="space-y-5">
        <OpenVideo state={state} />
        {src && (
          <>
            {t.usesRange && <TrimControls range={range} setRange={setRange} total={src.info.duration} now={now} />}
            {t.usesCrop && <CropControls crop={crop} setCrop={setCrop} aspect={aspect} setAspect={setAspect} info={src.info} />}
            {t.Options?.({ o, set, src, now, range, setRange })}
            {t.pickContainer && <Segmented label="Save as" value={container} onChange={setContainer} options={CONTAINERS} />}
            <button type="button" className="btn btn-primary w-full" onClick={run} disabled={!!progress}>
              {t.action}
            </button>
            {progress && <Progress value={progress.p} label={progress.label} />}
            {error && <ErrorNote>{error}</ErrorNote>}
          </>
        )}
      </Panel>
      <div className="min-w-0 space-y-4">
        <Panel title={src ? "Original" : "Preview"}>
          {src ? <Stage src={src} videoRef={video} overlay={t.usesCrop ? <CropOverlay info={src.info} crop={crop} setCrop={setCrop} aspect={aspect} videoRef={video} /> : undefined} /> : <EmptyStage>Open a video to start. Large files work too: they&apos;re read from disk as needed.</EmptyStage>}
          {src && t.usesCrop && <VideoScrub videoRef={video} total={src.info.duration} now={now} />}
        </Panel>
        {out && (
          <Panel title="Result">
            <ResultVideo out={out.result} name={out.name} original={src!.info.size} />
          </Panel>
        )}
      </div>
    </div>
  );
}

// ── Crop box ────────────────────────────────────────────────────────────────

interface CropBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

const ASPECTS: { value: string; label: string; ratio: number | null }[] = [
  { value: "free", label: "Free", ratio: null },
  { value: "1:1", label: "1:1", ratio: 1 },
  { value: "9:16", label: "9:16", ratio: 9 / 16 },
  { value: "16:9", label: "16:9", ratio: 16 / 9 },
  { value: "4:5", label: "4:5", ratio: 4 / 5 },
  { value: "4:3", label: "4:3", ratio: 4 / 3 },
];

/** Largest centred box of a given shape. */
function centred(info: VideoInfo, ratio: number): CropBox {
  let w = info.width, h = w / ratio;
  if (h > info.height) {
    h = info.height;
    w = h * ratio;
  }
  return { x: (info.width - w) / 2, y: (info.height - h) / 2, w, h };
}

function CropControls({ crop, setCrop, aspect, setAspect, info }: { crop: CropBox | null; setCrop: (c: CropBox | null) => void; aspect: number | null; setAspect: (a: number | null) => void; info: VideoInfo }) {
  const cur = ASPECTS.find((a) => a.ratio === aspect)?.value ?? "free";
  const num = (k: keyof CropBox, label: string, max: number) => (
    <NumberField
      label={label}
      value={Math.round(crop?.[k] ?? 0)}
      onChange={(v) => {
        const c = crop ?? { x: 0, y: 0, w: info.width, h: info.height };
        const next = { ...c, [k]: Math.max(0, Math.min(max, v)) };
        next.w = Math.min(next.w, info.width - next.x);
        next.h = Math.min(next.h, info.height - next.y);
        setCrop(next);
      }}
      min={0}
      max={max}
      suffix="px"
    />
  );
  return (
    <div className="space-y-3">
      <Segmented
        label="Shape"
        value={cur}
        onChange={(v) => {
          const r = ASPECTS.find((a) => a.value === v)!.ratio;
          setAspect(r);
          setCrop(r ? centred(info, r) : crop);
        }}
        options={ASPECTS.map((a) => ({ value: a.value, label: a.label }))}
      />
      <div className="grid grid-cols-2 gap-2.5">
        {num("x", "Left", info.width)}
        {num("y", "Top", info.height)}
        {num("w", "Width", info.width)}
        {num("h", "Height", info.height)}
      </div>
      <Note>Drag on the video to draw the area to keep; drag inside it to move it. The video is {res(info)}.</Note>
    </div>
  );
}

/** Where the picture sits inside the <video> box (object-fit: contain). */
function contentRect(v: HTMLVideoElement, info: VideoInfo) {
  const r = v.getBoundingClientRect();
  const k = Math.min(r.width / info.width, r.height / info.height);
  const w = info.width * k, h = info.height * k;
  return { left: r.left + (r.width - w) / 2, top: r.top + (r.height - h) / 2, w, h, k };
}

function CropOverlay({ info, crop, setCrop, aspect, videoRef }: { info: VideoInfo; crop: CropBox | null; setCrop: (c: CropBox) => void; aspect: number | null; videoRef: React.RefObject<HTMLVideoElement | null> }) {
  const drag = useRef<{ mode: "draw" | "move"; x0: number; y0: number; start: CropBox | null } | null>(null);
  const [, force] = useState(0);
  useEffect(() => {
    const on = () => force((n) => n + 1);
    window.addEventListener("resize", on);
    const v = videoRef.current;
    v?.addEventListener("loadedmetadata", on);
    return () => {
      window.removeEventListener("resize", on);
      v?.removeEventListener("loadedmetadata", on);
    };
  }, [videoRef]);
  const point = (e: React.PointerEvent) => {
    const v = videoRef.current!;
    const c = contentRect(v, info);
    return { x: Math.max(0, Math.min(info.width, (e.clientX - c.left) / c.k)), y: Math.max(0, Math.min(info.height, (e.clientY - c.top) / c.k)) };
  };
  const v = videoRef.current;
  const box = v && crop ? (() => {
    const c = contentRect(v, info);
    const host = v.getBoundingClientRect();
    return { left: c.left - host.left + crop.x * c.k, top: c.top - host.top + crop.y * c.k, width: crop.w * c.k, height: crop.h * c.k };
  })() : null;
  return (
    <div
      className="absolute inset-0 cursor-crosshair touch-none"
      onPointerDown={(e) => {
        (e.target as HTMLElement).setPointerCapture(e.pointerId);
        const p = point(e);
        const inside = crop && p.x >= crop.x && p.x <= crop.x + crop.w && p.y >= crop.y && p.y <= crop.y + crop.h;
        drag.current = { mode: inside ? "move" : "draw", x0: p.x, y0: p.y, start: crop };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        const p = point(e);
        if (d.mode === "move" && d.start) {
          const x = Math.max(0, Math.min(info.width - d.start.w, d.start.x + p.x - d.x0));
          const y = Math.max(0, Math.min(info.height - d.start.h, d.start.y + p.y - d.y0));
          setCrop({ ...d.start, x, y });
        } else {
          let w = Math.abs(p.x - d.x0), h = Math.abs(p.y - d.y0);
          if (aspect) {
            if (w / h > aspect) w = h * aspect;
            else h = w / aspect;
          }
          const x = p.x < d.x0 ? d.x0 - w : d.x0, y = p.y < d.y0 ? d.y0 - h : d.y0;
          if (w > 4 && h > 4) setCrop({ x: Math.max(0, x), y: Math.max(0, y), w: Math.min(w, info.width - Math.max(0, x)), h: Math.min(h, info.height - Math.max(0, y)) });
        }
      }}
      onPointerUp={() => (drag.current = null)}
      role="application"
      aria-label="Crop area: drag to draw, drag inside to move"
    >
      {box && (
        <div className="pointer-events-none absolute border-2 border-white shadow-[0_0_0_9999px_rgba(0,0,0,0.55)]" style={box}>
          <div className="absolute inset-0 grid grid-cols-3 grid-rows-3">
            {Array.from({ length: 9 }, (_, i) => (
              <span key={i} className="border border-white/25" />
            ))}
          </div>
          <span className="absolute -top-6 left-0 rounded bg-black/70 px-1.5 font-mono text-[11px] text-white">
            {even(crop!.w)} × {even(crop!.h)}
          </span>
        </div>
      )}
    </div>
  );
}

/** A timeline under a video whose own controls are hidden (crop). */
function VideoScrub({ videoRef, total, now }: { videoRef: React.RefObject<HTMLVideoElement | null>; total: number; now: number }) {
  return (
    <div className="mt-3">
      <Slider label="Frame shown" value={now} onChange={(t) => videoRef.current && (videoRef.current.currentTime = t)} min={0} max={total} step={0.04} format={(v) => timeLabel(v, true)} />
    </div>
  );
}

// ── Inspector ───────────────────────────────────────────────────────────────

function Inspector() {
  const state = useVideoFile();
  const src = state.src;
  const video = useRef<HTMLVideoElement>(null);
  const i = src?.info;
  const rows: [string, string][] = i
    ? ([
        ["File", src!.file.name],
        ["Container", i.format],
        ["MIME type", i.mime],
        ["Duration", timeLabel(i.duration, true)],
        ["File size", `${formatBytes(i.size)} (${i.size.toLocaleString()} bytes)`],
        ["Overall bitrate", kbps((i.size * 8) / i.duration)],
        ...(i.width
          ? ([
              ["Video codec", `${codecName(i.videoCodec)}${i.videoCodecString ? ` (${i.videoCodecString})` : ""}`],
              ["Resolution", `${res(i)}${i.rotation ? ` (stored ${i.codedWidth} × ${i.codedHeight}, rotated ${i.rotation}°)` : ""}`],
              ["Frame rate", i.fps ? `${+i.fps.toFixed(3)} fps${i.constantFps ? "" : " (variable)"}` : "–"],
              ["Video bitrate", kbps(i.videoBitrate)],
              ["HDR", i.hdr ? "Yes" : "No"],
              ["Plays in this browser", i.canDecodeVideo ? "Yes" : "No (codec not supported here)"],
            ] as [string, string][])
          : [["Video", "None (audio only)"] as [string, string]]),
        ...(i.audioCodec
          ? ([
              ["Audio codec", `${codecName(i.audioCodec)}${i.audioCodecString ? ` (${i.audioCodecString})` : ""}`],
              ["Sample rate", i.sampleRate ? `${(i.sampleRate / 1000).toFixed(1)} kHz` : "–"],
              ["Channels", i.channels === 1 ? "Mono" : i.channels === 2 ? "Stereo" : `${i.channels}`],
              ["Audio bitrate", kbps(i.audioBitrate)],
            ] as [string, string][])
          : [["Audio", "None"] as [string, string]]),
        ["Tracks", String(i.tracks)],
        ...Object.entries(i.tags),
      ] as [string, string][])
    : [];
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <Panel title="Video file" bodyClassName="space-y-4">
        <OpenVideo state={state} hint="See a video's codec, resolution, frame rate, bitrates and dates. Nothing is uploaded." />
        {src && <Stage src={src} videoRef={video} />}
        {src && <DownloadButton data={() => rows.map(([k, v]) => `${k}: ${v}`).join("\n")} filename={`${stem(src.file.name)}-info.txt`} label="Save report" />}
      </Panel>
      <div className="min-w-0 space-y-4">
        {i ? (
          <>
            <StatGrid
              items={[
                { label: "Duration", value: timeLabel(i.duration, true), strong: true },
                { label: "Resolution", value: i.width ? res(i) : "–", hint: i.height ? `${Math.min(i.width, i.height)}p` : undefined },
                { label: "Frame rate", value: i.fps ? `${+i.fps.toFixed(2)} fps` : "–" },
                { label: "Video", value: codecName(i.videoCodec), hint: kbps(i.videoBitrate) },
                { label: "Audio", value: codecName(i.audioCodec), hint: i.audioCodec ? kbps(i.audioBitrate) : "No sound" },
                { label: "Size", value: formatBytes(i.size), hint: `${kbps((i.size * 8) / i.duration)} overall` },
              ]}
            />
            <Panel title="Details">
              <KeyValues rows={rows} />
            </Panel>
          </>
        ) : (
          <Panel title="Details">
            <EmptyStage>Open a video to see its details.</EmptyStage>
          </Panel>
        )}
      </div>
    </div>
  );
}

// ── Frames ──────────────────────────────────────────────────────────────────

interface Shot {
  time: number;
  url: string;
  blob: Blob;
}

type ImgType = "image/png" | "image/jpeg" | "image/webp";
const EXT: Record<ImgType, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

function Frames() {
  const state = useVideoFile();
  const src = state.src;
  const video = useRef<HTMLVideoElement>(null);
  const now = useCurrentTime(video, src);
  const [mode, setMode] = useState<"current" | "every" | "count">("current");
  const [every, setEvery] = useState(5);
  const [count, setCount] = useState(12);
  const [type, setType] = useState<ImgType>("image/png");
  const [width, setWidth] = useState(0);
  const [shots, setShots] = useState<Shot[]>([]);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const shotsRef = useRef(shots);
  shotsRef.current = shots;
  useEffect(() => () => shotsRef.current.forEach((s) => URL.revokeObjectURL(s.url)), []);
  const clear = () => {
    shots.forEach((s) => URL.revokeObjectURL(s.url));
    setShots([]);
  };
  useEffect(clear, [src]); // eslint-disable-line react-hooks/exhaustive-deps

  const times = () => {
    if (!src) return [];
    const d = src.info.duration;
    if (mode === "current") return [Math.min(now, Math.max(0, d - 0.001))];
    if (mode === "every") return Array.from({ length: Math.min(500, Math.floor(d / every) + 1) }, (_, i) => Math.min(i * every, d - 0.001));
    return spread(d, count);
  };
  const run = async () => {
    if (!src) return;
    setError("");
    const list = times();
    setProgress(0);
    try {
      const sizing = width && width < src.info.width ? { width: even(width), height: even((width * src.info.height) / src.info.width) } : {};
      const got: Shot[] = [];
      await framesAt(src.file, list, sizing, async (canvas, time, i) => {
        const blob = await canvasToBlob(canvas, type);
        got.push({ time, blob, url: URL.createObjectURL(blob) });
        setProgress((i + 1) / list.length);
      });
      setShots((cur) => (mode === "current" ? [...got, ...cur] : [...got, ...cur.filter((c) => !got.some((g) => Math.abs(g.time - c.time) < 0.001))].sort((a, b) => a.time - b.time)));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setProgress(null);
    }
  };
  const name = (s: Shot) => `${stem(src?.file.name ?? "video")}-${timeLabel(s.time, true).replace(/[:.]/g, "-")}.${EXT[type]}`;
  const zip = async () => {
    const files = await Promise.all(shots.map(async (s) => ({ name: name(s), bytes: new Uint8Array(await s.blob.arrayBuffer()), type: s.blob.type })));
    downloadFile(zipFiles(files, `${stem(src!.file.name)}-frames.zip`));
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <Panel title="Video" bodyClassName="space-y-5">
        <OpenVideo state={state} />
        {src && (
          <>
            <Segmented label="Which frames" value={mode} onChange={setMode} options={[{ value: "current", label: "This frame", hint: "Pause where you want" }, { value: "every", label: "Every few seconds" }, { value: "count", label: "Evenly spaced" }]} />
            {mode === "every" && <Slider label="Every" value={every} onChange={setEvery} min={0.5} max={60} step={0.5} format={(v) => `${v} s (${Math.min(500, Math.floor(src.info.duration / v) + 1)} frames)`} />}
            {mode === "count" && <Slider label="How many" value={count} onChange={setCount} min={2} max={100} format={(v) => `${v} frames`} />}
            <Segmented label="Format" value={type} onChange={setType} options={[{ value: "image/png" as ImgType, label: "PNG", hint: "Exact" }, { value: "image/jpeg" as ImgType, label: "JPG", hint: "Smaller" }, { value: "image/webp" as ImgType, label: "WebP" }]} />
            <Select label="Size" value={String(width)} onChange={(v) => setWidth(Number(v))} options={[{ value: "0", label: `Original (${res(src.info)})` }, ...[1920, 1280, 640, 320].filter((w) => w < src.info.width).map((w) => ({ value: String(w), label: `${w} px wide` }))]} />
            <button type="button" className="btn btn-primary w-full" onClick={run} disabled={progress !== null}>
              <Camera className="h-4 w-4" aria-hidden="true" /> {mode === "current" ? `Save frame at ${timeLabel(now, true)}` : "Extract frames"}
            </button>
            {progress !== null && <Progress value={progress} label="Extracting…" />}
            {error && <ErrorNote>{error}</ErrorNote>}
          </>
        )}
      </Panel>
      <div className="min-w-0 space-y-4">
        <Panel title={src ? "Video" : "Preview"}>{src ? <Stage src={src} videoRef={video} /> : <EmptyStage>Open a video, pause on a frame, and save it as an image, or pull frames out at regular times.</EmptyStage>}</Panel>
        {shots.length > 0 && (
          <Panel
            title={`Frames (${shots.length})`}
            actions={
              <>
                <button type="button" className="btn btn-primary btn-sm" onClick={zip}>
                  <Download className="h-3.5 w-3.5" aria-hidden="true" /> All as ZIP
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={clear}>
                  Clear
                </button>
              </>
            }
          >
            <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
              {shots.map((s) => (
                <li key={`${s.time}-${s.url}`} className="overflow-hidden rounded-lg bg-sunken ring-1 ring-line">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={s.url} alt={`Frame at ${timeLabel(s.time, true)}`} className="aspect-video w-full bg-black object-contain" />
                  <div className="flex items-center justify-between px-2 py-1">
                    <span className="font-mono text-[11px] text-fg-muted">{timeLabel(s.time, true)}</span>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => saveBlob(s.blob, name(s))} aria-label={`Download frame at ${timeLabel(s.time, true)}`}>
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>
    </div>
  );
}

// ── Contact sheet ───────────────────────────────────────────────────────────

function Thumbnails() {
  const state = useVideoFile();
  const src = state.src;
  const [o, setO] = useState({ cols: 4, rows: 4, width: 1600, gap: 8, stamps: true, header: true, bg: "#111111", type: "image/jpeg" as ImgType });
  const set = (p: Partial<typeof o>) => setO((c) => ({ ...c, ...p }));
  const [out, setOut] = useState<{ blob: Blob; url: string; w: number; h: number } | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  useEffect(() => () => void (out && URL.revokeObjectURL(out.url)), [out]);
  useEffect(() => setOut(null), [src, o]);

  const run = async () => {
    if (!src) return;
    setError("");
    setProgress(0);
    try {
      const i = src.info;
      const n = o.cols * o.rows;
      const cellW = Math.floor((o.width - o.gap * (o.cols + 1)) / o.cols);
      const cellH = Math.round((cellW * i.height) / i.width);
      const headH = o.header ? 64 : 0;
      const W = o.width, H = headH + o.gap + o.rows * (cellH + o.gap);
      const canvas = document.createElement("canvas");
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = o.bg;
      ctx.fillRect(0, 0, W, H);
      const light = parseInt(o.bg.slice(1, 3), 16) + parseInt(o.bg.slice(3, 5), 16) + parseInt(o.bg.slice(5, 7), 16) > 382;
      const ink = light ? "#111111" : "#f4f4f5";
      const font = getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
      if (o.header) {
        ctx.fillStyle = ink;
        ctx.font = `600 20px ${font}`;
        ctx.textBaseline = "top";
        ctx.fillText(src.file.name, o.gap + 4, 12, W - 2 * o.gap);
        ctx.font = `14px ${font}`;
        ctx.globalAlpha = 0.7;
        ctx.fillText(`${timeLabel(i.duration)} · ${res(i)} · ${i.fps ? `${+i.fps.toFixed(2)} fps · ` : ""}${codecName(i.videoCodec)}${i.audioCodec ? ` / ${codecName(i.audioCodec)}` : ""} · ${formatBytes(i.size)}`, o.gap + 4, 38, W - 2 * o.gap);
        ctx.globalAlpha = 1;
      }
      await framesAt(src.file, spread(i.duration, n), { width: even(cellW), height: even(cellH), fit: "contain" }, (frame, time, k) => {
        const x = o.gap + (k % o.cols) * (cellW + o.gap);
        const y = headH + o.gap + Math.floor(k / o.cols) * (cellH + o.gap);
        ctx.drawImage(frame as CanvasImageSource, x, y, cellW, cellH);
        if (o.stamps) {
          // Short clips need fractions of a second, or neighbouring frames all read "0:00".
          const label = timeLabel(time, src.info.duration < 60);
          ctx.font = `600 ${Math.max(11, Math.round(cellW / 16))}px ${font}`;
          const tw = ctx.measureText(label).width;
          const ph = Math.max(16, Math.round(cellW / 11));
          ctx.fillStyle = "rgba(0,0,0,0.65)";
          ctx.fillRect(x + cellW - tw - 14, y + cellH - ph - 6, tw + 10, ph);
          ctx.fillStyle = "#fff";
          ctx.textBaseline = "middle";
          ctx.fillText(label, x + cellW - tw - 9, y + cellH - 6 - ph / 2);
        }
        setProgress((k + 1) / n);
      });
      const blob = await canvasToBlob(canvas, o.type, 0.9);
      setOut({ blob, url: URL.createObjectURL(blob), w: W, h: H });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setProgress(null);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <Panel title="Sheet" bodyClassName="space-y-5">
        <OpenVideo state={state} />
        {src && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Slider label="Columns" value={o.cols} onChange={(cols) => set({ cols })} min={1} max={10} />
              <Slider label="Rows" value={o.rows} onChange={(rows) => set({ rows })} min={1} max={12} />
            </div>
            <Select label="Image width" value={String(o.width)} onChange={(v) => set({ width: Number(v) })} options={[1200, 1600, 2400, 3200].map((w) => ({ value: String(w), label: `${w} px` }))} />
            <Slider label="Spacing" value={o.gap} onChange={(gap) => set({ gap })} min={0} max={32} format={(v) => `${v} px`} />
            <Toggle label="Times on each frame" checked={o.stamps} onChange={(stamps) => set({ stamps })} />
            <Toggle label="File details at the top" checked={o.header} onChange={(header) => set({ header })} />
            <ColorField label="Background" value={o.bg} onChange={(bg) => set({ bg })} />
            <Segmented label="Format" value={o.type} onChange={(type) => set({ type })} options={[{ value: "image/jpeg" as ImgType, label: "JPG" }, { value: "image/png" as ImgType, label: "PNG" }, { value: "image/webp" as ImgType, label: "WebP" }]} />
            <button type="button" className="btn btn-primary w-full" onClick={run} disabled={progress !== null}>
              Make {o.cols * o.rows} thumbnails
            </button>
            {progress !== null && <Progress value={progress} label="Drawing frames…" />}
            {error && <ErrorNote>{error}</ErrorNote>}
          </>
        )}
      </Panel>
      <Panel title="Contact sheet" actions={out && <button type="button" className="btn btn-primary btn-sm" onClick={() => saveBlob(out.blob, `${stem(src!.file.name)}-thumbnails.${EXT[o.type]}`)}><Download className="h-3.5 w-3.5" aria-hidden="true" /> Download ({formatBytes(out.blob.size)})</button>}>
        {out ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={out.url} alt={`Contact sheet of ${o.cols * o.rows} frames`} className="w-full rounded-lg ring-1 ring-line" />
        ) : (
          <EmptyStage>{src ? "Choose the grid and press Make: frames are taken at even times across the whole video." : "Open a video to make a grid of thumbnails from it."}</EmptyStage>
        )}
      </Panel>
    </div>
  );
}

// ── Video to GIF ────────────────────────────────────────────────────────────

const GIF_MAX = 30;

function VideoToGif() {
  const state = useVideoFile();
  const src = state.src;
  const video = useRef<HTMLVideoElement>(null);
  const now = useCurrentTime(video, src);
  const [range, setRange] = useState<Range>([0, 0]);
  const [o, setO] = useState({ fps: 12, width: 480, colors: 256, loop: true, speed: 1 });
  const set = (p: Partial<typeof o>) => setO((c) => ({ ...c, ...p }));
  const [out, setOut] = useState<{ bytes: Uint8Array; url: string; frames: number; w: number; h: number } | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (src) setRange([0, Math.min(src.info.duration, 5)]);
  }, [src]);
  useEffect(() => () => void (out && URL.revokeObjectURL(out.url)), [out]);
  const len = range[1] - range[0];
  const frameCount = Math.max(1, Math.round((len / o.speed) * o.fps));

  const run = async () => {
    if (!src) return;
    setError("");
    setProgress(0);
    try {
      const { GIFEncoder, quantize, applyPalette } = await import("gifenc");
      const i = src.info;
      const w = Math.min(o.width, even(i.width));
      const h = even((w * i.height) / i.width);
      const times = Array.from({ length: frameCount }, (_, k) => range[0] + (k * o.speed) / o.fps);
      const gif = GIFEncoder();
      const scratch = document.createElement("canvas");
      scratch.width = w;
      scratch.height = h;
      const ctx = scratch.getContext("2d", { willReadFrequently: true })!;
      const delay = Math.round(1000 / o.fps);
      await framesAt(src.file, times, { width: w, height: h, fit: "fill" }, (frame, _t, k) => {
        ctx.drawImage(frame as CanvasImageSource, 0, 0, w, h);
        const data = ctx.getImageData(0, 0, w, h).data;
        const palette = quantize(data, o.colors);
        gif.writeFrame(applyPalette(data, palette), w, h, { palette, delay, repeat: o.loop ? 0 : -1 });
        setProgress((k + 1) / times.length);
      });
      gif.finish();
      const bytes = gif.bytes();
      setOut({ bytes, url: URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "image/gif" })), frames: times.length, w, h });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setProgress(null);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <Panel title="GIF" bodyClassName="space-y-5">
        <OpenVideo state={state} />
        {src && (
          <>
            <TrimControls range={range} setRange={setRange} total={src.info.duration} now={now} max={GIF_MAX} />
            <Segmented label="Frames per second" value={o.fps} onChange={(fps) => set({ fps })} options={[{ value: 8, label: "8" }, { value: 12, label: "12" }, { value: 15, label: "15" }, { value: 20, label: "20", hint: "Smoothest, largest" }]} />
            <Select label="Width" value={String(o.width)} onChange={(v) => set({ width: Number(v) })} options={[240, 320, 480, 640, 800].map((w) => ({ value: String(w), label: `${w} px` }))} />
            <Segmented label="Playback speed" value={o.speed} onChange={(speed) => set({ speed })} options={[{ value: 0.5, label: "0.5×" }, { value: 1, label: "1×" }, { value: 2, label: "2×" }]} />
            <Segmented label="Colours" value={o.colors} onChange={(colors) => set({ colors })} options={[{ value: 256, label: "256", hint: "Best" }, { value: 128, label: "128" }, { value: 64, label: "64", hint: "Smaller" }]} />
            <Toggle label="Loop forever" checked={o.loop} onChange={(loop) => set({ loop })} />
            <Note>
              {frameCount} frames. GIFs get big fast: keep clips short and narrow, or use the video itself (MP4) where the site allows it.
            </Note>
            <button type="button" className="btn btn-primary w-full" onClick={run} disabled={progress !== null || len <= 0}>
              Make GIF
            </button>
            {progress !== null && <Progress value={progress} label="Encoding frames…" />}
            {error && <ErrorNote>{error}</ErrorNote>}
          </>
        )}
      </Panel>
      <div className="min-w-0 space-y-4">
        <Panel title={src ? "Video" : "Preview"}>{src ? <Stage src={src} videoRef={video} /> : <EmptyStage>Open a video, pick a few seconds, and turn them into an animated GIF.</EmptyStage>}</Panel>
        {out && (
          <Panel title="GIF">
            <div className="space-y-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={out.url} alt="Animated GIF result" className="mx-auto max-w-full rounded-lg ring-1 ring-line" style={{ width: out.w }} />
              <ResultFile name={`${stem(src!.file.name)}.gif`} bytes={out.bytes} type="image/gif" extra={`${out.w} × ${out.h}, ${out.frames} frames`} />
            </div>
          </Panel>
        )}
      </div>
    </div>
  );
}

// ── Extract audio ───────────────────────────────────────────────────────────

function ExtractAudio() {
  const state = useVideoFile();
  const src = state.src;
  const video = useRef<HTMLVideoElement>(null);
  const now = useCurrentTime(video, src);
  const [part, setPart] = useState(false);
  const [range, setRange] = useState<Range>([0, 0]);
  const [format, setFormat] = useState<AudioFormat | "original">("mp3");
  const [kbpsOut, setKbps] = useState(192);
  const [fades, setFades] = useState(false);
  const [out, setOut] = useState<Converted | null>(null);
  const [progress, setProgress] = useState<{ p: number; label: string } | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (src) setRange([0, src.info.duration]);
  }, [src]);
  useEffect(() => setOut(null), [src, part, range, format, kbpsOut, fades]);
  const orig = src?.info.audioCodec;
  const origExt = orig === "aac" ? "M4A" : orig === "opus" || orig === "vorbis" ? "Ogg/WebM" : orig === "mp3" ? "MP3" : orig?.toUpperCase();

  const run = async () => {
    if (!src) return;
    setError("");
    setProgress({ p: 0, label: "Reading the soundtrack…" });
    await nextPaint();
    try {
      const trim = part ? { start: range[0], end: range[1] } : undefined;
      if (format === "original") {
        const { Output, BufferTarget, Conversion, Mp4OutputFormat, OggOutputFormat, Mp3OutputFormat, WebMOutputFormat, FlacOutputFormat } = await import("mediabunny");
        const { openInput } = await import("@/lib/media/video");
        const fmt = orig === "aac" ? new Mp4OutputFormat() : orig === "mp3" ? new Mp3OutputFormat() : orig === "vorbis" ? new OggOutputFormat() : orig === "opus" ? new WebMOutputFormat() : orig === "flac" ? new FlacOutputFormat() : new Mp4OutputFormat();
        const input = await openInput(src.file);
        try {
          const output = new Output({ format: fmt, target: new BufferTarget() });
          const conv = await Conversion.init({ input, output, trim, video: { discard: true }, showWarnings: false });
          if (!conv.isValid) throw new Error("The soundtrack can't be copied as it is; choose MP3 or WAV instead.");
          conv.onProgress = (p) => setProgress({ p, label: "Copying…" });
          await conv.execute();
          const ext = orig === "aac" ? "m4a" : orig === "opus" ? "webm" : fmt.fileExtension.replace(/^\./, "");
          setOut({ bytes: new Uint8Array(output.target.buffer!), mime: orig === "aac" ? "audio/mp4" : orig === "opus" ? "audio/webm" : fmt.mimeType, ext, dropped: [] });
        } finally {
          input.dispose();
        }
        return;
      }
      let pcm = await decodeSoundtrack(src.file, trim?.start, trim?.end);
      if (!pcm) throw new Error(src.info.audioCodec ? "This browser can't decode this video's sound." : "This video has no sound track.");
      if (fades) pcm = fade(pcm, 1, 2, "smooth");
      setProgress({ p: 0.6, label: format === "mp3" ? "Encoding MP3…" : "Saving WAV…" });
      await nextPaint();
      const enc = await encodeAudio(pcm, format, kbpsOut);
      setOut({ bytes: enc.bytes, mime: enc.type, ext: enc.ext, dropped: [] });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setProgress(null);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <Panel title="Soundtrack" bodyClassName="space-y-5">
        <OpenVideo state={state} />
        {src && (
          <>
            {!src.info.audioCodec && <ErrorNote>This video has no sound track.</ErrorNote>}
            <Toggle label="Only part of it" checked={part} onChange={setPart} />
            {part && <TrimControls range={range} setRange={setRange} total={src.info.duration} now={now} />}
            <Segmented
              label="Save as"
              value={format}
              onChange={setFormat}
              options={[
                { value: "mp3" as const, label: "MP3", hint: "Plays everywhere" },
                { value: "wav16" as const, label: "WAV", hint: "Lossless, for editing" },
                ...(orig ? [{ value: "original" as const, label: `Original (${origExt})`, hint: "Copied, no quality loss" }] : []),
              ]}
            />
            {format === "mp3" && <Segmented label="MP3 quality" value={kbpsOut} onChange={setKbps} options={[{ value: 128, label: "128 kbps" }, { value: 192, label: "192 kbps" }, { value: 320, label: "320 kbps" }]} />}
            {format !== "original" && <Toggle label="Fade in and out" hint="1 s in, 2 s out" checked={fades} onChange={setFades} />}
            <button type="button" className="btn btn-primary w-full" onClick={run} disabled={!!progress || !src.info.audioCodec}>
              <Scissors className="h-4 w-4" aria-hidden="true" /> Extract audio
            </button>
            {progress && <Progress value={progress.p} label={progress.label} />}
            {error && <ErrorNote>{error}</ErrorNote>}
          </>
        )}
      </Panel>
      <div className="min-w-0 space-y-4">
        <Panel title={src ? "Video" : "Preview"}>{src ? <Stage src={src} videoRef={video} /> : <EmptyStage>Open a video to save its sound as MP3 or WAV.</EmptyStage>}</Panel>
        {out && (
          <Panel title="Audio">
            <ResultVideo out={out} name={`${stem(src!.file.name)}.${out.ext}`} original={src!.info.size} kind="audio" />
          </Panel>
        )}
      </div>
    </div>
  );
}

export default function VideoTools({ tool: t }: { tool: ToolDef }) {
  switch (t.slug) {
    case "video-inspector":
      return <Inspector />;
    case "video-frames":
      return <Frames />;
    case "video-thumbnails":
      return <Thumbnails />;
    case "video-to-gif":
      return <VideoToGif />;
    case "extract-audio":
      return <ExtractAudio />;
    default: {
      // "mp4-to-mp3" and friends: Extract audio, which saves MP3 by default.
      if (audioPairBySlug(t.slug)) return <ExtractAudio />;
      const spec = CONVERT_TOOLS[t.slug];
      return spec ? <ConvertStudio t={spec} /> : null;
    }
  }
}

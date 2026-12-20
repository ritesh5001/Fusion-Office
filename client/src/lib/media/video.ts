/**
 * Video in the browser with Mediabunny and WebCodecs: read a file's details,
 * convert it (trim, crop, resize, rotate, compress, change container or speed)
 * and pull frames out as images. Browser-only; loaded by the video widgets on
 * demand. Nothing leaves the device.
 */
import type { ConversionVideoOptions, Input as MbInput, OutputFormat, Quality } from "mediabunny";
import { changeTempo, type Pcm } from "@/lib/tools/engines/audio";
import { toAudioBuffer } from "./audioIo";

const mb = () => import("mediabunny");

export const webCodecsReady = () => typeof window !== "undefined" && "VideoDecoder" in window && "VideoEncoder" in window;
export const NO_WEBCODECS = "This browser can't edit video yet. Use a current Chrome, Edge or Safari, or Firefox 130 or later, on a computer or phone.";

export async function openInput(file: Blob): Promise<MbInput> {
  const { Input, BlobSource, ALL_FORMATS } = await mb();
  return new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
}

export interface VideoInfo {
  format: string;
  mime: string;
  duration: number;
  size: number;
  /** Shown size, after rotation. */
  width: number;
  height: number;
  codedWidth: number;
  codedHeight: number;
  rotation: number;
  fps: number | null;
  constantFps: boolean;
  videoCodec: string | null;
  videoCodecString: string | null;
  videoBitrate: number | null;
  hdr: boolean;
  audioCodec: string | null;
  audioCodecString: string | null;
  sampleRate: number | null;
  channels: number | null;
  audioBitrate: number | null;
  canDecodeVideo: boolean;
  canDecodeAudio: boolean;
  tracks: number;
  tags: Record<string, string>;
}

export async function probeVideo(file: File): Promise<VideoInfo> {
  const input = await openInput(file);
  try {
    const [format, mime, duration] = await Promise.all([input.getFormat(), input.getMimeType().catch(() => file.type), input.computeDuration()]);
    const v = await input.getPrimaryVideoTrack();
    const a = await input.getPrimaryAudioTrack();
    const fpsInfo = v ? await v.computeFrameRateMetrics().catch(() => null) : null;
    const tags = await input.getMetadataTags().catch(() => ({}) as Awaited<ReturnType<MbInput["getMetadataTags"]>>);
    const t: Record<string, string> = {};
    if (tags.title) t.Title = tags.title;
    if (tags.artist) t.Artist = tags.artist;
    if (tags.comment) t.Comment = tags.comment;
    if (tags.description) t.Description = tags.description;
    if (tags.creationTime) t.Created = tags.creationTime.toISOString().replace("T", " ").slice(0, 19) + " UTC";
    else if (tags.date) t.Date = tags.date.toISOString().slice(0, 10);
    const all = await input.getTracks();
    return {
      format: format.name,
      mime,
      duration,
      size: file.size,
      width: v ? await v.getDisplayWidth() : 0,
      height: v ? await v.getDisplayHeight() : 0,
      codedWidth: v ? await v.getCodedWidth() : 0,
      codedHeight: v ? await v.getCodedHeight() : 0,
      rotation: v ? await v.getRotation() : 0,
      fps: fpsInfo?.bestGuessFrameRate ?? null,
      constantFps: fpsInfo?.frameRateIsConstant ?? true,
      videoCodec: v ? await v.getCodec() : null,
      videoCodecString: v ? await v.getCodecParameterString().catch(() => null) : null,
      videoBitrate: v ? ((await v.getAverageBitrate().catch(() => null)) ?? (await v.computePacketStats(200).then((s) => s.averageBitrate).catch(() => null))) : null,
      hdr: v ? await v.hasHighDynamicRange().catch(() => false) : false,
      audioCodec: a ? await a.getCodec() : null,
      audioCodecString: a ? await a.getCodecParameterString().catch(() => null) : null,
      sampleRate: a ? await a.getSampleRate() : null,
      channels: a ? await a.getNumberOfChannels() : null,
      audioBitrate: a ? ((await a.getAverageBitrate().catch(() => null)) ?? (await a.computePacketStats(200).then((s) => s.averageBitrate).catch(() => null))) : null,
      canDecodeVideo: v ? await v.canDecode() : false,
      canDecodeAudio: a ? await a.canDecode() : false,
      tracks: all.length,
      tags: t,
    };
  } finally {
    input.dispose();
  }
}

export type Container = "mp4" | "webm" | "mov" | "mkv" | "ts";

export const CONTAINERS: { value: Container; label: string; hint: string }[] = [
  { value: "mp4", label: "MP4", hint: "Plays everywhere" },
  { value: "webm", label: "WebM", hint: "Web, open codecs" },
  { value: "mov", label: "MOV", hint: "Apple, editors" },
  { value: "mkv", label: "MKV", hint: "Any codec" },
  { value: "ts", label: "TS", hint: "MPEG transport stream" },
];

export async function makeFormat(c: Container): Promise<OutputFormat> {
  const m = await mb();
  if (c === "webm") return new m.WebMOutputFormat();
  if (c === "mkv") return new m.MkvOutputFormat();
  if (c === "mov") return new m.MovOutputFormat({ fastStart: "in-memory" });
  if (c === "ts") return new m.MpegTsOutputFormat();
  return new m.Mp4OutputFormat({ fastStart: "in-memory" });
}

/** MP4 for MP4/MOV-style inputs, WebM for WebM, else MP4. */
export function containerOf(info: Pick<VideoInfo, "format">): Container {
  const f = info.format.toLowerCase();
  if (f.includes("webm")) return "webm";
  if (f.includes("matroska") || f.includes("mkv")) return "mkv";
  if (f.includes("quicktime") || f.includes("mov")) return "mov";
  if (f.includes("mpeg-ts") || f.includes("transport")) return "ts";
  return "mp4";
}

export type QualityName = "very-low" | "low" | "medium" | "high" | "very-high";

export async function quality(q: QualityName): Promise<Quality> {
  const m = await mb();
  return { "very-low": m.QUALITY_VERY_LOW, low: m.QUALITY_LOW, medium: m.QUALITY_MEDIUM, high: m.QUALITY_HIGH, "very-high": m.QUALITY_VERY_HIGH }[q];
}

export interface ConvertOptions {
  container: Container;
  trim?: { start: number; end: number };
  /** Re-encode so cuts land exactly (else cut at the nearest keyframes, no quality loss). */
  exact?: boolean;
  video?: ConversionVideoOptions;
  audio?: { discard?: boolean; bitrate?: number | Quality; codec?: string };
}

export interface Converted {
  bytes: Uint8Array;
  mime: string;
  ext: string;
  /** Tracks the output couldn't carry, in words. */
  dropped: string[];
}

const reasonText = (r: string) =>
  ({
    undecodable_source_codec: "this browser can't decode it",
    no_encodable_target_codec: "this browser can't encode it for that format",
    discarded_by_user: "",
    max_track_count_reached: "the format holds no more tracks",
    max_track_count_of_type_reached: "the format holds no more tracks of that kind",
    unknown_source_codec: "its codec is unknown",
  })[r] ?? r.replace(/_/g, " ");

export async function convertVideo(file: File, o: ConvertOptions, onProgress?: (p: number) => void): Promise<Converted> {
  if (!webCodecsReady()) throw new Error(NO_WEBCODECS);
  const { Output, BufferTarget, Conversion } = await mb();
  const input = await openInput(file);
  try {
    const format = await makeFormat(o.container);
    const output = new Output({ format, target: new BufferTarget() });
    const conversion = await Conversion.init({
      input,
      output,
      trim: o.trim,
      copy: o.exact ? false : undefined,
      video: o.video,
      audio: o.audio?.discard ? { discard: true } : { bitrate: o.audio?.bitrate, ...(o.audio?.codec ? { codec: o.audio.codec as never } : {}) },
      showWarnings: false,
    });
    const dropped = conversion.discardedTracks.filter((d) => d.reason !== "discarded_by_user").map((d) => `The ${d.track.isVideoTrack() ? "video" : "audio"} track was left out: ${reasonText(d.reason)}.`);
    if (!conversion.isValid) throw new Error(dropped.join(" ") || "This video can't be converted in this browser.");
    if (onProgress) conversion.onProgress = (p) => onProgress(p);
    await conversion.execute();
    return { bytes: new Uint8Array(output.target.buffer!), mime: format.mimeType, ext: format.fileExtension.replace(/^\./, ""), dropped };
  } finally {
    input.dispose();
  }
}

/** Decodes the soundtrack (optionally a range) to samples. */
export async function decodeSoundtrack(file: Blob, start?: number, end?: number): Promise<Pcm | null> {
  const { AudioBufferSink } = await mb();
  const input = await openInput(file);
  try {
    const a = await input.getPrimaryAudioTrack();
    if (!a || !(await a.canDecode())) return null;
    const chunks: AudioBuffer[] = [];
    for await (const { buffer, timestamp } of new AudioBufferSink(a).buffers(start, end)) {
      // The first and last chunks can reach past the range; keep only the part inside it.
      const s = start != null ? Math.max(0, Math.round((start - timestamp) * buffer.sampleRate)) : 0;
      const e = end != null ? Math.min(buffer.length, Math.round((end - timestamp) * buffer.sampleRate)) : buffer.length;
      if (e <= s) continue;
      if (s === 0 && e === buffer.length) chunks.push(buffer);
      else {
        const part = new AudioBuffer({ length: e - s, numberOfChannels: buffer.numberOfChannels, sampleRate: buffer.sampleRate });
        for (let c = 0; c < buffer.numberOfChannels; c++) part.copyToChannel(buffer.getChannelData(c).subarray(s, e), c);
        chunks.push(part);
      }
    }
    if (!chunks.length) return null;
    const ch = Math.max(...chunks.map((b) => b.numberOfChannels));
    const total = chunks.reduce((n, b) => n + b.length, 0);
    const channels = Array.from({ length: ch }, () => new Float32Array(total));
    let o = 0;
    for (const b of chunks) {
      for (let c = 0; c < ch; c++) channels[c].set(b.getChannelData(Math.min(c, b.numberOfChannels - 1)), o);
      o += b.length;
    }
    return { sampleRate: chunks[0].sampleRate, channels };
  } finally {
    input.dispose();
  }
}

/**
 * Plays the video faster or slower. Frames are re-timed; the sound is
 * time-stretched so voices keep their pitch (or dropped).
 */
export async function changeVideoSpeed(file: File, o: { speed: number; container: Container; keepAudio: boolean; quality: QualityName }, onProgress?: (p: number, label: string) => void): Promise<Converted> {
  if (!webCodecsReady()) throw new Error(NO_WEBCODECS);
  const m = await mb();
  const format = await makeFormat(o.container);
  const output = new m.Output({ format, target: new m.BufferTarget() });
  const dropped: string[] = [];
  let audio: { source: InstanceType<typeof m.AudioBufferSource>; pcm: Pcm } | null = null;
  if (o.keepAudio) {
    onProgress?.(0, "Reading the sound…");
    const pcm = await decodeSoundtrack(file);
    if (pcm) {
      onProgress?.(0, "Changing the sound's tempo…");
      await new Promise((r) => setTimeout(r, 0));
      const stretched = changeTempo(pcm, o.speed);
      const codec = await m.getFirstEncodableAudioCodec(format.getSupportedAudioCodecs(), { numberOfChannels: Math.min(2, stretched.channels.length), sampleRate: stretched.sampleRate });
      if (codec) {
        const source = new m.AudioBufferSource({ codec, bitrate: m.QUALITY_HIGH });
        output.addAudioTrack(source);
        audio = { source, pcm: { ...stretched, channels: stretched.channels.slice(0, 2) } };
      } else dropped.push("The sound was left out: this browser can't encode audio for that format.");
    }
  }
  const input = await openInput(file);
  try {
    const conversion = await m.Conversion.init({
      input,
      output,
      composable: true,
      audio: { discard: true },
      video: {
        forceTranscode: true,
        bitrate: await quality(o.quality),
        process: (sample) => {
          sample.setTimestamp(sample.timestamp / o.speed);
          sample.setDuration(sample.duration / o.speed);
          return sample;
        },
      },
      showWarnings: false,
    });
    if (!conversion.isValid) throw new Error("This video can't be converted in this browser.");
    conversion.onProgress = (p) => onProgress?.(p, "Re-timing the video…");
    await output.start();
    await Promise.all([
      conversion.execute(),
      (async () => {
        if (!audio) return;
        await audio.source.add(toAudioBuffer(audio.pcm));
        audio.source.close();
      })(),
    ]);
    await output.finalize();
    return { bytes: new Uint8Array(output.target.buffer!), mime: format.mimeType, ext: format.fileExtension.replace(/^\./, ""), dropped };
  } finally {
    input.dispose();
  }
}

/** Draws frames at the given times; calls back with each as a canvas. */
export async function framesAt(file: File, times: number[], opts: { width?: number; height?: number; fit?: "fill" | "contain" | "cover" }, each: (canvas: HTMLCanvasElement | OffscreenCanvas, time: number, index: number) => void | Promise<void>) {
  if (!("VideoDecoder" in window)) throw new Error(NO_WEBCODECS);
  const { CanvasSink } = await mb();
  const input = await openInput(file);
  try {
    const v = await input.getPrimaryVideoTrack();
    if (!v) throw new Error("This file has no video track.");
    if (!(await v.canDecode())) throw new Error("This browser can't decode this video's codec.");
    const sink = new CanvasSink(v, { width: opts.width, height: opts.height, fit: opts.fit ?? (opts.width && opts.height ? "contain" : undefined), poolSize: 0 });
    let i = 0;
    for await (const frame of sink.canvasesAtTimestamps(times)) {
      if (frame) await each(frame.canvas, times[i], i);
      i++;
    }
  } finally {
    input.dispose();
  }
}

export async function canvasToBlob(c: HTMLCanvasElement | OffscreenCanvas, type: "image/png" | "image/jpeg" | "image/webp", q = 0.92): Promise<Blob> {
  if ("convertToBlob" in c) return c.convertToBlob({ type, quality: q });
  return new Promise((resolve, reject) => (c as HTMLCanvasElement).toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't save the frame"))), type, q));
}

/** Evenly spaced times across a clip, avoiding the very first and last frames. */
export function spread(duration: number, count: number, from = 0, to = duration): number[] {
  const len = Math.max(0, to - from);
  return Array.from({ length: count }, (_, i) => from + (len * (i + 0.5)) / count);
}

/**
 * Getting audio in and out of the browser: decode any audio or video file to
 * samples (Mediabunny first, so the file's own sample rate is kept; the Web
 * Audio decoder as a fallback), play samples, and save them as WAV or MP3.
 * Browser-only; loaded by the audio widgets on demand.
 */
import { encodeWav, type Pcm, type WavBits } from "@/lib/tools/engines/audio";

const mb = () => import("mediabunny");

export interface DecodedAudio {
  pcm: Pcm;
  /** Container and codec as read from the file, when known. */
  format?: string;
  codec?: string;
}

/** Joins decoded chunks into one array per channel. */
function concat(chunks: AudioBuffer[]): Pcm {
  const sampleRate = chunks[0].sampleRate;
  const ch = Math.max(...chunks.map((b) => b.numberOfChannels));
  const total = chunks.reduce((a, b) => a + b.length, 0);
  const channels = Array.from({ length: ch }, () => new Float32Array(total));
  let o = 0;
  for (const b of chunks) {
    for (let c = 0; c < ch; c++) channels[c].set(b.getChannelData(Math.min(c, b.numberOfChannels - 1)), o);
    o += b.length;
  }
  return { sampleRate, channels };
}

export async function decodeAudio(file: Blob): Promise<DecodedAudio> {
  let format: string | undefined, codec: string | undefined;
  try {
    const { Input, BlobSource, ALL_FORMATS, AudioBufferSink } = await mb();
    const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
    format = (await input.getFormat()).name;
    const track = await input.getPrimaryAudioTrack();
    if (!track) throw Object.assign(new Error("This file has no audio track."), { final: true });
    codec = (await track.getCodec()) ?? undefined;
    if (await track.canDecode()) {
      const chunks: AudioBuffer[] = [];
      for await (const { buffer } of new AudioBufferSink(track).buffers()) chunks.push(buffer);
      input.dispose();
      if (chunks.length) return { pcm: concat(chunks), format, codec };
    }
    input.dispose();
  } catch (e) {
    if ((e as { final?: boolean }).final) throw e;
  }
  // Fallback: the browser's own decoder (resamples to the device rate).
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx();
  try {
    const buf = await ctx.decodeAudioData(await file.arrayBuffer());
    return { pcm: concat([buf]), format, codec };
  } catch {
    throw new Error("This browser can't decode that file. Try MP3, WAV, M4A, Ogg, FLAC or WebM.");
  } finally {
    ctx.close().catch(() => {});
  }
}

export function toAudioBuffer(p: Pcm): AudioBuffer {
  const n = p.channels[0]?.length ?? 0;
  const buf = new AudioBuffer({ length: Math.max(1, n), numberOfChannels: p.channels.length, sampleRate: p.sampleRate });
  p.channels.forEach((c, i) => buf.copyToChannel(c as Float32Array<ArrayBuffer>, i));
  return buf;
}

export type AudioFormat = "wav16" | "wav24" | "wav32" | "mp3";

export const AUDIO_FORMATS: { value: AudioFormat; label: string; hint: string }[] = [
  { value: "mp3", label: "MP3", hint: "Small, plays everywhere" },
  { value: "wav16", label: "WAV 16-bit", hint: "CD quality, lossless" },
  { value: "wav24", label: "WAV 24-bit", hint: "For further editing" },
  { value: "wav32", label: "WAV 32-bit float", hint: "Studio, no clipping" },
];

/** MP3 sample rates LAME accepts; anything else is resampled to the closest one. */
const MP3_RATES = [8000, 11025, 12000, 16000, 22050, 24000, 32000, 44100, 48000];

/** Encodes samples as a file. MP3 uses a LAME build (WASM in a worker) unless the browser can encode MP3 itself. */
export async function encodeAudio(p: Pcm, format: AudioFormat, mp3Kbps = 192): Promise<{ bytes: Uint8Array; type: string; ext: string }> {
  if (format !== "mp3") {
    const bits = ({ wav16: 16, wav24: 24, wav32: 32 } as const)[format] as WavBits;
    return { bytes: encodeWav(p, bits), type: "audio/wav", ext: "wav" };
  }
  const { Output, Mp3OutputFormat, BufferTarget, AudioBufferSource, canEncodeAudio } = await mb();
  if (!(await canEncodeAudio("mp3"))) {
    const { registerMp3Encoder } = await import("@mediabunny/mp3-encoder");
    registerMp3Encoder();
  }
  let pcm = p;
  if (!MP3_RATES.includes(p.sampleRate)) {
    const { resample } = await import("@/lib/tools/engines/audio");
    pcm = resample(p, MP3_RATES.reduce((a, r) => (Math.abs(r - p.sampleRate) < Math.abs(a - p.sampleRate) ? r : a)));
  }
  if (pcm.channels.length > 2) pcm = { ...pcm, channels: pcm.channels.slice(0, 2) };
  const output = new Output({ format: new Mp3OutputFormat(), target: new BufferTarget() });
  const source = new AudioBufferSource({ codec: "mp3", bitrate: mp3Kbps * 1000 });
  output.addAudioTrack(source);
  await output.start();
  await source.add(toAudioBuffer(pcm));
  source.close();
  await output.finalize();
  return { bytes: new Uint8Array(output.target.buffer!), type: "audio/mpeg", ext: "mp3" };
}

/** Plays samples through Web Audio, with a playhead you can read each frame. */
export class Player {
  private ctx: AudioContext | null = null;
  private node: AudioBufferSourceNode | null = null;
  private cache = new WeakMap<Pcm, AudioBuffer>();
  private startedAt = 0;
  private offset = 0;
  private until = 0;
  playing = false;
  onEnd: (() => void) | null = null;

  private context() {
    if (!this.ctx) this.ctx = new AudioContext();
    return this.ctx;
  }

  private buffer(p: Pcm) {
    let b = this.cache.get(p);
    if (!b) {
      b = toAudioBuffer(p);
      this.cache.set(p, b);
    }
    return b;
  }

  /** Plays from `from` to `to` seconds (to the end if omitted). */
  play(p: Pcm, from = 0, to?: number, loop = false) {
    this.stop();
    const ctx = this.context();
    ctx.resume().catch(() => {});
    const node = ctx.createBufferSource();
    node.buffer = this.buffer(p);
    node.connect(ctx.destination);
    const end = Math.min(to ?? node.buffer.duration, node.buffer.duration);
    if (loop) {
      node.loop = true;
      node.loopStart = from;
      node.loopEnd = end;
      node.start(0, from);
    } else node.start(0, from, Math.max(0, end - from));
    node.onended = () => {
      if (this.node !== node) return;
      this.playing = false;
      this.node = null;
      this.onEnd?.();
    };
    this.node = node;
    this.startedAt = ctx.currentTime;
    this.offset = from;
    this.until = end;
    this.playing = true;
  }

  /** Where the playhead is, in seconds. */
  position(): number {
    if (!this.playing || !this.ctx || !this.node) return this.offset;
    const t = this.offset + (this.ctx.currentTime - this.startedAt);
    if (this.node.loop) {
      const len = this.until - this.offset;
      return len > 0 ? this.offset + ((t - this.offset) % len) : this.offset;
    }
    return Math.min(t, this.until);
  }

  stop() {
    if (this.node) {
      const n = this.node;
      this.node = null;
      try {
        n.stop();
      } catch {
        /* already stopped */
      }
    }
    this.playing = false;
  }

  dispose() {
    this.stop();
    this.ctx?.close().catch(() => {});
    this.ctx = null;
  }
}

export interface AudioProbe {
  format?: string;
  mime?: string;
  codec?: string;
  codecString?: string;
  sampleRate?: number;
  channels?: number;
  duration?: number;
  bitrate?: number | null;
  tags: Record<string, string>;
  cover?: { data: Uint8Array; type: string };
}

/** Container, codec, rate and tags (title, artist, cover art…) without decoding the audio. */
export async function probeAudio(file: Blob): Promise<AudioProbe> {
  const { Input, BlobSource, ALL_FORMATS } = await mb();
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const out: AudioProbe = { tags: {} };
  try {
    out.format = (await input.getFormat()).name;
    out.mime = await input.getMimeType().catch(() => undefined);
    const track = await input.getPrimaryAudioTrack();
    if (track) {
      out.codec = (await track.getCodec()) ?? undefined;
      out.codecString = (await track.getCodecParameterString()) ?? undefined;
      out.sampleRate = await track.getSampleRate();
      out.channels = await track.getNumberOfChannels();
      out.duration = await track.computeDuration();
      out.bitrate = (await track.getAverageBitrate().catch(() => null)) ?? (await track.getBitrate().catch(() => null));
    }
    const t = await input.getMetadataTags().catch(() => ({}) as Awaited<ReturnType<typeof input.getMetadataTags>>);
    const put = (k: string, v: unknown) => v != null && v !== "" && (out.tags[k] = v instanceof Date ? (v.getUTCMonth() || v.getUTCDate() > 1 ? v.toISOString().slice(0, 10) : String(v.getUTCFullYear())) : String(v));
    put("Title", t.title);
    put("Artist", t.artist);
    put("Album", t.album);
    put("Album artist", t.albumArtist);
    put("Track", t.trackNumber ? `${t.trackNumber}${t.tracksTotal ? ` of ${t.tracksTotal}` : ""}` : null);
    put("Disc", t.discNumber ? `${t.discNumber}${t.discsTotal ? ` of ${t.discsTotal}` : ""}` : null);
    put("Year / date", t.date);
    put("Genre", t.genre);
    put("BPM", t.beatsPerMinute);
    put("Comment", t.comment);
    put("Description", t.description);
    const img = t.images?.find((i) => i.kind === "coverFront") ?? t.images?.[0];
    if (img) out.cover = { data: img.data, type: img.mimeType };
  } finally {
    input.dispose();
  }
  return out;
}

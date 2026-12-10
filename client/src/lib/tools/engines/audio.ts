/**
 * Audio editing on raw samples: one Float32Array per channel at a sample rate.
 * No Web Audio here, so every operation runs (and is tested) in Node too; the
 * audio widgets decode files into this shape and play or encode the result.
 */

export interface Pcm {
  sampleRate: number;
  /** One array per channel, all the same length, samples in -1…1. */
  channels: Float32Array[];
}

export const frames = (p: Pcm) => p.channels[0]?.length ?? 0;
export const duration = (p: Pcm) => frames(p) / p.sampleRate;
export const dbToGain = (db: number) => Math.pow(10, db / 20);
export const gainToDb = (g: number) => (g > 0 ? 20 * Math.log10(g) : -Infinity);
const clampIndex = (i: number, n: number) => Math.max(0, Math.min(n, Math.round(i)));
const map = (p: Pcm, f: (c: Float32Array, k: number) => Float32Array): Pcm => ({ sampleRate: p.sampleRate, channels: p.channels.map(f) });

/** "1:02.35" style, or "0.42 s" under a second. */
export function timeLabel(seconds: number, precise = false): string {
  if (!Number.isFinite(seconds)) return "–";
  const s = Math.max(0, seconds);
  const m = Math.floor(s / 60);
  const rest = s - m * 60;
  const sec = precise ? rest.toFixed(2).padStart(5, "0") : String(Math.floor(rest)).padStart(2, "0");
  const h = Math.floor(m / 60);
  return h ? `${h}:${String(m % 60).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

/** Reads "90", "1:30", "1:30.5" or "0:01:30" as seconds; NaN if unreadable. */
export function parseTime(text: string): number {
  const t = text.trim();
  if (!t) return NaN;
  if (!/^\d+(:\d{1,2}){0,2}(\.\d+)?$/.test(t)) return NaN;
  return t.split(":").reduce((acc, part) => acc * 60 + Number(part), 0);
}

// ── WAV ─────────────────────────────────────────────────────────────────────

export type WavBits = 16 | 24 | 32;

/** Encodes as WAV: 16- or 24-bit integer PCM, or 32-bit float. */
export function encodeWav(p: Pcm, bits: WavBits = 16): Uint8Array {
  const n = frames(p);
  const ch = p.channels.length;
  const bytes = bits / 8;
  const dataSize = n * ch * bytes;
  const out = new Uint8Array(44 + dataSize);
  const v = new DataView(out.buffer);
  const tag = (o: number, s: string) => [...s].forEach((c, i) => (out[o + i] = c.charCodeAt(0)));
  tag(0, "RIFF");
  v.setUint32(4, 36 + dataSize, true);
  tag(8, "WAVE");
  tag(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, bits === 32 ? 3 : 1, true);
  v.setUint16(22, ch, true);
  v.setUint32(24, p.sampleRate, true);
  v.setUint32(28, p.sampleRate * ch * bytes, true);
  v.setUint16(32, ch * bytes, true);
  v.setUint16(34, bits, true);
  tag(36, "data");
  v.setUint32(40, dataSize, true);
  let o = 44;
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < ch; c++) {
      const s = Math.max(-1, Math.min(1, p.channels[c][i]));
      if (bits === 32) v.setFloat32(o, s, true);
      else if (bits === 16) v.setInt16(o, Math.round(s < 0 ? s * 32768 : s * 32767), true);
      else {
        const x = Math.round(s < 0 ? s * 8388608 : s * 8388607);
        out[o] = x & 0xff;
        out[o + 1] = (x >> 8) & 0xff;
        out[o + 2] = (x >> 16) & 0xff;
      }
      o += bytes;
    }
  }
  return out;
}

/** Decodes PCM or float WAV (8/16/24/32-bit). Throws on anything else. */
export function decodeWav(bytes: Uint8Array): Pcm {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const str = (o: number) => String.fromCharCode(bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]);
  if (str(0) !== "RIFF" || str(8) !== "WAVE") throw new Error("Not a WAV file");
  let o = 12;
  let fmt: { format: number; ch: number; rate: number; bits: number } | null = null;
  while (o + 8 <= bytes.length) {
    const id = str(o);
    const size = v.getUint32(o + 4, true);
    if (id === "fmt ") {
      let format = v.getUint16(o + 8, true);
      if (format === 0xfffe && size >= 26) format = v.getUint16(o + 32, true);
      fmt = { format, ch: v.getUint16(o + 10, true), rate: v.getUint32(o + 12, true), bits: v.getUint16(o + 22, true) };
    } else if (id === "data" && fmt) {
      const bps = fmt.bits / 8;
      const end = Math.min(bytes.length, o + 8 + size);
      const n = Math.floor((end - o - 8) / (bps * fmt.ch));
      const channels = Array.from({ length: fmt.ch }, () => new Float32Array(n));
      let p = o + 8;
      for (let i = 0; i < n; i++)
        for (let c = 0; c < fmt.ch; c++) {
          let s: number;
          if (fmt.format === 3) s = fmt.bits === 64 ? v.getFloat64(p, true) : v.getFloat32(p, true);
          else if (fmt.bits === 8) s = (bytes[p] - 128) / 128;
          else if (fmt.bits === 16) s = v.getInt16(p, true) / 32768;
          else if (fmt.bits === 24) s = (((bytes[p + 2] << 24) | (bytes[p + 1] << 16) | (bytes[p] << 8)) >> 8) / 8388608;
          else s = v.getInt32(p, true) / 2147483648;
          channels[c][i] = s;
          p += bps;
        }
      return { sampleRate: fmt.rate, channels };
    }
    o += 8 + size + (size & 1);
  }
  throw new Error("The WAV file has no audio data");
}

// ── Measuring ───────────────────────────────────────────────────────────────

export interface Levels {
  peak: number;
  peakDb: number;
  rmsDb: number;
  /** Samples at or beyond full scale (counted across channels). */
  clipped: number;
  dcOffset: number;
  /** Integrated loudness (ITU-R BS.1770 / EBU R128), LUFS. */
  lufs: number;
}

export function levels(p: Pcm): Levels {
  let peak = 0, sum = 0, clipped = 0, dc = 0;
  const n = frames(p);
  for (const c of p.channels)
    for (let i = 0; i < n; i++) {
      const s = c[i];
      const a = Math.abs(s);
      if (a > peak) peak = a;
      if (a >= 0.9999) clipped++;
      sum += s * s;
      dc += s;
    }
  const count = n * p.channels.length || 1;
  return { peak, peakDb: gainToDb(peak), rmsDb: gainToDb(Math.sqrt(sum / count)), clipped, dcOffset: dc / count, lufs: loudness(p) };
}

type Biquad = { b: [number, number, number]; a: [number, number, number] };

/** The two K-weighting filters of BS.1770 for a sample rate (same maths as libebur128). */
function kWeighting(sr: number): [Biquad, Biquad] {
  let f0 = 1681.974450955533, G = 3.999843853973347, Q = 0.7071752369554196;
  let K = Math.tan((Math.PI * f0) / sr);
  const Vh = Math.pow(10, G / 20), Vb = Math.pow(Vh, 0.4996667741545416);
  let a0 = 1 + K / Q + K * K;
  const shelf: Biquad = { b: [(Vh + (Vb * K) / Q + K * K) / a0, (2 * (K * K - Vh)) / a0, (Vh - (Vb * K) / Q + K * K) / a0], a: [1, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0] };
  f0 = 38.13547087602444;
  Q = 0.5003270373238773;
  K = Math.tan((Math.PI * f0) / sr);
  a0 = 1 + K / Q + K * K;
  const hp: Biquad = { b: [1, -2, 1], a: [1, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0] };
  return [shelf, hp];
}

function filter(x: Float32Array, { b, a }: Biquad): Float32Array {
  const y = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = b[0] * x[i] + b[1] * x1 + b[2] * x2 - a[1] * y1 - a[2] * y2;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = v;
    y[i] = v;
  }
  return y;
}

/** Integrated loudness in LUFS, gated as in EBU R128 (−70 LUFS absolute, −10 LU relative). −Infinity for silence or under 0.4 s. */
export function loudness(p: Pcm): number {
  const n = frames(p);
  const block = Math.round(0.4 * p.sampleRate);
  const step = Math.round(0.1 * p.sampleRate);
  if (n < block) return -Infinity;
  const [shelf, hp] = kWeighting(p.sampleRate);
  // Surround channels (4th and 5th of 5.1) weigh 1.41; front channels and mono 1. LFE (4th of 6) is skipped.
  const weights = p.channels.map((_, i) => (p.channels.length === 6 ? [1, 1, 1, 0, 1.41, 1.41][i] : 1));
  const filtered = p.channels.map((c) => filter(filter(c, shelf), hp));
  const z: number[] = [];
  for (let s = 0; s + block <= n; s += step) {
    let sum = 0;
    filtered.forEach((c, k) => {
      if (!weights[k]) return;
      let acc = 0;
      for (let i = s; i < s + block; i++) acc += c[i] * c[i];
      sum += weights[k] * (acc / block);
    });
    z.push(sum);
  }
  const lk = (v: number) => -0.691 + 10 * Math.log10(v);
  const abs = z.filter((v) => v > 0 && lk(v) > -70);
  if (!abs.length) return -Infinity;
  const rel = lk(abs.reduce((a, v) => a + v, 0) / abs.length) - 10;
  const gated = abs.filter((v) => lk(v) > rel);
  return lk(gated.reduce((a, v) => a + v, 0) / gated.length);
}

/** Min and max per bucket, for drawing a waveform. */
export function peaks(c: Float32Array, buckets: number, from = 0, to = c.length): { min: Float32Array; max: Float32Array } {
  const min = new Float32Array(buckets), max = new Float32Array(buckets);
  const span = Math.max(1, to - from);
  for (let b = 0; b < buckets; b++) {
    const s = from + Math.floor((b * span) / buckets);
    const e = Math.max(s + 1, from + Math.floor(((b + 1) * span) / buckets));
    let lo = 0, hi = 0;
    for (let i = s; i < e && i < c.length; i++) {
      const v = c[i];
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    min[b] = lo;
    max[b] = hi;
  }
  return { min, max };
}

/** Average of the channels. */
export function mixdown(p: Pcm): Float32Array {
  const n = frames(p);
  if (p.channels.length === 1) return p.channels[0];
  const out = new Float32Array(n);
  for (const c of p.channels) for (let i = 0; i < n; i++) out[i] += c[i];
  const k = 1 / p.channels.length;
  for (let i = 0; i < n; i++) out[i] *= k;
  return out;
}

// ── Cutting and joining ─────────────────────────────────────────────────────

/** The part from start to end (seconds). */
export function slice(p: Pcm, start: number, end: number): Pcm {
  const n = frames(p);
  const s = clampIndex(start * p.sampleRate, n), e = clampIndex(end * p.sampleRate, n);
  return map(p, (c) => c.slice(s, Math.max(s, e)));
}

/** Everything except start to end, the two sides joined with a short crossfade so there's no click. */
export function cut(p: Pcm, start: number, end: number, crossfade = 0.01): Pcm {
  return join([slice(p, 0, start), slice(p, end, duration(p))], { crossfade });
}

/** Joins clips (same rate and channel count), with silence between or overlapping crossfades. */
export function join(parts: Pcm[], { gap = 0, crossfade = 0 }: { gap?: number; crossfade?: number } = {}): Pcm {
  const list = parts.filter((p) => frames(p) > 0);
  if (!list.length) return parts[0] ?? { sampleRate: 44100, channels: [new Float32Array(0)] };
  const sr = list[0].sampleRate;
  const ch = Math.max(...list.map((p) => p.channels.length));
  const gapN = Math.round(Math.max(0, gap) * sr);
  const xf = list.map((p, i) => (i === 0 ? 0 : Math.min(Math.round(Math.max(0, crossfade) * sr), frames(p), frames(list[i - 1]))));
  const total = list.reduce((a, p, i) => a + frames(p) + (i ? (xf[i] ? -xf[i] : gapN) : 0), 0);
  const out = Array.from({ length: ch }, () => new Float32Array(total));
  let pos = 0;
  list.forEach((p, i) => {
    const x = xf[i];
    if (i) pos += x ? -x : gapN;
    const n = frames(p);
    for (let c = 0; c < ch; c++) {
      const src = p.channels[Math.min(c, p.channels.length - 1)];
      const dst = out[c];
      for (let k = 0; k < n; k++) {
        if (k < x) {
          // Equal-power crossfade: the earlier clip's tail fades out under this one's start.
          const t = (k + 0.5) / x;
          dst[pos + k] = dst[pos + k] * Math.cos((t * Math.PI) / 2) + src[k] * Math.sin((t * Math.PI) / 2);
        } else dst[pos + k] = src[k];
      }
    }
    pos += n;
  });
  return { sampleRate: sr, channels: out };
}

export const silence = (seconds: number, sampleRate: number, channels = 1): Pcm => ({ sampleRate, channels: Array.from({ length: channels }, () => new Float32Array(Math.round(seconds * sampleRate))) });

// ── Level and shape ─────────────────────────────────────────────────────────

export function gain(p: Pcm, db: number): Pcm {
  const g = dbToGain(db);
  return map(p, (c) => c.map((s) => s * g));
}

export type FadeCurve = "linear" | "smooth" | "exponential" | "logarithmic";

export function fadeShape(t: number, curve: FadeCurve): number {
  const x = Math.max(0, Math.min(1, t));
  if (curve === "smooth") return 0.5 - 0.5 * Math.cos(Math.PI * x);
  if (curve === "exponential") return x * x * x;
  if (curve === "logarithmic") return 1 - Math.pow(1 - x, 3);
  return x;
}

/** Fades the first `fadeIn` and last `fadeOut` seconds. */
export function fade(p: Pcm, fadeIn: number, fadeOut: number, curve: FadeCurve = "smooth"): Pcm {
  const n = frames(p);
  const fi = Math.min(n, Math.round(fadeIn * p.sampleRate));
  const fo = Math.min(n, Math.round(fadeOut * p.sampleRate));
  return map(p, (c) => {
    const out = c.slice();
    for (let i = 0; i < fi; i++) out[i] *= fadeShape(i / fi, curve);
    for (let i = 0; i < fo; i++) out[n - 1 - i] *= fadeShape(i / fo, curve);
    return out;
  });
}

export type NormalizeMode = "peak" | "loudness";

/**
 * Gain that brings the peak (dBFS) or the integrated loudness (LUFS) to the
 * target. In loudness mode the gain is capped so peaks stay under `ceiling`.
 */
export function normalizeGain(p: Pcm, mode: NormalizeMode, target: number, ceiling = -1): { db: number; limited: boolean } {
  const lv = levels(p);
  if (lv.peak <= 0) return { db: 0, limited: false };
  if (mode === "peak") return { db: target - lv.peakDb, limited: false };
  if (!Number.isFinite(lv.lufs)) return { db: 0, limited: false };
  const want = target - lv.lufs;
  const max = ceiling - lv.peakDb;
  return want > max ? { db: max, limited: true } : { db: want, limited: false };
}

export function reverse(p: Pcm): Pcm {
  return map(p, (c) => c.slice().reverse());
}

/** Removes the constant offset that makes a waveform sit above or below the centre line. */
export function removeDc(p: Pcm): Pcm {
  return map(p, (c) => {
    let m = 0;
    for (let i = 0; i < c.length; i++) m += c[i];
    m /= c.length || 1;
    return c.map((s) => s - m);
  });
}

// ── Silence ─────────────────────────────────────────────────────────────────

/** Silent stretches (seconds) at least `minLength` long, judged in 10 ms windows across all channels. */
export function findSilence(p: Pcm, thresholdDb = -45, minLength = 0.5): [number, number][] {
  const win = Math.max(1, Math.round(p.sampleRate * 0.01));
  const n = frames(p);
  const limit = dbToGain(thresholdDb);
  const out: [number, number][] = [];
  let start = -1;
  for (let s = 0; s < n; s += win) {
    const e = Math.min(n, s + win);
    let peak = 0;
    for (const c of p.channels) for (let i = s; i < e; i++) peak = Math.max(peak, Math.abs(c[i]));
    const quiet = peak < limit;
    if (quiet && start < 0) start = s;
    if (!quiet && start >= 0) {
      if ((s - start) / p.sampleRate >= minLength) out.push([start / p.sampleRate, s / p.sampleRate]);
      start = -1;
    }
  }
  if (start >= 0 && (n - start) / p.sampleRate >= minLength) out.push([start / p.sampleRate, n / p.sampleRate]);
  return out;
}

export interface SilenceOptions {
  thresholdDb: number;
  /** Only pauses at least this long are touched. */
  minLength: number;
  /** A shortened pause keeps this much silence (seconds). */
  keep: number;
  /** Only trim the start and end. */
  edgesOnly: boolean;
}

/** Shortens long pauses to `keep` seconds (and trims silent starts and ends). */
export function removeSilence(p: Pcm, o: SilenceOptions): { pcm: Pcm; removed: number; pauses: number } {
  const total = duration(p);
  let ranges = findSilence(p, o.thresholdDb, o.minLength);
  if (o.edgesOnly) ranges = ranges.filter(([s, e]) => s <= 0.0001 || e >= total - 0.0001);
  const keepParts: [number, number][] = [];
  let at = 0;
  for (const [s, e] of ranges) {
    const leading = s <= 0.0001, trailing = e >= total - 0.0001;
    // A pause in the middle keeps half its allowance on each side; the ends are cut to the sound.
    const cutStart = leading || trailing ? s : s + o.keep / 2;
    const cutEnd = leading || trailing ? e : e - o.keep / 2;
    if (cutEnd <= cutStart) continue;
    keepParts.push([at, cutStart]);
    at = cutEnd;
  }
  keepParts.push([at, total]);
  const pcm = join(keepParts.filter(([s, e]) => e > s).map(([s, e]) => slice(p, s, e)), { crossfade: 0.005 });
  return { pcm, removed: Math.max(0, total - duration(pcm)), pauses: ranges.length };
}

// ── Channels ────────────────────────────────────────────────────────────────

export type ChannelMode = "mono" | "stereo" | "swap" | "left" | "right" | "invert-right";

export function channelOp(p: Pcm, mode: ChannelMode): Pcm {
  const [l, r = p.channels[0]] = p.channels;
  const sr = p.sampleRate;
  switch (mode) {
    case "mono":
      return { sampleRate: sr, channels: [mixdown(p).slice()] };
    case "stereo":
      return { sampleRate: sr, channels: p.channels.length === 1 ? [l.slice(), l.slice()] : [l.slice(), r.slice()] };
    case "swap":
      return { sampleRate: sr, channels: [r.slice(), l.slice()] };
    case "left":
      return { sampleRate: sr, channels: [l.slice()] };
    case "right":
      return { sampleRate: sr, channels: [r.slice()] };
    case "invert-right":
      // Fixes a stereo file whose channels cancel out when mixed to mono.
      return { sampleRate: sr, channels: [l.slice(), r.map((s) => -s)] };
  }
}

// ── Speed, tempo and pitch ──────────────────────────────────────────────────

/** Reads the channel at fractional positions start, start+step, … (cubic interpolation). */
function readAt(c: Float32Array, step: number, length: number): Float32Array {
  const out = new Float32Array(length);
  const last = c.length - 1;
  const at = (i: number) => c[i < 0 ? 0 : i > last ? last : i];
  // Going faster than 1:1 would fold high frequencies back down; a short box filter first takes the edge off.
  const src = step > 1.05 ? smooth(c, Math.min(8, Math.round(step))) : c;
  const get = step > 1.05 ? (i: number) => src[i < 0 ? 0 : i > last ? last : i] : at;
  for (let k = 0; k < length; k++) {
    const x = k * step;
    const i = Math.floor(x);
    const t = x - i;
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
    out[k] = p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
  }
  return out;
}

function smooth(c: Float32Array, width: number): Float32Array {
  if (width <= 1) return c;
  const out = new Float32Array(c.length);
  let acc = 0;
  for (let i = 0; i < c.length; i++) {
    acc += c[i];
    if (i >= width) acc -= c[i - width];
    out[i] = acc / Math.min(i + 1, width);
  }
  // Re-centre (a running mean lags by half its width).
  const shift = Math.floor(width / 2);
  return out.copyWithin(0, shift).fill(out[out.length - 1], out.length - shift);
}

/** New sample rate, same sound and length. */
export function resample(p: Pcm, rate: number): Pcm {
  if (rate === p.sampleRate) return p;
  const step = p.sampleRate / rate;
  const length = Math.max(1, Math.round(frames(p) / step));
  return { sampleRate: rate, channels: p.channels.map((c) => readAt(c, step, length)) };
}

/** Plays faster or slower like a tape: speed 2 is half as long and an octave higher. */
export function changeSpeed(p: Pcm, speed: number): Pcm {
  const length = Math.max(1, Math.round(frames(p) / speed));
  return map(p, (c) => readAt(c, speed, length));
}

/**
 * WSOLA time stretch: tempo 1.25 is 25% faster at the same pitch. Frames are
 * picked on the channel mix and applied to every channel, so stereo stays in step.
 */
export function changeTempo(p: Pcm, tempo: number): Pcm {
  if (Math.abs(tempo - 1) < 1e-6) return map(p, (c) => c.slice());
  const sr = p.sampleRate;
  const N = 2 * Math.round(sr * 0.02); // 40 ms frames
  const Hs = N / 2;
  const Ha = Hs * tempo;
  const delta = Math.round(sr * 0.012);
  const n = frames(p);
  const outLen = Math.max(1, Math.round(n / tempo));
  const mono = mixdown(p);
  const win = new Float32Array(N).map((_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
  const positions: number[] = [];
  const L = Hs; // compare the overlapping half
  const stride = Math.max(1, Math.round(sr / 11025)); // correlate on every few samples: same choice, a fraction of the work
  let prev = 0;
  for (let k = 0; k * Hs < outLen; k++) {
    const ideal = Math.round(k * Ha);
    let pos = Math.min(ideal, Math.max(0, n - N));
    if (k > 0) {
      const target = prev + Hs;
      let best = -Infinity;
      const lo = Math.max(0, ideal - delta), hi = Math.min(n - N, ideal + delta);
      for (let q = lo; q <= hi; q += stride) {
        let c = 0;
        for (let i = 0; i < L; i += stride) c += mono[q + i] * (target + i < n ? mono[target + i] : 0);
        if (c > best) {
          best = c;
          pos = q;
        }
      }
      if (hi < lo) pos = Math.max(0, Math.min(ideal, n - 1));
    }
    positions.push(pos);
    prev = pos;
  }
  const channels = p.channels.map((c) => {
    const out = new Float32Array(outLen + N);
    const norm = new Float32Array(outLen + N);
    positions.forEach((pos, k) => {
      const o = k * Hs;
      for (let i = 0; i < N; i++) {
        const s = pos + i < n ? c[pos + i] : 0;
        out[o + i] += s * win[i];
        norm[o + i] += win[i];
      }
    });
    for (let i = 0; i < outLen; i++) out[i] = norm[i] > 1e-3 ? out[i] / norm[i] : out[i];
    return out.slice(0, outLen);
  });
  return { sampleRate: sr, channels };
}

/** Shifts pitch by semitones and keeps the length (time-stretch, then read back at the new speed). */
export function changePitch(p: Pcm, semitones: number): Pcm {
  if (!semitones) return map(p, (c) => c.slice());
  const f = Math.pow(2, semitones / 12);
  const stretched = changeTempo(p, 1 / f);
  const length = frames(p);
  return map(stretched, (c) => readAt(c, f, length));
}

// ── Frequency analysis ──────────────────────────────────────────────────────

/** In-place radix-2 FFT (length a power of two). */
export function fft(re: Float64Array, im: Float64Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
        [cr, ci] = [cr * wr - ci * wi, cr * wi + ci * wr];
      }
    }
  }
}

/** Magnitude spectrum in dB (size/2 bins) of `size` samples from `start`, Hann-windowed. */
export function spectrum(c: Float32Array, start: number, size: number): Float32Array {
  const re = new Float64Array(size), im = new Float64Array(size);
  for (let i = 0; i < size; i++) re[i] = (c[start + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1)));
  fft(re, im);
  const out = new Float32Array(size / 2);
  // ×4/size: a full-scale sine reads about 0 dB through the Hann window.
  for (let k = 0; k < size / 2; k++) out[k] = 20 * Math.log10((Math.hypot(re[k], im[k]) * 4) / size + 1e-12);
  return out;
}

export interface Spectrogram {
  columns: Float32Array[];
  size: number;
  hop: number;
  sampleRate: number;
}

/** Spectra across the clip, at most `maxColumns` of them. */
export function spectrogram(c: Float32Array, sampleRate: number, size = 2048, maxColumns = 1200): Spectrogram {
  const hop = Math.max(size / 8, Math.ceil(Math.max(1, c.length - size) / maxColumns));
  const columns: Float32Array[] = [];
  for (let s = 0; s + size <= Math.max(size, c.length); s += hop) columns.push(spectrum(c, s, size));
  return { columns, size, hop, sampleRate };
}

/** The strongest frequency over the whole clip (averaged spectra, refined between bins). */
export function dominantFrequency(c: Float32Array, sampleRate: number, size = 8192): number {
  const avg = new Float64Array(size / 2);
  const hop = Math.max(size / 2, Math.floor((c.length - size) / 64));
  let count = 0;
  for (let s = 0; s + size <= Math.max(size, c.length); s += hop) {
    const sp = spectrum(c, s, size);
    for (let k = 0; k < sp.length; k++) avg[k] += Math.pow(10, sp[k] / 20);
    count++;
  }
  let best = 1;
  const minBin = Math.max(1, Math.floor((20 * size) / sampleRate));
  for (let k = minBin; k < avg.length - 1; k++) if (avg[k] > avg[best]) best = k;
  if (!count || best < minBin) return 0;
  const [a, b, d] = [avg[best - 1], avg[best], avg[best + 1]].map((v) => Math.log(v + 1e-12));
  const offset = (a - d) / (2 * (a - 2 * b + d) || 1);
  return ((best + offset) * sampleRate) / size;
}

/** Fundamental pitch of a short frame (YIN), or 0 when it isn't clearly pitched. */
export function detectPitch(frame: Float32Array, sampleRate: number, minHz = 50, maxHz = 2000): number {
  const maxLag = Math.min(Math.floor(sampleRate / minHz), Math.floor(frame.length / 2));
  const minLag = Math.max(2, Math.floor(sampleRate / maxHz));
  const d = new Float32Array(maxLag + 1);
  for (let lag = 1; lag <= maxLag; lag++) {
    let s = 0;
    for (let i = 0; i < maxLag; i++) {
      const x = frame[i] - frame[i + lag];
      s += x * x;
    }
    d[lag] = s;
  }
  let running = 0;
  const cmnd = new Float32Array(maxLag + 1).fill(1);
  for (let lag = 1; lag <= maxLag; lag++) {
    running += d[lag];
    cmnd[lag] = running ? (d[lag] * lag) / running : 1;
  }
  for (let lag = minLag; lag < maxLag; lag++) {
    if (cmnd[lag] < 0.15) {
      while (lag + 1 < maxLag && cmnd[lag + 1] < cmnd[lag]) lag++;
      const [a, b, c] = [cmnd[lag - 1], cmnd[lag], cmnd[lag + 1]];
      const shift = (a - c) / (2 * (a - 2 * b + c) || 1);
      return sampleRate / (lag + shift);
    }
  }
  return 0;
}

const NOTES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];

/** Nearest note (A4 = 440 Hz) and how many cents off it is. */
export function noteOf(hz: number): { name: string; octave: number; cents: number; label: string } | null {
  if (!(hz > 0)) return null;
  const midi = 69 + 12 * Math.log2(hz / 440);
  const m = Math.round(midi);
  const name = NOTES[((m % 12) + 12) % 12];
  const octave = Math.floor(m / 12) - 1;
  const cents = Math.round((midi - m) * 100);
  return { name, octave, cents, label: `${name}${octave}` };
}

export const noteFrequency = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

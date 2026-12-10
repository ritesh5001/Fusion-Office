/**
 * Test tones, noise, sweeps, DTMF and binaural beats rendered as samples, for
 * the WAV downloads of the tone tools (the live sound uses Web Audio nodes
 * with the same settings). Pure functions, tested in Node.
 */
import type { Pcm } from "./audio";

export type Wave = "sine" | "square" | "sawtooth" | "triangle";

/** One cycle of a wave at phase 0…1. */
export function waveAt(wave: Wave, phase: number): number {
  const p = phase - Math.floor(phase);
  switch (wave) {
    case "sine":
      return Math.sin(2 * Math.PI * p);
    case "square":
      return p < 0.5 ? 1 : -1;
    case "sawtooth":
      return 2 * p - 1;
    case "triangle":
      return p < 0.25 ? 4 * p : p < 0.75 ? 2 - 4 * p : 4 * p - 4;
  }
}

/** Short fades so a tone starts and stops without a click. */
function edges(c: Float32Array, sampleRate: number, seconds = 0.01) {
  const n = Math.min(Math.floor(c.length / 2), Math.round(sampleRate * seconds));
  for (let i = 0; i < n; i++) {
    const g = i / n;
    c[i] *= g;
    c[c.length - 1 - i] *= g;
  }
  return c;
}

export function tone({ wave, frequency, seconds, amplitude = 0.5, sampleRate = 48000 }: { wave: Wave; frequency: number; seconds: number; amplitude?: number; sampleRate?: number }): Pcm {
  const n = Math.round(seconds * sampleRate);
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) c[i] = amplitude * waveAt(wave, (frequency * i) / sampleRate);
  return { sampleRate, channels: [edges(c, sampleRate)] };
}

/** A small, repeatable random source (mulberry32), so tests get the same noise. */
export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type NoiseColor = "white" | "pink" | "brown";

/** White (flat), pink (−3 dB per octave, Paul Kellet's filter) or brown (−6 dB per octave) noise, peaking at `amplitude`. */
export function noiseSamples(color: NoiseColor, n: number, amplitude = 0.5, random = rng(Date.now())): Float32Array {
  const c = new Float32Array(n);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
  for (let i = 0; i < n; i++) {
    const w = random() * 2 - 1;
    if (color === "white") c[i] = w;
    else if (color === "pink") {
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.016898;
      c[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362;
      b6 = w * 0.115926;
    } else {
      last = (last + 0.02 * w) / 1.02;
      c[i] = last;
    }
  }
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(c[i]));
  const k = peak ? amplitude / peak : 0;
  for (let i = 0; i < n; i++) c[i] *= k;
  return c;
}

export function noise({ color, seconds, amplitude = 0.5, sampleRate = 48000, stereo = true, seed }: { color: NoiseColor; seconds: number; amplitude?: number; sampleRate?: number; stereo?: boolean; seed?: number }): Pcm {
  const n = Math.round(seconds * sampleRate);
  const random = rng(seed ?? Date.now());
  const channels = Array.from({ length: stereo ? 2 : 1 }, () => edges(noiseSamples(color, n, amplitude, random), sampleRate, 0.05));
  return { sampleRate, channels };
}

/** Frequency at time t of a sweep (log sweeps spend equal time per octave). */
export function sweepFrequency(t: number, seconds: number, from: number, to: number, scale: "log" | "linear"): number {
  const x = Math.max(0, Math.min(1, t / seconds));
  return scale === "log" ? from * Math.pow(to / from, x) : from + (to - from) * x;
}

export function sweep({ from, to, seconds, scale = "log", wave = "sine", amplitude = 0.5, sampleRate = 48000 }: { from: number; to: number; seconds: number; scale?: "log" | "linear"; wave?: Wave; amplitude?: number; sampleRate?: number }): Pcm {
  const n = Math.round(seconds * sampleRate);
  const c = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    c[i] = amplitude * waveAt(wave, phase);
    phase += sweepFrequency(i / sampleRate, seconds, from, to, scale) / sampleRate;
  }
  return { sampleRate, channels: [edges(c, sampleRate)] };
}

/** Left and right tones `beat` Hz apart around `base`; the brain hears the difference as a pulse. */
export function binauralPair(base: number, beat: number): [number, number] {
  return [base - beat / 2, base + beat / 2];
}

export function binaural({ base, beat, seconds, amplitude = 0.4, sampleRate = 48000, noiseLevel = 0 }: { base: number; beat: number; seconds: number; amplitude?: number; sampleRate?: number; noiseLevel?: number }): Pcm {
  const [l, r] = binauralPair(base, beat);
  const n = Math.round(seconds * sampleRate);
  const bed = noiseLevel ? noiseSamples("pink", n, noiseLevel, rng(7)) : null;
  const make = (f: number) => {
    const c = new Float32Array(n);
    for (let i = 0; i < n; i++) c[i] = amplitude * Math.sin((2 * Math.PI * f * i) / sampleRate) + (bed ? bed[i] : 0);
    return edges(c, sampleRate, 0.5);
  };
  return { sampleRate, channels: [make(l), make(r)] };
}

/** Low and high frequency of each telephone key (ITU-T Q.23). */
export const DTMF: Record<string, [number, number]> = {
  "1": [697, 1209], "2": [697, 1336], "3": [697, 1477], A: [697, 1633],
  "4": [770, 1209], "5": [770, 1336], "6": [770, 1477], B: [770, 1633],
  "7": [852, 1209], "8": [852, 1336], "9": [852, 1477], C: [852, 1633],
  "*": [941, 1209], "0": [941, 1336], "#": [941, 1477], D: [941, 1633],
};

/** The dialable keys in a string; a comma is a 2-second pause, as on a phone. */
export const dtmfKeys = (text: string) => [...text.toUpperCase()].filter((k) => k in DTMF || k === ",");

export function dtmf({ digits, toneMs = 120, gapMs = 80, amplitude = 0.4, sampleRate = 8000 }: { digits: string; toneMs?: number; gapMs?: number; amplitude?: number; sampleRate?: number }): Pcm {
  const keys = dtmfKeys(digits);
  const toneN = Math.round((toneMs / 1000) * sampleRate), gapN = Math.round((gapMs / 1000) * sampleRate), pauseN = 2 * sampleRate;
  const total = keys.reduce((a, k) => a + (k === "," ? pauseN : toneN + gapN), 0);
  const c = new Float32Array(total);
  let o = 0;
  for (const k of keys) {
    if (k === ",") {
      o += pauseN;
      continue;
    }
    const [lo, hi] = DTMF[k];
    const part = c.subarray(o, o + toneN);
    for (let i = 0; i < toneN; i++) part[i] = (amplitude / 2) * (Math.sin((2 * Math.PI * lo * i) / sampleRate) + Math.sin((2 * Math.PI * hi * i) / sampleRate));
    edges(part, sampleRate, 0.004);
    o += toneN + gapN;
  }
  return { sampleRate, channels: [c] };
}

/** Which beats of a bar are accented, given the time signature's beats per bar. */
export const accentOf = (beat: number, perBar: number) => perBar > 1 && beat % perBar === 0;

/** Seconds between clicks for a tempo and subdivision (1 = quarter notes, 2 = eighths, 3 = triplets, 4 = sixteenths). */
export const clickInterval = (bpm: number, subdivision = 1) => 60 / bpm / subdivision;

/** One metronome click: a short pitched blip, higher on the accent. */
export function click(accent: boolean, sampleRate = 48000, amplitude = 0.7): Float32Array {
  const n = Math.round(sampleRate * 0.03);
  const f = accent ? 1600 : 1000;
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) c[i] = amplitude * Math.sin((2 * Math.PI * f * i) / sampleRate) * Math.exp(-i / (n / 5));
  return c;
}

export function metronome({ bpm, perBar, bars, subdivision = 1, sampleRate = 48000 }: { bpm: number; perBar: number; bars: number; subdivision?: number; sampleRate?: number }): Pcm {
  const step = clickInterval(bpm, subdivision);
  const count = perBar * bars * subdivision;
  const n = Math.round(count * step * sampleRate);
  const c = new Float32Array(n);
  for (let k = 0; k < count; k++) {
    const isBeat = k % subdivision === 0;
    const blip = click(isBeat && accentOf(k / subdivision, perBar), sampleRate, isBeat ? 0.7 : 0.35);
    c.set(blip.subarray(0, Math.max(0, n - Math.round(k * step * sampleRate))), Math.round(k * step * sampleRate));
  }
  return { sampleRate, channels: [c] };
}

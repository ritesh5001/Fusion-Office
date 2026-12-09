/**
 * Whole-image pixel effects. Pure functions over RGBA pixel data (no DOM), so
 * they run in tests, in workers and on a canvas's ImageData alike. Alpha is
 * never changed: transparent areas stay transparent.
 */

export type GrayMethod = "luma" | "average" | "lightness";

export const GRAY_METHODS: { value: GrayMethod; label: string; hint: string }[] = [
  { value: "luma", label: "Natural", hint: "Weighted for how eyes see colour" },
  { value: "average", label: "Average", hint: "Equal parts red, green, blue" },
  { value: "lightness", label: "Lightness", hint: "Softer, flatter greys" },
];

/** Grey value for one pixel, 0–255. "luma" uses the Rec. 709 weights (sRGB / HD video). */
export function grayValue(r: number, g: number, b: number, method: GrayMethod): number {
  switch (method) {
    case "average":
      return (r + g + b) / 3;
    case "lightness":
      return (Math.max(r, g, b) + Math.min(r, g, b)) / 2;
    default:
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
}

/** Turn RGBA pixels grey in place. `amount` 0–1 blends from the original (0) to fully grey (1). */
export function grayscale(data: Uint8ClampedArray, method: GrayMethod = "luma", amount = 1): Uint8ClampedArray {
  const keep = 1 - amount;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const v = grayValue(r, g, b, method) * amount;
    data[i] = r * keep + v;
    data[i + 1] = g * keep + v;
    data[i + 2] = b * keep + v;
  }
  return data;
}

// ─── More whole-image effects (Phase 4) ─────────────────────────────

export type RGB = [number, number, number];

const clamp = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);
const luma = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** "#a1b2c3" or "#abc" → [r, g, b]. Unknown input is black. */
export function hexToRgb(hex: string): RGB {
  let h = hex.trim().replace(/^#/, "");
  if (h.length === 3) h = h.replace(/./g, (c) => c + c);
  const n = /^[0-9a-f]{6}$/i.test(h) ? parseInt(h, 16) : 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export const rgbToHex = ([r, g, b]: RGB) => `#${[r, g, b].map((v) => Math.round(clamp(v)).toString(16).padStart(2, "0")).join("")}`;

/** Classic sepia toning; `amount` 0–1 blends from the original. */
export function sepia(data: Uint8ClampedArray, amount = 1) {
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    data[i] = r + (0.393 * r + 0.769 * g + 0.189 * b - r) * amount;
    data[i + 1] = g + (0.349 * r + 0.686 * g + 0.168 * b - g) * amount;
    data[i + 2] = b + (0.272 * r + 0.534 * g + 0.131 * b - b) * amount;
  }
  return data;
}

/** Photographic negative. */
export function invert(data: Uint8ClampedArray) {
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 255 - data[i];
    data[i + 1] = 255 - data[i + 1];
    data[i + 2] = 255 - data[i + 2];
  }
  return data;
}

/** Map dark tones to `dark` and light tones to `light`, by brightness. `contrast` > 1 pushes tones apart. */
export function duotone(data: Uint8ClampedArray, dark: RGB, light: RGB, contrast = 1) {
  for (let i = 0; i < data.length; i += 4) {
    let t = luma(data[i], data[i + 1], data[i + 2]) / 255;
    if (contrast !== 1) t = Math.min(1, Math.max(0, (t - 0.5) * contrast + 0.5));
    data[i] = dark[0] + (light[0] - dark[0]) * t;
    data[i + 1] = dark[1] + (light[1] - dark[1]) * t;
    data[i + 2] = dark[2] + (light[2] - dark[2]) * t;
  }
  return data;
}

/** Tint with one colour: keeps the light and shade, replaces the hue. `amount` 0–1. */
export function colorize(data: Uint8ClampedArray, color: RGB, amount = 1) {
  for (let i = 0; i < data.length; i += 4) {
    const l = luma(data[i], data[i + 1], data[i + 2]) / 255;
    // Shadows go to black, mid-tones to the colour, highlights to white.
    const tint = (c: number) => (l < 0.5 ? c * l * 2 : c + (255 - c) * (l - 0.5) * 2);
    for (let c = 0; c < 3; c++) data[i + c] = data[i + c] + (tint(color[c]) - data[i + c]) * amount;
  }
  return data;
}

/** Reduce each channel to `levels` steps (2–32). */
export function posterize(data: Uint8ClampedArray, levels: number) {
  const n = Math.max(2, Math.min(64, Math.round(levels)));
  const step = 255 / (n - 1);
  const lut = new Uint8ClampedArray(256);
  for (let v = 0; v < 256; v++) lut[v] = Math.round(Math.round(v / step) * step);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = lut[data[i]];
    data[i + 1] = lut[data[i + 1]];
    data[i + 2] = lut[data[i + 2]];
  }
  return data;
}

/** Pure black and white: pixels brighter than `cutoff` (0–255) become white. */
export function threshold(data: Uint8ClampedArray, cutoff = 128, dark: RGB = [0, 0, 0], light: RGB = [255, 255, 255]) {
  for (let i = 0; i < data.length; i += 4) {
    const c = luma(data[i], data[i + 1], data[i + 2]) > cutoff ? light : dark;
    data[i] = c[0];
    data[i + 1] = c[1];
    data[i + 2] = c[2];
  }
  return data;
}

/** Invert only the tones above `cutoff`: the Sabattier / solarised look. */
export function solarize(data: Uint8ClampedArray, cutoff = 128) {
  for (let i = 0; i < data.length; i += 4) for (let c = 0; c < 3; c++) if (data[i + c] > cutoff) data[i + c] = 255 - data[i + c];
  return data;
}

/** Gamma curve: values above 1 brighten the mid-tones, below 1 darken them. Black and white stay put. */
export function gamma(data: Uint8ClampedArray, g: number) {
  const inv = 1 / Math.max(0.05, g);
  const lut = new Uint8ClampedArray(256);
  for (let v = 0; v < 256; v++) lut[v] = Math.round(255 * (v / 255) ** inv);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = lut[data[i]];
    data[i + 1] = lut[data[i + 1]];
    data[i + 2] = lut[data[i + 2]];
  }
  return data;
}

/** Hue rotation matrix (the same one as CSS `hue-rotate()`), so results match browsers. */
export function hueMatrix(degrees: number): number[] {
  const a = (degrees * Math.PI) / 180;
  const c = Math.cos(a), s = Math.sin(a);
  return [
    0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928,
    0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.14, 0.072 - c * 0.072 - s * 0.283,
    0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072,
  ];
}

/** Multiply every pixel's RGB by a 3×3 matrix (row-major). `amount` 0–1 blends from the original. */
export function colorMatrix(data: Uint8ClampedArray, m: number[], amount = 1) {
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    data[i] = r + (m[0] * r + m[1] * g + m[2] * b - r) * amount;
    data[i + 1] = g + (m[3] * r + m[4] * g + m[5] * b - g) * amount;
    data[i + 2] = b + (m[6] * r + m[7] * g + m[8] * b - b) * amount;
  }
  return data;
}

export const hueShift = (data: Uint8ClampedArray, degrees: number) => colorMatrix(data, hueMatrix(degrees));

/** Darken (or lighten, with a negative amount) towards the corners. `amount` −1…1, `size` 0–1 = how far in it reaches. */
export function vignette(data: Uint8ClampedArray, width: number, height: number, amount = 0.5, size = 0.5, color: RGB = [0, 0, 0]) {
  const cx = width / 2, cy = height / 2;
  const maxD = Math.hypot(cx, cy);
  const inner = Math.max(0, 1 - size) * 0.9;
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i += 4) {
      const d = Math.hypot(x - cx, y - cy) / maxD;
      if (d <= inner) continue;
      const t = Math.min(1, (d - inner) / (1 - inner));
      const f = Math.abs(amount) * t * t * (3 - 2 * t);
      const target = amount >= 0 ? color : [255, 255, 255];
      for (let c = 0; c < 3; c++) data[i + c] = data[i + c] + (target[c] - data[i + c]) * f;
    }
  }
  return data;
}

/** A small seeded random generator, so the same settings give the same grain. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Film grain: random noise, strongest in the mid-tones like real film. `amount` 0–1. */
export function grain(data: Uint8ClampedArray, amount = 0.3, mono = true, seed = 7) {
  const rnd = mulberry32(seed);
  const k = amount * 90;
  for (let i = 0; i < data.length; i += 4) {
    const l = luma(data[i], data[i + 1], data[i + 2]) / 255;
    const w = 0.35 + 0.65 * (1 - Math.abs(l - 0.5) * 2);
    if (mono) {
      const n = (rnd() + rnd() - 1) * k * w;
      data[i] += n;
      data[i + 1] += n;
      data[i + 2] += n;
    } else for (let c = 0; c < 3; c++) data[i + c] += (rnd() + rnd() - 1) * k * w;
  }
  return data;
}

/** 3×3 convolution of RGB (alpha kept). */
export function convolve(data: Uint8ClampedArray, width: number, height: number, kernel: number[], bias = 0, divisor = 1) {
  const src = new Uint8ClampedArray(data);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (let ky = -1, k = 0; ky <= 1; ky++) {
          const yy = Math.min(height - 1, Math.max(0, y + ky));
          for (let kx = -1; kx <= 1; kx++, k++) sum += src[(yy * width + Math.min(width - 1, Math.max(0, x + kx))) * 4 + c] * kernel[k];
        }
        data[i + c] = sum / divisor + bias;
      }
    }
  }
  return data;
}

/** Raised-relief look: a directional emboss on the grey image, `strength` 0.5–3. */
export function emboss(data: Uint8ClampedArray, width: number, height: number, strength = 1, keepColour = false) {
  const colour = keepColour ? new Uint8ClampedArray(data) : null;
  grayscale(data);
  const s = strength;
  // The kernel sums to zero, so flat areas land on mid-grey (the bias) and edges rise or sink.
  convolve(data, width, height, [-2 * s, -s, 0, -s, 0, s, 0, s, 2 * s], 128);
  if (colour) for (let i = 0; i < data.length; i += 4) for (let c = 0; c < 3; c++) data[i + c] = clamp(colour[i + c] + (data[i + c] - 128));
  return data;
}

/** Sobel edge magnitude, 0–255 per pixel (grey). */
export function sobel(data: Uint8ClampedArray, width: number, height: number): Float32Array {
  const g = new Float32Array(width * height);
  for (let p = 0, i = 0; p < g.length; p++, i += 4) g[p] = luma(data[i], data[i + 1], data[i + 2]);
  const out = new Float32Array(width * height);
  const at = (x: number, y: number) => g[Math.min(height - 1, Math.max(0, y)) * width + Math.min(width - 1, Math.max(0, x))];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const gx = -at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1) + at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1);
      const gy = -at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1) + at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1);
      out[y * width + x] = Math.min(255, Math.hypot(gx, gy) / 4);
    }
  }
  return out;
}

/** Outlines: white edges on black, or (inverted) dark lines on white. `boost` scales faint edges up. */
export function edges(data: Uint8ClampedArray, width: number, height: number, inverted = false, boost = 1) {
  const m = sobel(data, width, height);
  for (let p = 0, i = 0; p < m.length; p++, i += 4) {
    const v = clamp(m[p] * boost);
    const o = inverted ? 255 - v : v;
    data[i] = data[i + 1] = data[i + 2] = o;
  }
  return data;
}

/** Separable box blur on a single channel (three passes ≈ Gaussian). */
function blurGray(src: Float32Array, width: number, height: number, r: number): Float32Array {
  let a = Float32Array.from(src);
  let b = new Float32Array(src.length);
  const norm = 1 / (2 * r + 1);
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < height; y++) {
      const row = y * width;
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += a[row + Math.min(width - 1, Math.max(0, k))];
      for (let x = 0; x < width; x++) {
        b[row + x] = sum * norm;
        sum += a[row + Math.min(width - 1, x + r + 1)] - a[row + Math.max(0, x - r)];
      }
    }
    for (let x = 0; x < width; x++) {
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += b[Math.min(height - 1, Math.max(0, k)) * width + x];
      for (let y = 0; y < height; y++) {
        a[y * width + x] = sum * norm;
        sum += b[Math.min(height - 1, y + r + 1) * width + x] - b[Math.max(0, y - r) * width + x];
      }
    }
  }
  b = a;
  return b;
}

/**
 * Pencil sketch: grey image "colour dodged" with its blurred negative, which
 * leaves the edges as soft graphite lines on white. `radius` is the line width
 * in pixels; `darkness` 0–1 deepens the strokes.
 */
export function sketch(data: Uint8ClampedArray, width: number, height: number, radius = 6, darkness = 0.4, keepColour = false) {
  const g = new Float32Array(width * height);
  for (let p = 0, i = 0; p < g.length; p++, i += 4) g[p] = luma(data[i], data[i + 1], data[i + 2]);
  const neg = g.map((v) => 255 - v);
  const blur = blurGray(neg, width, height, Math.max(1, Math.round(radius)));
  const k = 1 + darkness * 3;
  for (let p = 0, i = 0; p < g.length; p++, i += 4) {
    const dodge = blur[p] >= 255 ? 255 : Math.min(255, (g[p] * 255) / (255 - blur[p]));
    const v = 255 - (255 - dodge) * k;
    if (keepColour) {
      // Coloured pencil: the strokes multiply over a lightened copy of the photo.
      const f = clamp(v) / 255;
      for (let c = 0; c < 3; c++) data[i + c] = f * (data[i + c] * 0.65 + 255 * 0.35);
    } else data[i] = data[i + 1] = data[i + 2] = v;
  }
  return data;
}

/** Blocky pixel-art look: each `size`×`size` block becomes its average colour. */
export function pixelate(data: Uint8ClampedArray, width: number, height: number, size: number) {
  const s = Math.max(1, Math.round(size));
  if (s === 1) return data;
  for (let by = 0; by < height; by += s) {
    for (let bx = 0; bx < width; bx += s) {
      const ex = Math.min(width, bx + s), ey = Math.min(height, by + s);
      let r = 0, g = 0, b = 0, a = 0, n = 0;
      for (let y = by; y < ey; y++) for (let x = bx; x < ex; x++) {
        const i = (y * width + x) * 4;
        r += data[i]; g += data[i + 1]; b += data[i + 2]; a += data[i + 3]; n++;
      }
      r /= n; g /= n; b /= n; a /= n;
      for (let y = by; y < ey; y++) for (let x = bx; x < ex; x++) {
        const i = (y * width + x) * 4;
        data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = a;
      }
    }
  }
  return data;
}

// ─── Colour vision ──────────────────────────────────────────────────

export type VisionType = "protanopia" | "deuteranopia" | "tritanopia" | "achromatopsia";

/** Simulation matrices for full-strength colour blindness (Machado, Oliveira & Fernandes 2009; achromatopsia = Rec. 709 luma). */
export const VISION: Record<VisionType, { label: string; hint: string; matrix: number[] }> = {
  protanopia: { label: "Protanopia", hint: "No red cones (about 1% of men)", matrix: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998] },
  deuteranopia: { label: "Deuteranopia", hint: "No green cones, the most common (about 1% of men, 6% weak)", matrix: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881] },
  tritanopia: { label: "Tritanopia", hint: "No blue cones (rare)", matrix: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039] },
  achromatopsia: { label: "Achromatopsia", hint: "No colour at all (very rare)", matrix: [0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722] },
};

/** How a picture looks with a colour vision deficiency. `severity` 0–1 (partial forms such as deuteranomaly are in between). */
export const simulateVision = (data: Uint8ClampedArray, type: VisionType, severity = 1) => colorMatrix(data, VISION[type].matrix, severity);

// ─── Palette ────────────────────────────────────────────────────────

export interface Swatch {
  hex: string;
  rgb: RGB;
  /** Share of the (opaque) pixels closest to this colour, 0–1. */
  share: number;
}

/**
 * The dominant colours of an image: k-means over a sample of the pixels,
 * seeded from the most common colours so the result is the same every time.
 * Transparent pixels are ignored.
 */
export function extractPalette(data: Uint8ClampedArray | Uint8Array, count = 6, maxSamples = 40_000): Swatch[] {
  const total = data.length / 4;
  const step = Math.max(1, Math.floor(total / maxSamples));
  const px: number[] = [];
  for (let p = 0; p < total; p += step) {
    const i = p * 4;
    if (data[i + 3] < 128) continue;
    px.push(data[i], data[i + 1], data[i + 2]);
  }
  const n = px.length / 3;
  if (!n) return [];
  // Seeds: most common colours on a 4-bit grid, kept apart from each other.
  const buckets = new Map<number, number>();
  for (let j = 0; j < px.length; j += 3) {
    const key = ((px[j] >> 4) << 8) | ((px[j + 1] >> 4) << 4) | (px[j + 2] >> 4);
    buckets.set(key, (buckets.get(key) ?? 0) + 1);
  }
  const ranked = [...buckets.entries()].sort((a, b) => b[1] - a[1]).map(([k]): RGB => [((k >> 8) & 15) * 16 + 8, ((k >> 4) & 15) * 16 + 8, (k & 15) * 16 + 8]);
  const dist = (a: RGB, r: number, g: number, b: number) => (a[0] - r) ** 2 + (a[1] - g) ** 2 + (a[2] - b) ** 2;
  const centers: RGB[] = [];
  for (const minGap of [48 ** 2, 24 ** 2, 0]) {
    for (const c of ranked) {
      if (centers.length >= count) break;
      if (centers.every((d) => dist(d, ...c) > minGap)) centers.push(c);
    }
    if (centers.length >= count) break;
  }
  const k = centers.length;
  const assign = new Uint8Array(n);
  for (let iter = 0; iter < 8; iter++) {
    const sums = new Float64Array(k * 4);
    for (let p = 0, j = 0; p < n; p++, j += 3) {
      let best = 0, bd = Infinity;
      for (let c = 0; c < k; c++) {
        const d = dist(centers[c], px[j], px[j + 1], px[j + 2]);
        if (d < bd) (bd = d), (best = c);
      }
      assign[p] = best;
      sums[best * 4] += px[j];
      sums[best * 4 + 1] += px[j + 1];
      sums[best * 4 + 2] += px[j + 2];
      sums[best * 4 + 3]++;
    }
    for (let c = 0; c < k; c++) if (sums[c * 4 + 3]) centers[c] = [sums[c * 4] / sums[c * 4 + 3], sums[c * 4 + 1] / sums[c * 4 + 3], sums[c * 4 + 2] / sums[c * 4 + 3]];
  }
  const counts = new Array(k).fill(0);
  for (let p = 0; p < n; p++) counts[assign[p]]++;
  return centers
    .map((c, i) => {
      const rgb = c.map((v) => Math.round(v)) as RGB;
      return { rgb, hex: rgbToHex(rgb), share: counts[i] / n };
    })
    .filter((s) => s.share > 0)
    .sort((a, b) => b.share - a.share);
}

// ─── ASCII art ──────────────────────────────────────────────────────

export const ASCII_RAMPS = {
  classic: " .:-=+*#%@",
  detailed: " .'`^\",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$",
  blocks: " ░▒▓█",
  simple: " .oO@",
} as const;

/** Text art from grey values (0 = black), one character per value, `cols` per line. Dark pixels get dense characters unless `invert`. */
export function toAscii(gray: ArrayLike<number>, cols: number, ramp: string, invert = false): string {
  const chars = [...ramp];
  const last = chars.length - 1;
  const lines: string[] = [];
  for (let start = 0; start < gray.length; start += cols) {
    let line = "";
    for (let x = 0; x < cols && start + x < gray.length; x++) {
      const t = gray[start + x] / 255;
      line += chars[Math.round((invert ? t : 1 - t) * last)];
    }
    lines.push(line.replace(/\s+$/, ""));
  }
  return lines.join("\n");
}

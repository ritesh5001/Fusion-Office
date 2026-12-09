/**
 * Making parts of an image transparent by colour: chroma key (green and blue
 * screens) and lifting dark ink (signatures) off paper. Pure RGBA in, RGBA
 * out, so it is unit tested in Node.
 */
import type { RGB } from "./effects";

export interface ChromaOptions {
  key: RGB;
  /** 0–100: how far a colour can be from the key and still be removed. */
  tolerance: number;
  /** 0–100: width of the soft edge between removed and kept. */
  softness: number;
  /** Pull the key colour's tint off kept pixels (green fringes on hair and edges). */
  despill: boolean;
}

/** Hue-and-strength distance from the key: compares colours by chroma, so shadows on the screen still count as screen. */
function chromaDistance(r: number, g: number, b: number, key: RGB): number {
  // Project onto a chroma plane (YCbCr without the luma).
  const cb = (c: RGB) => -0.168736 * c[0] - 0.331264 * c[1] + 0.5 * c[2];
  const cr = (c: RGB) => 0.5 * c[0] - 0.418688 * c[1] - 0.081312 * c[2];
  const p: RGB = [r, g, b];
  return Math.hypot(cb(p) - cb(key), cr(p) - cr(key));
}

/** Remove a screen colour in place. Returns the share of pixels made fully transparent. */
export function chromaKey(data: Uint8ClampedArray, o: ChromaOptions): number {
  const inner = (o.tolerance / 100) * 120;
  const soft = Math.max(1, (o.softness / 100) * 80);
  const dominant = o.key[1] >= o.key[0] && o.key[1] >= o.key[2] ? 1 : o.key[2] >= o.key[0] ? 2 : 0;
  let cleared = 0;
  for (let i = 0; i < data.length; i += 4) {
    const d = chromaDistance(data[i], data[i + 1], data[i + 2], o.key);
    const a = d <= inner ? 0 : d >= inner + soft ? 1 : (d - inner) / soft;
    if (a === 0) cleared++;
    data[i + 3] = Math.min(data[i + 3], Math.round(a * 255));
    if (o.despill && a > 0) {
      // Clamp the screen channel to the larger of the other two.
      const others = [0, 1, 2].filter((c) => c !== dominant).map((c) => data[i + c]);
      const cap = Math.max(...others);
      if (data[i + dominant] > cap) data[i + dominant] = cap;
    }
  }
  return cleared / (data.length / 4);
}

export interface InkOptions {
  /** 0–255: pixels darker than this are ink. */
  cutoff: number;
  /** 0–100: soft edge width, for smooth pen strokes. */
  softness: number;
  /** Recolour the ink (e.g. "#0b3d91" for blue), or null to keep the original colours. */
  ink: RGB | null;
}

/** Keep dark strokes, make the paper transparent. Returns the share of pixels kept. */
export function liftInk(data: Uint8ClampedArray, o: InkOptions): number {
  const soft = Math.max(1, (o.softness / 100) * 90);
  let kept = 0;
  for (let i = 0; i < data.length; i += 4) {
    const l = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    const a = l <= o.cutoff - soft ? 1 : l >= o.cutoff ? 0 : (o.cutoff - l) / soft;
    data[i + 3] = Math.round(a * data[i + 3]);
    if (a > 0) kept++;
    if (o.ink && a > 0) {
      data[i] = o.ink[0];
      data[i + 1] = o.ink[1];
      data[i + 2] = o.ink[2];
    }
  }
  return kept / (data.length / 4);
}

/** The box around every pixel at least `minAlpha` opaque, or null if none. */
export function opaqueBounds(data: Uint8ClampedArray, width: number, height: number, minAlpha = 24): { x: number; y: number; width: number; height: number } | null {
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] < minAlpha) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}

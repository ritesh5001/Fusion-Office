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

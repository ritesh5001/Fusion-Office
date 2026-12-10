/**
 * Colour maths for the colour tools: parsing any CSS colour, converting between
 * HEX, RGB, HSL, HSV and OKLCH, WCAG 2 contrast, Tailwind-style 50–950 scales
 * and colour-wheel harmonies. Pure functions, no DOM.
 */

/** sRGB, 0–255 per channel, alpha 0–1. */
export interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

export interface Hsl {
  h: number;
  s: number;
  l: number;
}

export interface Oklch {
  l: number;
  c: number;
  h: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round = (v: number, d = 0) => {
  const f = 10 ** d;
  return Math.round(v * f) / f;
};
const hue = (h: number) => ((h % 360) + 360) % 360;

// ── CSS named colours ───────────────────────────────────────────────────────

const NAMED: Record<string, string> = {
  aliceblue: "f0f8ff", antiquewhite: "faebd7", aqua: "00ffff", aquamarine: "7fffd4", azure: "f0ffff", beige: "f5f5dc", bisque: "ffe4c4", black: "000000", blanchedalmond: "ffebcd", blue: "0000ff",
  blueviolet: "8a2be2", brown: "a52a2a", burlywood: "deb887", cadetblue: "5f9ea0", chartreuse: "7fff00", chocolate: "d2691e", coral: "ff7f50", cornflowerblue: "6495ed", cornsilk: "fff8dc", crimson: "dc143c",
  cyan: "00ffff", darkblue: "00008b", darkcyan: "008b8b", darkgoldenrod: "b8860b", darkgray: "a9a9a9", darkgreen: "006400", darkgrey: "a9a9a9", darkkhaki: "bdb76b", darkmagenta: "8b008b", darkolivegreen: "556b2f",
  darkorange: "ff8c00", darkorchid: "9932cc", darkred: "8b0000", darksalmon: "e9967a", darkseagreen: "8fbc8f", darkslateblue: "483d8b", darkslategray: "2f4f4f", darkslategrey: "2f4f4f", darkturquoise: "00ced1", darkviolet: "9400d3",
  deeppink: "ff1493", deepskyblue: "00bfff", dimgray: "696969", dimgrey: "696969", dodgerblue: "1e90ff", firebrick: "b22222", floralwhite: "fffaf0", forestgreen: "228b22", fuchsia: "ff00ff", gainsboro: "dcdcdc",
  ghostwhite: "f8f8ff", gold: "ffd700", goldenrod: "daa520", gray: "808080", green: "008000", greenyellow: "adff2f", grey: "808080", honeydew: "f0fff0", hotpink: "ff69b4", indianred: "cd5c5c",
  indigo: "4b0082", ivory: "fffff0", khaki: "f0e68c", lavender: "e6e6fa", lavenderblush: "fff0f5", lawngreen: "7cfc00", lemonchiffon: "fffacd", lightblue: "add8e6", lightcoral: "f08080", lightcyan: "e0ffff",
  lightgoldenrodyellow: "fafad2", lightgray: "d3d3d3", lightgreen: "90ee90", lightgrey: "d3d3d3", lightpink: "ffb6c1", lightsalmon: "ffa07a", lightseagreen: "20b2aa", lightskyblue: "87cefa", lightslategray: "778899", lightslategrey: "778899",
  lightsteelblue: "b0c4de", lightyellow: "ffffe0", lime: "00ff00", limegreen: "32cd32", linen: "faf0e6", magenta: "ff00ff", maroon: "800000", mediumaquamarine: "66cdaa", mediumblue: "0000cd", mediumorchid: "ba55d3",
  mediumpurple: "9370db", mediumseagreen: "3cb371", mediumslateblue: "7b68ee", mediumspringgreen: "00fa9a", mediumturquoise: "48d1cc", mediumvioletred: "c71585", midnightblue: "191970", mintcream: "f5fffa", mistyrose: "ffe4e1", moccasin: "ffe4b5",
  navajowhite: "ffdead", navy: "000080", oldlace: "fdf5e6", olive: "808000", olivedrab: "6b8e23", orange: "ffa500", orangered: "ff4500", orchid: "da70d6", palegoldenrod: "eee8aa", palegreen: "98fb98",
  paleturquoise: "afeeee", palevioletred: "db7093", papayawhip: "ffefd5", peachpuff: "ffdab9", peru: "cd853f", pink: "ffc0cb", plum: "dda0dd", powderblue: "b0e0e6", purple: "800080", rebeccapurple: "663399",
  red: "ff0000", rosybrown: "bc8f8f", royalblue: "4169e1", saddlebrown: "8b4513", salmon: "fa8072", sandybrown: "f4a460", seagreen: "2e8b57", seashell: "fff5ee", sienna: "a0522d", silver: "c0c0c0",
  skyblue: "87ceeb", slateblue: "6a5acd", slategray: "708090", slategrey: "708090", snow: "fffafa", springgreen: "00ff7f", steelblue: "4682b4", tan: "d2b48c", teal: "008080", thistle: "d8bfd8",
  tomato: "ff6347", turquoise: "40e0d0", violet: "ee82ee", wheat: "f5deb3", white: "ffffff", whitesmoke: "f5f5f5", yellow: "ffff00", yellowgreen: "9acd32",
};

/** The CSS name of an exact colour, if it has one. */
export function colorName(c: Rgba): string | null {
  const hex = toHex({ ...c, a: 1 }).slice(1);
  for (const [name, v] of Object.entries(NAMED)) if (v === hex) return name;
  return null;
}

// ── Parsing ─────────────────────────────────────────────────────────────────

function num(s: string, scale: number): number {
  const t = s.trim();
  if (t.endsWith("%")) return (parseFloat(t) / 100) * scale;
  return parseFloat(t);
}

function angle(s: string): number {
  const t = s.trim().toLowerCase();
  const v = parseFloat(t);
  if (t.endsWith("turn")) return v * 360;
  if (t.endsWith("rad")) return (v * 180) / Math.PI;
  if (t.endsWith("grad")) return v * 0.9;
  return v;
}

/** Splits "a, b, c / d" or "a b c / d" into channel strings and alpha. */
function args(inner: string): { parts: string[]; alpha?: string } {
  const [main, slash] = inner.split("/");
  const parts = main.includes(",") ? main.split(",").map((x) => x.trim()) : main.trim().split(/\s+/);
  let alpha: string | undefined = slash?.trim();
  if (!alpha && parts.length === 4) alpha = parts.pop();
  return { parts, alpha };
}

const alphaOf = (s?: string) => (s === undefined || s === "" ? 1 : clamp(num(s, 1), 0, 1));

/**
 * Reads any common colour notation: #rgb, #rgba, #rrggbb, #rrggbbaa, bare hex,
 * rgb(), hsl(), hsv() / hsb(), hwb(), oklch(), oklab() and CSS names.
 * Returns null when it can't.
 */
export function parseColor(input: string): Rgba | null {
  const s = input.trim().toLowerCase().replace(/;$/, "");
  if (!s) return null;
  if (NAMED[s]) return parseColor(`#${NAMED[s]}`);
  if (s === "transparent") return { r: 0, g: 0, b: 0, a: 0 };
  const hex = s.match(/^#?([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/);
  if (hex) {
    let h = hex[1];
    if (h.length <= 4) h = [...h].map((c) => c + c).join("");
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: h.length === 8 ? round(parseInt(h.slice(6, 8), 16) / 255, 3) : 1 };
  }
  const fn = s.match(/^([a-z]+)\((.*)\)$/);
  if (!fn) return null;
  const { parts, alpha } = args(fn[2]);
  if (parts.length < 3 || parts.slice(0, 3).some((p) => p === "" || Number.isNaN(parseFloat(p)))) return null;
  const a = alphaOf(alpha);
  switch (fn[1]) {
    case "rgb":
    case "rgba":
      return { r: clamp(round(num(parts[0], 255)), 0, 255), g: clamp(round(num(parts[1], 255)), 0, 255), b: clamp(round(num(parts[2], 255)), 0, 255), a };
    case "hsl":
    case "hsla":
      return { ...hslToRgb({ h: angle(parts[0]), s: clamp(parseFloat(parts[1]), 0, 100), l: clamp(parseFloat(parts[2]), 0, 100) }), a };
    case "hsv":
    case "hsb":
      return { ...hsvToRgb(angle(parts[0]), clamp(parseFloat(parts[1]), 0, 100), clamp(parseFloat(parts[2]), 0, 100)), a };
    case "hwb": {
      let w = clamp(parseFloat(parts[1]), 0, 100) / 100;
      let bk = clamp(parseFloat(parts[2]), 0, 100) / 100;
      if (w + bk > 1) {
        const t = w + bk;
        w /= t;
        bk /= t;
      }
      const base = hslToRgb({ h: angle(parts[0]), s: 100, l: 50 });
      const f = (v: number) => round((v / 255) * (1 - w - bk) * 255 + w * 255);
      return { r: f(base.r), g: f(base.g), b: f(base.b), a };
    }
    case "oklch": {
      const l = parts[0].trim().endsWith("%") ? parseFloat(parts[0]) / 100 : parseFloat(parts[0]);
      const c = parts[1].trim().endsWith("%") ? (parseFloat(parts[1]) / 100) * 0.4 : parseFloat(parts[1]);
      return { ...oklchToRgb({ l, c, h: angle(parts[2]) }), a };
    }
    case "oklab": {
      const l = parts[0].trim().endsWith("%") ? parseFloat(parts[0]) / 100 : parseFloat(parts[0]);
      return { ...oklabToRgb(l, parseFloat(parts[1]), parseFloat(parts[2])), a };
    }
    default:
      return null;
  }
}

// ── Conversions ─────────────────────────────────────────────────────────────

const h2 = (v: number) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0");

/** #rrggbb, or #rrggbbaa when not opaque. */
export function toHex(c: Rgba): string {
  return `#${h2(c.r)}${h2(c.g)}${h2(c.b)}${c.a < 1 ? h2(c.a * 255) : ""}`;
}

export function rgbToHsl({ r, g, b }: Rgba): Hsl {
  const R = r / 255;
  const G = g / 255;
  const B = b / 255;
  const max = Math.max(R, G, B);
  const min = Math.min(R, G, B);
  const l = (max + min) / 2;
  const d = max - min;
  if (!d) return { h: 0, s: 0, l: l * 100 };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = max === R ? ((G - B) / d) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  h *= 60;
  return { h: hue(h), s: s * 100, l: l * 100 };
}

export function hslToRgb({ h, s, l }: Hsl): Rgba {
  const S = s / 100;
  const L = l / 100;
  const k = (n: number) => (n + hue(h) / 30) % 12;
  const a = S * Math.min(L, 1 - L);
  const f = (n: number) => L - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return { r: round(f(0) * 255), g: round(f(8) * 255), b: round(f(4) * 255), a: 1 };
}

export function rgbToHsv({ r, g, b }: Rgba): { h: number; s: number; v: number } {
  const R = r / 255;
  const G = g / 255;
  const B = b / 255;
  const max = Math.max(R, G, B);
  const d = max - Math.min(R, G, B);
  const h = rgbToHsl({ r, g, b, a: 1 }).h;
  return { h, s: max ? (d / max) * 100 : 0, v: max * 100 };
}

export function hsvToRgb(h: number, s: number, v: number): Rgba {
  const S = s / 100;
  const V = v / 100;
  const f = (n: number) => {
    const k = (n + hue(h) / 60) % 6;
    return V - V * S * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return { r: round(f(5) * 255), g: round(f(3) * 255), b: round(f(1) * 255), a: 1 };
}

const toLinear = (v: number) => {
  const x = v / 255;
  return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
};
const fromLinear = (x: number) => 255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);

/** OKLab from sRGB (Björn Ottosson's matrices). */
export function rgbToOklab({ r, g, b }: Rgba): { l: number; a: number; b: number } {
  const R = toLinear(r);
  const G = toLinear(g);
  const B = toLinear(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return {
    l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
}

/** Linear sRGB (may fall outside 0–1 when the colour is out of gamut). */
function oklabToLinear(L: number, a: number, b: number): [number, number, number] {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}

export function oklabToRgb(L: number, a: number, b: number): Rgba {
  const [r, g, bl] = oklabToLinear(L, a, b);
  return { r: clamp(round(fromLinear(r)), 0, 255), g: clamp(round(fromLinear(g)), 0, 255), b: clamp(round(fromLinear(bl)), 0, 255), a: 1 };
}

export function rgbToOklch(c: Rgba): Oklch {
  const { l, a, b } = rgbToOklab(c);
  const ch = Math.hypot(a, b);
  return { l, c: ch, h: ch < 1e-4 ? 0 : hue((Math.atan2(b, a) * 180) / Math.PI) };
}

const inGamut = (o: Oklch) => {
  const rad = (o.h * Math.PI) / 180;
  return oklabToLinear(o.l, o.c * Math.cos(rad), o.c * Math.sin(rad)).every((v) => v >= -1e-4 && v <= 1 + 1e-4);
};

/** OKLCH to sRGB, lowering chroma until the colour fits (CSS gamut mapping, simplified). */
export function oklchToRgb(o: Oklch): Rgba {
  let { c } = o;
  const l = clamp(o.l, 0, 1);
  if (!inGamut({ l, c, h: o.h })) {
    let lo = 0;
    let hi = c;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (inGamut({ l, c: mid, h: o.h })) lo = mid;
      else hi = mid;
    }
    c = lo;
  }
  const rad = (o.h * Math.PI) / 180;
  return oklabToRgb(l, c * Math.cos(rad), c * Math.sin(rad));
}

// ── Formatting ──────────────────────────────────────────────────────────────

export interface Formats {
  hex: string;
  rgb: string;
  hsl: string;
  hsv: string;
  hwb: string;
  oklch: string;
  name: string | null;
}

const alphaPart = (a: number) => (a < 1 ? ` / ${round(a, 2)}` : "");

export function formats(c: Rgba): Formats {
  const hsl = rgbToHsl(c);
  const hsv = rgbToHsv(c);
  const ok = rgbToOklch(c);
  const max = Math.max(c.r, c.g, c.b) / 255;
  const min = Math.min(c.r, c.g, c.b) / 255;
  return {
    hex: toHex(c),
    rgb: `rgb(${c.r} ${c.g} ${c.b}${alphaPart(c.a)})`,
    hsl: `hsl(${round(hsl.h)} ${round(hsl.s)}% ${round(hsl.l)}%${alphaPart(c.a)})`,
    hsv: `hsv(${round(hsv.h)}, ${round(hsv.s)}%, ${round(hsv.v)}%)`,
    hwb: `hwb(${round(hsl.h)} ${round(min * 100)}% ${round((1 - max) * 100)}%${alphaPart(c.a)})`,
    oklch: `oklch(${round(ok.l * 100, 1)}% ${round(ok.c, 3)} ${round(ok.h, 1)}${alphaPart(c.a)})`,
    name: c.a === 1 ? colorName(c) : null,
  };
}

// ── Contrast (WCAG 2.x) ─────────────────────────────────────────────────────

/** Relative luminance, 0 (black) to 1 (white). */
export function luminance(c: Rgba): number {
  return 0.2126 * toLinear(c.r) + 0.7152 * toLinear(c.g) + 0.0722 * toLinear(c.b);
}

/** Puts a see-through colour over its background, as the screen shows it. */
export function flatten(fg: Rgba, bg: Rgba): Rgba {
  const a = fg.a;
  return { r: round(fg.r * a + bg.r * (1 - a)), g: round(fg.g * a + bg.g * (1 - a)), b: round(fg.b * a + bg.b * (1 - a)), a: 1 };
}

/** WCAG contrast ratio, 1 to 21. Transparency in the text colour is blended onto the background. */
export function contrastRatio(fg: Rgba, bg: Rgba): number {
  const solidBg = bg.a < 1 ? flatten(bg, { r: 255, g: 255, b: 255, a: 1 }) : bg;
  const f = luminance(fg.a < 1 ? flatten(fg, solidBg) : fg);
  const b = luminance(solidBg);
  return (Math.max(f, b) + 0.05) / (Math.min(f, b) + 0.05);
}

export interface WcagResult {
  ratio: number;
  aaNormal: boolean;
  aaLarge: boolean;
  aaaNormal: boolean;
  aaaLarge: boolean;
  /** Icons, borders and form controls (1.4.11). */
  ui: boolean;
}

/** WCAG checks round down to two decimals: 4.499 fails AA, as browsers' audits treat it. */
export function wcag(fg: Rgba, bg: Rgba): WcagResult {
  const ratio = Math.floor(contrastRatio(fg, bg) * 100) / 100;
  return { ratio, aaNormal: ratio >= 4.5, aaLarge: ratio >= 3, aaaNormal: ratio >= 7, aaaLarge: ratio >= 4.5, ui: ratio >= 3 };
}

/** A short grade for a matrix cell. */
export function grade(ratio: number): "AAA" | "AA" | "AA large" | "Fail" {
  return ratio >= 7 ? "AAA" : ratio >= 4.5 ? "AA" : ratio >= 3 ? "AA large" : "Fail";
}

/**
 * The closest colour to `fg` (same hue and chroma, lightness moved as little as
 * possible) that reaches `target` against `bg`. Null if no lightness does.
 */
export function fixContrast(fg: Rgba, bg: Rgba, target: number): Rgba | null {
  if (contrastRatio(fg, bg) >= target) return fg;
  const o = rgbToOklch(fg);
  let best: Rgba | null = null;
  let bestDist = Infinity;
  for (const dir of [-1, 1]) {
    for (let step = 1; step <= 100; step++) {
      const l = o.l + (dir * step) / 100;
      if (l < 0 || l > 1) break;
      const c = { ...oklchToRgb({ ...o, l }), a: fg.a };
      if (contrastRatio(c, bg) >= target) {
        if (step < bestDist) {
          bestDist = step;
          best = c;
        }
        break;
      }
    }
  }
  return best;
}

// ── Scales ──────────────────────────────────────────────────────────────────

export const SHADE_STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;
export type ShadeStep = (typeof SHADE_STEPS)[number];

/** OKLCH lightness of each step, close to Tailwind v4's own palettes. */
const STEP_L: Record<ShadeStep, number> = { 50: 0.971, 100: 0.936, 200: 0.885, 300: 0.808, 400: 0.704, 500: 0.637, 600: 0.577, 700: 0.505, 800: 0.444, 900: 0.396, 950: 0.258 };
/** Share of the colour's chroma kept at each step: pale and very dark steps carry less colour. */
const STEP_C: Record<ShadeStep, number> = { 50: 0.12, 100: 0.25, 200: 0.45, 300: 0.7, 400: 0.9, 500: 1, 600: 0.98, 700: 0.88, 800: 0.75, 900: 0.62, 950: 0.45 };

export interface Shade {
  step: ShadeStep;
  hex: string;
  oklch: Oklch;
  /** The step the input colour sits on, kept exactly. */
  base: boolean;
}

/**
 * A 50–950 scale around one colour. The input lands, unchanged, on the step
 * whose lightness is nearest; the other steps keep its hue in OKLCH so the
 * whole ramp reads as one colour.
 */
export function shadeScale(input: Rgba): Shade[] {
  const o = rgbToOklch({ ...input, a: 1 });
  const baseStep = SHADE_STEPS.reduce((best, s) => (Math.abs(STEP_L[s] - o.l) < Math.abs(STEP_L[best] - o.l) ? s : best), 500 as ShadeStep);
  const peak = o.c / STEP_C[baseStep];
  return SHADE_STEPS.map((step) => {
    if (step === baseStep) return { step, hex: toHex({ ...input, a: 1 }), oklch: o, base: true };
    const target: Oklch = { l: STEP_L[step], c: Math.min(0.37, peak * STEP_C[step]), h: o.h };
    const rgb = oklchToRgb(target);
    return { step, hex: toHex(rgb), oklch: rgbToOklch(rgb), base: false };
  });
}

/** CSS for a scale: Tailwind v4 @theme block, plain custom properties, or a v3 config object. */
export function scaleCode(name: string, shades: Shade[], kind: "theme" | "vars" | "v3" | "oklch"): string {
  const key = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "brand";
  const ok = (s: Shade) => `oklch(${round(s.oklch.l * 100, 1)}% ${round(s.oklch.c, 3)} ${round(s.oklch.h, 1)})`;
  if (kind === "theme") return `@theme {\n${shades.map((s) => `  --color-${key}-${s.step}: ${s.hex};`).join("\n")}\n}`;
  if (kind === "oklch") return `@theme {\n${shades.map((s) => `  --color-${key}-${s.step}: ${ok(s)};`).join("\n")}\n}`;
  if (kind === "vars") return `:root {\n${shades.map((s) => `  --${key}-${s.step}: ${s.hex};`).join("\n")}\n}`;
  return `// tailwind.config.js → theme.extend.colors\n${JSON.stringify({ [key]: Object.fromEntries(shades.map((s) => [s.step, s.hex])) }, null, 2)}`;
}

// ── Harmonies ───────────────────────────────────────────────────────────────

export const HARMONIES = {
  complementary: { label: "Complementary", offsets: [0, 180] },
  analogous: { label: "Analogous", offsets: [-30, 0, 30] },
  triadic: { label: "Triadic", offsets: [0, 120, 240] },
  split: { label: "Split complementary", offsets: [0, 150, 210] },
  tetradic: { label: "Tetradic", offsets: [0, 90, 180, 270] },
  square: { label: "Square", offsets: [0, 90, 180, 270] },
  monochrome: { label: "Monochromatic", offsets: [] as number[] },
} as const;
export type Harmony = keyof typeof HARMONIES;

/** Colours on the HSL wheel around a base colour. Tetradic is a rectangle (60° / 120°). */
export function harmony(base: Rgba, kind: Harmony): string[] {
  const hsl = rgbToHsl(base);
  if (kind === "monochrome") return [-30, -15, 0, 15, 30].map((d) => (d ? toHex(hslToRgb({ ...hsl, l: clamp(hsl.l + d, 5, 95) })) : toHex({ ...base, a: 1 })));
  const offsets = kind === "tetradic" ? [0, 60, 180, 240] : HARMONIES[kind].offsets;
  return offsets.map((o) => (o ? toHex(hslToRgb({ ...hsl, h: hsl.h + o })) : toHex({ ...base, a: 1 })));
}

/** Mixes toward white (tints) or black (shades) in even steps, in sRGB like most design tools. */
export function mixSteps(base: Rgba, toward: "white" | "black", steps: number): string[] {
  const t = toward === "white" ? 255 : 0;
  return Array.from({ length: steps }, (_, i) => {
    const k = (i + 1) / (steps + 1);
    return toHex({ r: base.r + (t - base.r) * k, g: base.g + (t - base.g) * k, b: base.b + (t - base.b) * k, a: 1 });
  });
}

/** Text colour (black or white) that reads best on a background. */
export const readableOn = (bg: Rgba) => (contrastRatio({ r: 0, g: 0, b: 0, a: 1 }, bg) >= contrastRatio({ r: 255, g: 255, b: 255, a: 1 }, bg) ? "#000000" : "#ffffff");

/** Pulls every colour out of free text (one per line, or comma / space separated). */
export function parseColorList(text: string): { input: string; color: Rgba }[] {
  const tokens = text.match(/#[0-9a-f]{3,8}\b|(?:rgba?|hsla?|hsv|hsb|hwb|oklch|oklab)\([^)]*\)|\b[a-z]{3,20}\b/gi) ?? [];
  const out: { input: string; color: Rgba }[] = [];
  const seen = new Set<string>();
  for (const t of tokens) {
    const c = parseColor(t);
    if (!c) continue;
    const key = toHex(c);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ input: t, color: c });
  }
  return out;
}

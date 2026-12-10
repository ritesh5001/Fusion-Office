/**
 * CSS generators for the design studio: shadows, radii, glass, soft UI,
 * neo-brutalism, buttons, blobs, grain and grids. Each returns plain CSS
 * (and, where it maps cleanly, Tailwind classes). Pure functions.
 */
import { hslToRgb, parseColor, readableOn, rgbToHsl, toHex } from "./color";

const r2 = (v: number) => Math.round(v * 100) / 100;
const px = (v: number) => (v === 0 ? "0" : `${r2(v)}px`);

/** rgb(r g b / a), or the hex when opaque. */
export function rgba(hex: string, alpha = 1): string {
  const c = parseColor(hex) ?? { r: 0, g: 0, b: 0, a: 1 };
  const a = r2(alpha * c.a);
  return a >= 1 ? toHex({ ...c, a: 1 }) : `rgb(${c.r} ${c.g} ${c.b} / ${a})`;
}

/** Lightens (+) or darkens (−) a colour by HSL lightness points. */
export function shiftLight(hex: string, by: number): string {
  const c = parseColor(hex) ?? { r: 128, g: 128, b: 128, a: 1 };
  const h = rgbToHsl(c);
  return toHex(hslToRgb({ ...h, l: Math.min(100, Math.max(0, h.l + by)) }));
}

// ── Box and text shadows ────────────────────────────────────────────────────

export interface ShadowLayer {
  x: number;
  y: number;
  blur: number;
  spread: number;
  color: string;
  alpha: number;
  inset: boolean;
}

export const shadowLayerCss = (l: ShadowLayer) => `${l.inset ? "inset " : ""}${px(l.x)} ${px(l.y)} ${px(l.blur)} ${px(l.spread)} ${rgba(l.color, l.alpha)}`;
export const boxShadowCss = (layers: ShadowLayer[]) => (layers.length ? layers.map(shadowLayerCss).join(",\n    ") : "none");

/**
 * A smooth, natural shadow made of several layers whose offset and blur grow
 * on an ease-in curve while each layer stays faint (the "layered shadow" trick).
 */
export function smoothShadow(o: { layers: number; distance: number; blur: number; alpha: number; color: string; angle: number }): ShadowLayer[] {
  const n = Math.max(1, Math.min(10, Math.round(o.layers)));
  const rad = (o.angle * Math.PI) / 180;
  return Array.from({ length: n }, (_, i) => {
    const t = ((i + 1) / n) ** 2;
    const d = o.distance * t;
    return { x: r2(Math.cos(rad) * d), y: r2(Math.sin(rad) * d), blur: r2(o.blur * t), spread: 0, color: o.color, alpha: r2(o.alpha / Math.sqrt(n)), inset: false };
  });
}

export interface TextShadowLayer {
  x: number;
  y: number;
  blur: number;
  color: string;
  alpha: number;
}

export const textShadowCss = (layers: TextShadowLayer[]) => (layers.length ? layers.map((l) => `${px(l.x)} ${px(l.y)} ${px(l.blur)} ${rgba(l.color, l.alpha)}`).join(",\n    ") : "none");

/** Stacked 1 px steps toward a direction: the classic 3D extruded lettering. */
export function extrude(depth: number, angle: number, color: string, fade: boolean): TextShadowLayer[] {
  const rad = (angle * Math.PI) / 180;
  const n = Math.max(1, Math.min(40, Math.round(depth)));
  return Array.from({ length: n }, (_, i) => ({ x: r2(Math.cos(rad) * (i + 1)), y: r2(Math.sin(rad) * (i + 1)), blur: 0, color, alpha: fade ? r2(1 - (i / n) * 0.7) : 1 }));
}

/** Soft glow rings around text. */
export const glow = (color: string, size: number): TextShadowLayer[] => [0.25, 0.5, 1, 2].map((k) => ({ x: 0, y: 0, blur: r2(size * k), color, alpha: 1 }));

// ── Border radius ───────────────────────────────────────────────────────────

export interface Corners {
  tl: number;
  tr: number;
  br: number;
  bl: number;
}

/** The shortest border-radius shorthand for four corners. */
export function radiusShorthand(c: Corners, unit = "px"): string {
  const v = (n: number) => (n === 0 ? "0" : `${r2(n)}${unit}`);
  const { tl, tr, br, bl } = c;
  if (tl === tr && tr === br && br === bl) return v(tl);
  if (tl === br && tr === bl) return `${v(tl)} ${v(tr)}`;
  if (tr === bl) return `${v(tl)} ${v(tr)} ${v(br)}`;
  return `${v(tl)} ${v(tr)} ${v(br)} ${v(bl)}`;
}

/** Tailwind classes for corners in px, using arbitrary values where needed. */
export function radiusTailwind(c: Corners): string {
  const NAMED: Record<number, string> = { 0: "none", 2: "xs", 4: "sm", 6: "md", 8: "lg", 12: "xl", 16: "2xl", 24: "3xl", 9999: "full" };
  const cls = (prefix: string, n: number) => (NAMED[n] ? `${prefix}-${NAMED[n]}` : `${prefix}-[${r2(n)}px]`);
  const { tl, tr, br, bl } = c;
  if (tl === tr && tr === br && br === bl) return cls("rounded", tl);
  return [cls("rounded-tl", tl), cls("rounded-tr", tr), cls("rounded-br", br), cls("rounded-bl", bl)].join(" ");
}

// ── Blobs ───────────────────────────────────────────────────────────────────

/** Small seeded generator so a blob can be shared and recreated. */
export function seeded(seed: number) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * An organic blob as an eight-value border-radius ("a b c d / e f g h").
 * Opposite values add up to 100% so the edges meet without flat spots;
 * `wobble` (0–100) sets how far from a circle it gets.
 */
export function blobRadius(seed: number, wobble: number): string {
  const rnd = seeded(seed);
  const spread = Math.max(0, Math.min(45, (wobble / 100) * 45));
  const pick = () => Math.round(50 - spread + rnd() * spread * 2);
  const [a, b, e, f] = [pick(), pick(), pick(), pick()];
  return `${a}% ${100 - a}% ${100 - b}% ${b}% / ${e}% ${f}% ${100 - f}% ${100 - e}%`;
}

// ── Glass, soft UI, neo-brutalism ───────────────────────────────────────────

export interface GlassOpts {
  tint: string;
  opacity: number;
  blur: number;
  saturation: number;
  border: number;
  radius: number;
  shadow: boolean;
}

export function glassCss(o: GlassOpts): string {
  const lines = [
    `background: ${rgba(o.tint, o.opacity / 100)};`,
    `-webkit-backdrop-filter: blur(${o.blur}px) saturate(${o.saturation}%);`,
    `backdrop-filter: blur(${o.blur}px) saturate(${o.saturation}%);`,
    `border: 1px solid ${rgba(o.tint, o.border / 100)};`,
    `border-radius: ${o.radius}px;`,
  ];
  if (o.shadow) lines.push("box-shadow: 0 8px 32px rgb(0 0 0 / 0.18);");
  return lines.join("\n");
}

export function glassTailwind(o: GlassOpts): string {
  const c = parseColor(o.tint) ?? { r: 255, g: 255, b: 255, a: 1 };
  const isWhite = toHex(c) === "#ffffff";
  const base = isWhite ? "white" : `[${toHex(c)}]`;
  return [`bg-${base}/${o.opacity}`, `backdrop-blur-[${o.blur}px]`, `backdrop-saturate-[${o.saturation}%]`, `border border-${base}/${o.border}`, `rounded-[${o.radius}px]`, o.shadow ? "shadow-[0_8px_32px_rgb(0_0_0/0.18)]" : ""].filter(Boolean).join(" ");
}

export type SoftShape = "flat" | "concave" | "convex" | "pressed";

export interface SoftOpts {
  color: string;
  distance: number;
  blur: number;
  intensity: number;
  radius: number;
  shape: SoftShape;
  /** Where the light comes from: 0 top-left, 90 top-right, 180 bottom-right, 270 bottom-left. */
  light: number;
}

/** Neumorphism: one light and one dark shadow in the background colour. */
export function softUi(o: SoftOpts): { css: string; dark: string; light: string } {
  const k = o.intensity;
  const dark = shiftLight(o.color, -k);
  const light = shiftLight(o.color, k);
  const dir = [
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1],
  ][Math.round(((o.light % 360) + 360) / 90) % 4];
  const dx = o.distance * dir[0];
  const dy = o.distance * dir[1];
  const inset = o.shape === "pressed" ? "inset " : "";
  const shadow = `${inset}${px(dx)} ${px(dy)} ${px(o.blur)} ${dark},\n    ${inset}${px(-dx)} ${px(-dy)} ${px(o.blur)} ${light}`;
  const angle = (135 + o.light + 360) % 360;
  const bg = o.shape === "concave" ? `linear-gradient(${angle}deg, ${shiftLight(o.color, -k / 2)}, ${shiftLight(o.color, k / 2)})` : o.shape === "convex" ? `linear-gradient(${angle}deg, ${shiftLight(o.color, k / 2)}, ${shiftLight(o.color, -k / 2)})` : o.color;
  return { css: `border-radius: ${o.radius}px;\nbackground: ${bg};\nbox-shadow: ${shadow};`, dark, light };
}

export interface BrutalOpts {
  bg: string;
  ink: string;
  border: number;
  offset: number;
  radius: number;
  hover: boolean;
}

export function brutalCss(o: BrutalOpts, selector = ".card"): string {
  const base = `${selector} {\n  background: ${o.bg};\n  color: ${o.ink};\n  border: ${o.border}px solid ${o.ink};\n  border-radius: ${o.radius}px;\n  box-shadow: ${o.offset}px ${o.offset}px 0 0 ${o.ink};\n  transition: transform 0.12s ease, box-shadow 0.12s ease;\n}`;
  if (!o.hover) return base;
  const half = Math.round(o.offset / 2);
  return `${base}\n\n${selector}:hover {\n  transform: translate(${half - o.offset}px, ${half - o.offset}px);\n  box-shadow: ${o.offset + (o.offset - half)}px ${o.offset + (o.offset - half)}px 0 0 ${o.ink};\n}\n\n${selector}:active {\n  transform: translate(${o.offset}px, ${o.offset}px);\n  box-shadow: 0 0 0 0 ${o.ink};\n}`;
}

// ── Buttons ─────────────────────────────────────────────────────────────────

export type ButtonStyle = "solid" | "outline" | "soft" | "gradient" | "brutal" | "ghost";

export interface ButtonOpts {
  style: ButtonStyle;
  color: string;
  color2: string;
  text: string;
  padX: number;
  padY: number;
  radius: number;
  size: number;
  weight: number;
  shadow: boolean;
}

/** Black or white text, whichever has more contrast on the fill. */
const onFill = (hex: string) => readableOn(parseColor(hex) ?? { r: 0, g: 0, b: 0, a: 1 });

/** A button rule with hover, active and keyboard-focus states. */
export function buttonCss(o: ButtonOpts, selector = ".btn"): string {
  const ink = o.text || onFill(o.color);
  const base = [`display: inline-flex;`, `align-items: center;`, `justify-content: center;`, `gap: 0.5em;`, `padding: ${o.padY}px ${o.padX}px;`, `font: ${o.weight} ${o.size}px/1.2 system-ui, sans-serif;`, `border-radius: ${o.radius}px;`, `cursor: pointer;`, `transition: background-color 0.15s, color 0.15s, box-shadow 0.15s, transform 0.1s;`];
  let rest: string[] = [];
  let hover: string[] = [];
  let active = ["transform: translateY(1px);"];
  switch (o.style) {
    case "solid":
      rest = [`background: ${o.color};`, `color: ${ink};`, `border: 1px solid transparent;`, o.shadow ? `box-shadow: 0 1px 2px rgb(0 0 0 / 0.12), 0 4px 12px ${rgba(o.color, 0.3)};` : ""];
      hover = [`background: ${shiftLight(o.color, -8)};`];
      break;
    case "outline":
      rest = [`background: transparent;`, `color: ${o.color};`, `border: 2px solid ${o.color};`];
      hover = [`background: ${o.color};`, `color: ${onFill(o.color)};`];
      break;
    case "soft":
      rest = [`background: ${rgba(o.color, 0.14)};`, `color: ${shiftLight(o.color, -12)};`, `border: 1px solid transparent;`];
      hover = [`background: ${rgba(o.color, 0.24)};`];
      break;
    case "ghost":
      rest = [`background: transparent;`, `color: ${o.color};`, `border: 1px solid transparent;`];
      hover = [`background: ${rgba(o.color, 0.1)};`];
      break;
    case "gradient":
      rest = [`background: linear-gradient(135deg, ${o.color}, ${o.color2});`, `color: ${ink};`, `border: 0;`, o.shadow ? `box-shadow: 0 6px 18px ${rgba(o.color2, 0.35)};` : ""];
      hover = [`filter: brightness(1.08);`];
      break;
    case "brutal":
      rest = [`background: ${o.color};`, `color: #111111;`, `border: 2px solid #111111;`, `box-shadow: 4px 4px 0 #111111;`];
      hover = [`transform: translate(-1px, -1px);`, `box-shadow: 5px 5px 0 #111111;`];
      active = [`transform: translate(4px, 4px);`, `box-shadow: 0 0 0 #111111;`];
      break;
  }
  const block = (sel: string, lines: string[]) => `${sel} {\n${lines.filter(Boolean).map((l) => `  ${l}`).join("\n")}\n}`;
  return [
    block(selector, [...base, ...rest]),
    block(`${selector}:hover`, hover),
    block(`${selector}:active`, active),
    block(`${selector}:focus-visible`, [`outline: 2px solid ${o.style === "gradient" ? o.color2 : o.color};`, `outline-offset: 2px;`]),
    block(`${selector}:disabled`, [`opacity: 0.5;`, `cursor: not-allowed;`, `transform: none;`]),
  ].join("\n\n");
}

/** Pulls `prop: value;` pairs out of a rule body into a React style object (for live previews). */
export function cssToStyle(css: string): Record<string, string> {
  const style: Record<string, string> = {};
  const body = css.replace(/\/\*[\s\S]*?\*\//g, "");
  for (const m of body.matchAll(/(^|[;{\n])\s*(-?[a-z-]+)\s*:\s*([^;{}]+);/g)) {
    const prop = m[2].startsWith("-webkit-") ? `Webkit${m[2].slice(8).replace(/-([a-z])/g, (_, c) => c.toUpperCase()).replace(/^./, (c) => c.toUpperCase())}` : m[2].replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    style[prop] = m[3].trim().replace(/\s+/g, " ");
  }
  return style;
}

/** The declarations of the first rule matching `selector` (e.g. ".btn:hover"). */
export function ruleBody(css: string, selector: string): string {
  const i = css.indexOf(`${selector} {`);
  if (i < 0) return "";
  const start = css.indexOf("{", i) + 1;
  return css.slice(start, css.indexOf("}", start));
}

// ── Grain (SVG noise) ───────────────────────────────────────────────────────

export interface GrainOpts {
  frequency: number;
  octaves: number;
  opacity: number;
  size: number;
  mono: boolean;
}

/** A tiny tiling SVG with feTurbulence: real noise at any resolution, a few hundred bytes. */
export function grainSvg(o: GrainOpts): string {
  const sat = o.mono ? `<feColorMatrix type="saturate" values="0"/>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${o.size}" height="${o.size}"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="${o.frequency}" numOctaves="${o.octaves}" stitchTiles="stitch"/>${sat}</filter><rect width="100%" height="100%" filter="url(#n)" opacity="${r2(o.opacity / 100)}"/></svg>`;
}

/** A url("data:…") for CSS, encoded compactly (only the characters CSS needs escaped). */
export function svgDataUrl(svg: string): string {
  const enc = svg.replace(/"/g, "'").replace(/%/g, "%25").replace(/#/g, "%23").replace(/</g, "%3C").replace(/>/g, "%3E").replace(/\s+/g, " ");
  return `url("data:image/svg+xml,${enc}")`;
}

// ── CSS grid ────────────────────────────────────────────────────────────────

export interface GridOpts {
  mode: "tracks" | "auto-fit" | "auto-fill";
  columns: string[];
  rows: string[];
  min: number;
  colGap: number;
  rowGap: number;
  items: number;
  areas: string;
}

/** Collapses equal tracks into repeat(): "1fr 1fr 1fr" → "repeat(3, 1fr)". */
export function tracks(list: string[]): string {
  const t = list.map((x) => x.trim()).filter(Boolean);
  if (!t.length) return "none";
  if (t.length > 1 && t.every((x) => x === t[0])) return `repeat(${t.length}, ${t[0]})`;
  return t.join(" ");
}

/** Area names from a template, row by row; null when rows differ in length or an area isn't a rectangle. */
export function parseAreas(text: string): string[][] | null {
  const rows = text
    .split("\n")
    .map((l) => l.trim().replace(/^["']|["']$/g, "").trim())
    .filter(Boolean)
    .map((l) => l.split(/\s+/));
  if (!rows.length) return null;
  if (rows.some((r) => r.length !== rows[0].length)) return null;
  const names = new Set(rows.flat().filter((n) => !/^\.+$/.test(n)));
  for (const name of names) {
    let top = Infinity;
    let left = Infinity;
    let bottom = -1;
    let right = -1;
    rows.forEach((r, y) => r.forEach((n, x) => {
      if (n !== name) return;
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
      left = Math.min(left, x);
      right = Math.max(right, x);
    }));
    for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) if (rows[y][x] !== name) return null;
  }
  return rows;
}

export function gridCss(o: GridOpts): string {
  const lines = ["display: grid;"];
  if (o.mode === "tracks") lines.push(`grid-template-columns: ${tracks(o.columns)};`);
  else lines.push(`grid-template-columns: repeat(${o.mode}, minmax(min(${o.min}px, 100%), 1fr));`);
  const rows = tracks(o.rows);
  if (rows !== "none") lines.push(`grid-template-rows: ${rows};`);
  const areas = o.mode === "tracks" && o.areas.trim() ? parseAreas(o.areas) : null;
  if (areas) lines.push(`grid-template-areas:\n${areas.map((r) => `    "${r.join(" ")}"`).join("\n")};`);
  lines.push(o.colGap === o.rowGap ? `gap: ${px(o.colGap)};` : `gap: ${px(o.rowGap)} ${px(o.colGap)};`);
  let css = `.grid {\n${lines.map((l) => `  ${l}`).join("\n")}\n}`;
  if (areas) {
    const names = [...new Set(areas.flat().filter((n) => !/^\.+$/.test(n)))];
    css += names.map((n) => `\n\n.${n} {\n  grid-area: ${n};\n}`).join("");
  }
  return css;
}

/** Tailwind classes for the simple cases; arbitrary values otherwise. */
export function gridTailwind(o: GridOpts): string {
  const gap = (v: number) => (v % 4 === 0 ? String(v / 4) : `[${v}px]`);
  const g = o.colGap === o.rowGap ? `gap-${gap(o.colGap)}` : `gap-x-${gap(o.colGap)} gap-y-${gap(o.rowGap)}`;
  let cols: string;
  if (o.mode !== "tracks") cols = `grid-cols-[repeat(${o.mode},minmax(min(${o.min}px,100%),1fr))]`;
  else {
    const t = o.columns.map((x) => x.trim()).filter(Boolean);
    cols = t.length && t.every((x) => x === "1fr") ? `grid-cols-${t.length}` : `grid-cols-[${t.join("_")}]`;
  }
  const rt = o.rows.map((x) => x.trim()).filter(Boolean);
  const rows = rt.length ? `grid-rows-[${rt.join("_")}]` : "";
  return ["grid", cols, rows, g].filter(Boolean).join(" ");
}


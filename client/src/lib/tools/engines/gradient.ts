/**
 * CSS gradients: build the CSS from a few settings, and the geometry needed to
 * draw the same gradient on a canvas (for the PNG download). Pure, tested.
 */

export type GradientKind = "linear" | "radial" | "conic";
export type RadialShape = "circle" | "ellipse";

export interface Stop {
  color: string;
  /** 0–100 (%). */
  at: number;
}

export interface Gradient {
  kind: GradientKind;
  /** Degrees, for linear and conic (0 = towards the top, clockwise). */
  angle: number;
  shape: RadialShape;
  /** Centre for radial and conic, % of width and height. */
  x: number;
  y: number;
  stops: Stop[];
}

const sorted = (stops: Stop[]) => [...stops].sort((a, b) => a.at - b.at);
const pct = (n: number) => `${Math.round(n * 10) / 10}%`;

export function gradientCss(g: Gradient): string {
  const stops = sorted(g.stops)
    .map((s) => `${s.color} ${pct(s.at)}`)
    .join(", ");
  const at = `at ${pct(g.x)} ${pct(g.y)}`;
  if (g.kind === "radial") return `radial-gradient(${g.shape} ${at}, ${stops})`;
  if (g.kind === "conic") return `conic-gradient(from ${Math.round(g.angle)}deg ${at}, ${stops})`;
  return `linear-gradient(${Math.round(g.angle)}deg, ${stops})`;
}

/** Tailwind arbitrary-value class: spaces become underscores. */
export const tailwindClass = (g: Gradient) => `bg-[${gradientCss(g).replace(/,\s*/g, ",").replace(/\s+/g, "_")}]`;

/**
 * Start and end points of a CSS linear gradient line inside a w × h box. CSS
 * sizes the line so the corners get the first and last colours exactly:
 * length = |w·sin θ| + |h·cos θ|.
 */
export function linearLine(angleDeg: number, w: number, h: number) {
  const a = (angleDeg * Math.PI) / 180;
  const dx = Math.sin(a);
  const dy = -Math.cos(a);
  const half = (Math.abs(w * Math.sin(a)) + Math.abs(h * Math.cos(a))) / 2;
  const cx = w / 2;
  const cy = h / 2;
  return { x0: cx - dx * half, y0: cy - dy * half, x1: cx + dx * half, y1: cy + dy * half };
}

/** CSS radial gradients reach the farthest corner by default. */
export function farthestCorner(cx: number, cy: number, w: number, h: number) {
  return Math.max(Math.hypot(cx, cy), Math.hypot(w - cx, cy), Math.hypot(cx, h - cy), Math.hypot(w - cx, h - cy));
}

export const PRESETS: { name: string; gradient: Gradient }[] = [
  { name: "Dusk", gradient: { kind: "linear", angle: 135, shape: "circle", x: 50, y: 50, stops: [{ color: "#1e3a8a", at: 0 }, { color: "#9333ea", at: 55 }, { color: "#f97316", at: 100 }] } },
  { name: "Mint", gradient: { kind: "linear", angle: 90, shape: "circle", x: 50, y: 50, stops: [{ color: "#d9f99d", at: 0 }, { color: "#34d399", at: 100 }] } },
  { name: "Saffron", gradient: { kind: "linear", angle: 180, shape: "circle", x: 50, y: 50, stops: [{ color: "#ff9933", at: 0 }, { color: "#fde68a", at: 100 }] } },
  { name: "Glow", gradient: { kind: "radial", angle: 0, shape: "circle", x: 30, y: 30, stops: [{ color: "#fef08a", at: 0 }, { color: "#f472b6", at: 45 }, { color: "#312e81", at: 100 }] } },
  { name: "Ocean", gradient: { kind: "linear", angle: 200, shape: "circle", x: 50, y: 50, stops: [{ color: "#0ea5e9", at: 0 }, { color: "#0f172a", at: 100 }] } },
  { name: "Wheel", gradient: { kind: "conic", angle: 0, shape: "circle", x: 50, y: 50, stops: [{ color: "#ef4444", at: 0 }, { color: "#eab308", at: 25 }, { color: "#22c55e", at: 50 }, { color: "#3b82f6", at: 75 }, { color: "#ef4444", at: 100 }] } },
];

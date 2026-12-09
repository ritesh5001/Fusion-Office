/**
 * 1D barcodes: Code 128 (sets B and C, switching for digit runs), EAN-13,
 * EAN-8, UPC-A and Code 39. Each encoder returns the bar pattern as module
 * widths; renderSvg draws it. Pure (tests in tests/calcEngines.test.mts).
 */

export type Symbology = "code128" | "ean13" | "ean8" | "upca" | "code39";

export interface Encoded {
  /** true = bar, one entry per module (narrowest bar width). */
  modules: boolean[];
  /** Text printed under the bars. */
  text: string;
  /** For EAN/UPC: the digits as encoded, check digit included. */
  digits?: string;
  /** EAN/UPC guard bars run longer than the data bars. */
  guards?: [number, number][];
}

// ── Code 128 ─────────────────────────────────────────────────────────────

/** Bar/space widths for values 0–106 (106 is the stop symbol, 7 elements). */
export const C128 = (
  "212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 " +
  "221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 " +
  "231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 " +
  "314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 " +
  "111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 " +
  "114131 311141 411131 211412 211214 211232 2331112"
).split(" ");

const START_B = 104;
const START_C = 105;
const TO_C = 99;
const TO_B = 100;
const STOP = 106;

function digitRun(s: string, i: number) {
  let j = i;
  while (j < s.length && s[j] >= "0" && s[j] <= "9") j++;
  return j - i;
}

/** Symbol values for printable ASCII, switching to set C for runs of digits (shorter barcodes). */
export function code128Values(text: string): number[] | { error: string } {
  if (!text) return { error: "Type something to encode." };
  for (const ch of text) if (ch.charCodeAt(0) < 32 || ch.charCodeAt(0) > 126) return { error: `Code 128 here takes plain keyboard characters; “${ch}” isn't one.` };
  const vals: number[] = [];
  let i = 0;
  const lead = digitRun(text, 0);
  let set: "B" | "C" = lead >= 4 || (lead === text.length && lead % 2 === 0 && lead >= 2) ? "C" : "B";
  vals.push(set === "C" ? START_C : START_B);
  while (i < text.length) {
    if (set === "C") {
      if (digitRun(text, i) >= 2) {
        vals.push(Number(text.slice(i, i + 2)));
        i += 2;
      } else {
        vals.push(TO_B);
        set = "B";
      }
      continue;
    }
    const run = digitRun(text, i);
    const atEnd = i + run === text.length;
    if (run >= 6 || (run >= 4 && atEnd)) {
      if (run % 2) {
        vals.push(text.charCodeAt(i) - 32);
        i++;
      }
      vals.push(TO_C);
      set = "C";
      continue;
    }
    vals.push(text.charCodeAt(i) - 32);
    i++;
  }
  const check = vals.reduce((sum, v, k) => sum + v * (k === 0 ? 1 : k), 0) % 103;
  return [...vals, check, STOP];
}

function widthsToModules(widths: string, startWithBar = true): boolean[] {
  const out: boolean[] = [];
  let bar = startWithBar;
  for (const w of widths) {
    for (let k = 0; k < Number(w); k++) out.push(bar);
    bar = !bar;
  }
  return out;
}

export function code128(text: string): Encoded | { error: string } {
  const vals = code128Values(text);
  if (!Array.isArray(vals)) return vals;
  return { modules: vals.flatMap((v) => widthsToModules(C128[v])), text };
}

// ── EAN / UPC ────────────────────────────────────────────────────────────

const L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
const G = L.map((c) => [...c].map((b) => (b === "1" ? "0" : "1")).reverse().join(""));
const R = L.map((c) => [...c].map((b) => (b === "1" ? "0" : "1")).join(""));
const PARITY = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];

/** Mod-10 check digit for EAN/UPC: weights 3 and 1 from the right. */
export function eanCheckDigit(data: string): number {
  let sum = 0;
  for (let i = 0; i < data.length; i++) sum += Number(data[data.length - 1 - i]) * (i % 2 === 0 ? 3 : 1);
  return (10 - (sum % 10)) % 10;
}

/** Accepts the digits without the check digit (it's added) or with it (it's verified). */
function eanDigits(raw: string, length: number, name: string): string | { error: string } {
  const s = raw.replace(/[\s-]/g, "");
  if (!/^\d*$/.test(s)) return { error: `${name} uses digits only.` };
  if (s.length === length - 1) return s + eanCheckDigit(s);
  if (s.length === length) {
    const want = eanCheckDigit(s.slice(0, -1));
    if (Number(s[length - 1]) !== want) return { error: `The last digit should be ${want}, the check digit for ${s.slice(0, -1)}. Leave it off and it's added for you.` };
    return s;
  }
  return { error: `${name} needs ${length - 1} digits (the ${length}th, the check digit, is added for you).` };
}

const bits = (s: string) => [...s].map((b) => b === "1");

export function ean13(raw: string): Encoded | { error: string } {
  const d = eanDigits(raw, 13, "EAN-13");
  if (typeof d !== "string") return d;
  const parity = PARITY[Number(d[0])];
  const left = [...d.slice(1, 7)].map((c, i) => (parity[i] === "L" ? L : G)[Number(c)]).join("");
  const right = [...d.slice(7)].map((c) => R[Number(c)]).join("");
  return { modules: bits(`101${left}01010${right}101`), text: `${d[0]} ${d.slice(1, 7)} ${d.slice(7)}`, digits: d, guards: [[0, 3], [45, 50], [92, 95]] };
}

export function ean8(raw: string): Encoded | { error: string } {
  const d = eanDigits(raw, 8, "EAN-8");
  if (typeof d !== "string") return d;
  const left = [...d.slice(0, 4)].map((c) => L[Number(c)]).join("");
  const right = [...d.slice(4)].map((c) => R[Number(c)]).join("");
  return { modules: bits(`101${left}01010${right}101`), text: `${d.slice(0, 4)} ${d.slice(4)}`, digits: d, guards: [[0, 3], [31, 36], [64, 67]] };
}

export function upcA(raw: string): Encoded | { error: string } {
  const d = eanDigits(raw, 12, "UPC-A");
  if (typeof d !== "string") return d;
  const left = [...d.slice(0, 6)].map((c) => L[Number(c)]).join("");
  const right = [...d.slice(6)].map((c) => R[Number(c)]).join("");
  return { modules: bits(`101${left}01010${right}101`), text: `${d[0]} ${d.slice(1, 6)} ${d.slice(6, 11)} ${d[11]}`, digits: d, guards: [[0, 10], [45, 50], [85, 95]] };
}

// ── Code 39 ──────────────────────────────────────────────────────────────

/** 9 elements (bar, space, bar…), 1 = wide. */
export const C39: Record<string, string> = {
  "0": "000110100", "1": "100100001", "2": "001100001", "3": "101100000", "4": "000110001", "5": "100110000", "6": "001110000", "7": "000100101", "8": "100100100", "9": "001100100",
  A: "100001001", B: "001001001", C: "101001000", D: "000011001", E: "100011000", F: "001011000", G: "000001101", H: "100001100", I: "001001100", J: "000011100",
  K: "100000011", L: "001000011", M: "101000010", N: "000010011", O: "100010010", P: "001010010", Q: "000000111", R: "100000110", S: "001000110", T: "000010110",
  U: "110000001", V: "011000001", W: "111000000", X: "010010001", Y: "110010000", Z: "011010000", "-": "010000101", ".": "110000100", " ": "011000100", "*": "010010100",
  $: "010101000", "/": "010100010", "+": "010001010", "%": "000101010",
};
const C39_CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-. $/+%";

export function code39(raw: string, withCheck = false): Encoded | { error: string } {
  const s = raw.toUpperCase();
  if (!s) return { error: "Type something to encode." };
  const bad = [...s].find((c) => !C39_CHARS.includes(c));
  if (bad) return { error: `Code 39 can't hold “${bad}”: it takes A–Z, 0–9, space and - . $ / + %.` };
  const check = withCheck ? C39_CHARS[[...s].reduce((a, c) => a + C39_CHARS.indexOf(c), 0) % 43] : "";
  const full = `*${s}${check}*`;
  const modules: boolean[] = [];
  [...full].forEach((c, i) => {
    if (i) modules.push(false); // narrow gap between characters
    [...C39[c]].forEach((w, k) => {
      for (let n = 0; n < (w === "1" ? 3 : 1); n++) modules.push(k % 2 === 0);
    });
  });
  return { modules, text: s + check };
}

export function encode(sym: Symbology, text: string, o: { code39Check?: boolean } = {}): Encoded | { error: string } {
  switch (sym) {
    case "code128":
      return code128(text);
    case "ean13":
      return ean13(text);
    case "ean8":
      return ean8(text);
    case "upca":
      return upcA(text);
    case "code39":
      return code39(text, o.code39Check);
  }
}

// ── Drawing ──────────────────────────────────────────────────────────────

export interface DrawOptions {
  /** Width of one module, in px (or SVG units). */
  moduleWidth: number;
  height: number;
  showText: boolean;
  fg: string;
  bg: string;
  /** Quiet zone each side, in modules. */
  quiet?: number;
}

/** A self-contained SVG with a quiet zone, white background and the text underneath. */
export function renderSvg(e: Encoded, o: DrawOptions): string {
  const q = o.quiet ?? 10;
  const mw = o.moduleWidth;
  const text = o.showText ? Math.max(12, Math.round(mw * 9)) : 0;
  const w = (e.modules.length + q * 2) * mw;
  const h = o.height + (text ? text + 6 : 0);
  const inGuard = (i: number) => e.guards?.some(([a, b]) => i >= a && i < b);
  const rects: string[] = [];
  for (let i = 0; i < e.modules.length; ) {
    if (!e.modules[i]) {
      i++;
      continue;
    }
    let j = i;
    while (j < e.modules.length && e.modules[j] && !!inGuard(j) === !!inGuard(i)) j++;
    const tall = text && inGuard(i) ? text / 2 : 0;
    rects.push(`<rect x="${(q + i) * mw}" y="0" width="${(j - i) * mw}" height="${o.height + tall}"/>`);
    i = j;
  }
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const label = text ? `<text x="${w / 2}" y="${o.height + text + 2}" font-family="ui-monospace, Menlo, Consolas, monospace" font-size="${text}" text-anchor="middle" fill="${o.fg}">${esc(e.text)}</text>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" fill="${o.bg}"/><g fill="${o.fg}">${rects.join("")}</g>${label}</svg>`;
}

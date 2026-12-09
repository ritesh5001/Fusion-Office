/**
 * Maths for the calculators: statistics, primes, fractions, ratios, roots,
 * Roman numerals and numbers in words. Pure functions (tests in
 * tests/calcEngines.test.mts). Exact integer work uses BigInt.
 */

// ── Lists of numbers ─────────────────────────────────────────────────────

/** Numbers separated by spaces, commas, semicolons or new lines. Other tokens are counted, not guessed at. */
export function parseNumbers(text: string): { values: number[]; skipped: string[] } {
  const values: number[] = [];
  const skipped: string[] = [];
  for (const tok of text.split(/[\s,;|]+/)) {
    if (!tok) continue;
    const n = Number(tok.replace(/[₹$€£%]/g, ""));
    if (Number.isFinite(n) && /\d/.test(tok)) values.push(n);
    else skipped.push(tok);
  }
  return { values, skipped };
}

export type PercentileMethod = "inclusive" | "exclusive" | "nearest";

/**
 * The p-th percentile (0–100) of sorted values.
 * inclusive = Excel PERCENTILE.INC / NumPy default; exclusive = PERCENTILE.EXC
 * (NaN outside its valid range); nearest = the nearest-rank method.
 */
export function percentile(sorted: number[], p: number, method: PercentileMethod = "inclusive"): number {
  const n = sorted.length;
  if (!n || p < 0 || p > 100) return NaN;
  if (method === "nearest") return sorted[Math.max(0, Math.ceil((p / 100) * n) - 1)];
  const rank = method === "inclusive" ? (p / 100) * (n - 1) : (p / 100) * (n + 1) - 1;
  if (rank < 0 || rank > n - 1) return NaN;
  const lo = Math.floor(rank);
  return sorted[lo] + (rank - lo) * ((sorted[lo + 1] ?? sorted[lo]) - sorted[lo]);
}

export interface Stats {
  count: number;
  sum: number;
  mean: number;
  median: number;
  /** Most frequent values; empty when every value appears once. */
  modes: number[];
  modeCount: number;
  min: number;
  max: number;
  range: number;
  populationVariance: number;
  sampleVariance: number;
  populationSd: number;
  sampleSd: number;
  /** Standard error of the mean (sample SD ÷ √n). */
  standardError: number;
  /** Sample SD as a % of the mean. */
  cv: number;
  q1: number;
  q3: number;
  iqr: number;
  /** Values beyond 1.5 × IQR from the quartiles. */
  outliers: number[];
  geometricMean: number;
  harmonicMean: number;
  sorted: number[];
}

/** Summary statistics. Sums are compensated (Kahan) so long lists of decimals stay accurate. */
export function stats(values: number[]): Stats | null {
  const n = values.length;
  if (!n) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const sum = kahan(values);
  const mean = sum / n;
  const sq = kahan(values.map((v) => (v - mean) ** 2));
  const freq = new Map<number, number>();
  for (const v of values) freq.set(v, (freq.get(v) ?? 0) + 1);
  const top = Math.max(...freq.values());
  const modes = top > 1 ? [...freq].filter(([, c]) => c === top).map(([v]) => v).sort((a, b) => a - b) : [];
  const q1 = percentile(sorted, 25);
  const q3 = percentile(sorted, 75);
  const iqr = q3 - q1;
  const allPositive = sorted[0] > 0;
  const sampleSd = n > 1 ? Math.sqrt(sq / (n - 1)) : NaN;
  return {
    count: n,
    sum,
    mean,
    median: percentile(sorted, 50),
    modes,
    modeCount: top,
    min: sorted[0],
    max: sorted[n - 1],
    range: sorted[n - 1] - sorted[0],
    populationVariance: sq / n,
    sampleVariance: n > 1 ? sq / (n - 1) : NaN,
    populationSd: Math.sqrt(sq / n),
    sampleSd,
    standardError: sampleSd / Math.sqrt(n),
    cv: mean !== 0 ? (sampleSd / Math.abs(mean)) * 100 : NaN,
    q1,
    q3,
    iqr,
    outliers: sorted.filter((v) => v < q1 - 1.5 * iqr || v > q3 + 1.5 * iqr),
    geometricMean: allPositive ? Math.exp(kahan(values.map(Math.log)) / n) : NaN,
    harmonicMean: allPositive ? n / kahan(values.map((v) => 1 / v)) : NaN,
    sorted,
  };
}

function kahan(xs: number[]): number {
  let s = 0;
  let c = 0;
  for (const x of xs) {
    const y = x - c;
    const t = s + y;
    c = t - s - y;
    s = t;
  }
  return s;
}

/** Σ(value × weight) ÷ Σweight. */
export function weightedAverage(pairs: [number, number][]): number {
  const w = kahan(pairs.map(([, x]) => x));
  return w ? kahan(pairs.map(([v, x]) => v * x)) / w : NaN;
}

/** Share of values below `x`, counting equal values as half (the usual percentile rank). */
export function percentileRank(sorted: number[], x: number): number {
  if (!sorted.length) return NaN;
  const below = sorted.filter((v) => v < x).length;
  const equal = sorted.filter((v) => v === x).length;
  return ((below + equal / 2) / sorted.length) * 100;
}

// ── Integers: primes, GCD, factorials ────────────────────────────────────

export const babs = (n: bigint) => (n < 0n ? -n : n);

/** A whole number from text ("1,23,456" and "1e6" allowed); null otherwise. */
export function parseBigInt(text: string): bigint | null {
  const t = text.trim().replace(/[,\s_]/g, "");
  if (/^[-+]?\d+$/.test(t)) return BigInt(t);
  if (/^[-+]?\d+(\.\d+)?e\+?\d+$/i.test(t)) {
    const n = Number(t);
    if (Number.isSafeInteger(n)) return BigInt(n);
  }
  return null;
}

export function gcd(a: bigint, b: bigint): bigint {
  a = babs(a);
  b = babs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}

export const lcm = (a: bigint, b: bigint) => (a === 0n || b === 0n ? 0n : babs(a * b) / gcd(a, b));

/** Euclid's algorithm written out: a = q × b + r, one line per step. */
export function euclidSteps(a: bigint, b: bigint): { a: bigint; b: bigint; q: bigint; r: bigint }[] {
  a = babs(a);
  b = babs(b);
  if (a < b) [a, b] = [b, a];
  const out: { a: bigint; b: bigint; q: bigint; r: bigint }[] = [];
  while (b && out.length < 200) {
    out.push({ a, b, q: a / b, r: a % b });
    [a, b] = [b, a % b];
  }
  return out;
}

function modPow(base: bigint, exp: bigint, mod: bigint): bigint {
  let r = 1n;
  base %= mod;
  while (exp > 0n) {
    if (exp & 1n) r = (r * base) % mod;
    base = (base * base) % mod;
    exp >>= 1n;
  }
  return r;
}

const SMALL_PRIMES = [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n, 31n, 37n];

/** Miller–Rabin with the first 12 prime bases: exact for every n below 3.3 × 10²⁴. */
export function isPrime(n: bigint): boolean {
  if (n < 2n) return false;
  for (const p of SMALL_PRIMES) {
    if (n === p) return true;
    if (n % p === 0n) return false;
  }
  let d = n - 1n;
  let s = 0;
  while (!(d & 1n)) {
    d >>= 1n;
    s++;
  }
  outer: for (const a of SMALL_PRIMES) {
    let x = modPow(a, d, n);
    if (x === 1n || x === n - 1n) continue;
    for (let i = 1; i < s; i++) {
      x = (x * x) % n;
      if (x === n - 1n) continue outer;
    }
    return false;
  }
  return true;
}

/** Pollard's rho (Brent's variant): some non-trivial factor of a composite n. */
function rho(n: bigint): bigint {
  if (!(n & 1n)) return 2n;
  for (let c = 1n; ; c++) {
    let y = 2n;
    let x = 2n;
    let g = 1n;
    let q = 1n;
    let ys = 2n;
    const f = (v: bigint) => (v * v + c) % n;
    for (let r = 1; g === 1n; r <<= 1) {
      x = y;
      for (let i = 0; i < r; i++) y = f(y);
      for (let k = 0; k < r && g === 1n; k += 128) {
        ys = y;
        for (let i = 0; i < Math.min(128, r - k); i++) {
          y = f(y);
          q = (q * babs(x - y)) % n;
        }
        g = gcd(q, n);
      }
    }
    if (g === n) {
      do {
        ys = f(ys);
        g = gcd(babs(x - ys), n);
      } while (g === 1n);
    }
    if (g !== n) return g;
  }
}

/** Prime factorisation as [prime, power] pairs, smallest first. Meant for numbers up to about 20 digits. */
export function factorize(n: bigint): [bigint, number][] {
  n = babs(n);
  const found: bigint[] = [];
  for (const p of [2n, 3n, 5n]) while (n % p === 0n) found.push(p), (n /= p);
  for (let p = 7n; p * p <= n && p < 10000n; p += 2n) while (n % p === 0n) found.push(p), (n /= p);
  const stack = n > 1n ? [n] : [];
  while (stack.length) {
    const m = stack.pop()!;
    if (m === 1n) continue;
    if (isPrime(m)) found.push(m);
    else {
      const f = rho(m);
      stack.push(f, m / f);
    }
  }
  found.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const out: [bigint, number][] = [];
  for (const p of found) {
    const last = out[out.length - 1];
    if (last && last[0] === p) last[1]++;
    else out.push([p, 1]);
  }
  return out;
}

export function nextPrime(n: bigint): bigint {
  let m = n < 2n ? 2n : n + 1n;
  while (!isPrime(m)) m++;
  return m;
}

export function prevPrime(n: bigint): bigint | null {
  for (let m = n - 1n; m >= 2n; m--) if (isPrime(m)) return m;
  return null;
}

/** Every divisor, from the factorisation. Capped so a highly composite number can't hang the page. */
export function divisors(factors: [bigint, number][], cap = 2000): bigint[] | null {
  let out = [1n];
  for (const [p, k] of factors) {
    const next: bigint[] = [];
    for (const d of out) {
      let m = d;
      for (let i = 0; i <= k; i++, m *= p) next.push(m);
    }
    if (next.length > cap) return null;
    out = next;
  }
  return out.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

export const FACTORIAL_MAX = 5000;

/** n! exactly. */
export function factorial(n: number): bigint {
  let r = 1n;
  for (let i = 2n; i <= BigInt(n); i++) r *= i;
  return r;
}

// ── Real-number helpers ──────────────────────────────────────────────────

/** Rounds away float noise (0.1 + 0.2 → 0.3) for display. */
export const clean = (x: number, digits = 12) => (Number.isFinite(x) ? Number.parseFloat(x.toPrecision(digits)) : x);

/** Readable number: grouping, up to `maxDecimals`, and scientific notation when huge or tiny. */
export function fmt(x: number, maxDecimals = 6): string {
  if (!Number.isFinite(x)) return Number.isNaN(x) ? "—" : x > 0 ? "∞" : "−∞";
  const a = Math.abs(x);
  if (a !== 0 && (a >= 1e21 || a < 10 ** -maxDecimals)) return sci(x);
  return clean(x).toLocaleString("en-IN", { maximumFractionDigits: maxDecimals }).replace(/^-/, "−");
}

/** 1.234 × 10⁵ */
export function sci(x: number, digits = 6): string {
  const [m, e] = x.toExponential(digits - 1).split("e");
  const sup = String(Number(e)).replace(/[-\d]/g, (c) => "⁻⁰¹²³⁴⁵⁶⁷⁸⁹"["-0123456789".indexOf(c)]);
  return `${String(Number(m)).replace(/^-/, "−")} × 10${sup}`;
}

/** Floor modulo (sign of the divisor, as in Python), truncated remainder (sign of the dividend, as in JavaScript and C), and the Euclidean one (never negative). */
export function modulo(a: number, n: number) {
  return {
    truncated: { q: Math.trunc(a / n), r: clean(a % n) },
    floored: { q: Math.floor(a / n), r: clean(a - n * Math.floor(a / n)) },
    euclidean: { q: n > 0 ? Math.floor(a / n) : Math.ceil(a / n), r: clean(a - Math.abs(n) * Math.floor(a / Math.abs(n))) },
  };
}

/** √n as k√m with m square-free, for whole n ≥ 0. */
export function simplifySqrt(n: number): { outside: number; inside: number } {
  let outside = 1;
  let inside = n;
  for (let f = 2; f * f <= inside; f++) {
    while (inside % (f * f) === 0) {
      inside /= f * f;
      outside *= f;
    }
  }
  return { outside, inside };
}

export type Quadratic =
  | { kind: "linear"; root: number | null; all: boolean }
  | { kind: "real"; disc: number; roots: [number, number]; vertex: [number, number] }
  | { kind: "complex"; disc: number; re: number; im: number; vertex: [number, number] };

/** Roots of ax² + bx + c = 0, with the numerically stable form for real roots. */
export function quadratic(a: number, b: number, c: number): Quadratic {
  if (a === 0) return b === 0 ? { kind: "linear", root: null, all: c === 0 } : { kind: "linear", root: clean(-c / b), all: false };
  const disc = b * b - 4 * a * c;
  const vertex: [number, number] = [clean(-b / (2 * a)), clean(c - (b * b) / (4 * a))];
  if (disc < 0) return { kind: "complex", disc, re: clean(-b / (2 * a)), im: clean(Math.sqrt(-disc) / (2 * Math.abs(a))), vertex };
  const q = -0.5 * (b + Math.sign(b || 1) * Math.sqrt(disc));
  const r1 = q / a;
  const r2 = q !== 0 ? c / q : r1;
  const roots = [clean(r1), clean(r2)].sort((x, y) => x - y) as [number, number];
  return { kind: "real", disc, roots, vertex };
}

// ── Fractions ────────────────────────────────────────────────────────────

export interface Frac {
  n: bigint;
  d: bigint;
}

export function frac(n: bigint, d: bigint): Frac {
  if (d === 0n) throw new RangeError("Division by zero");
  if (d < 0n) [n, d] = [-n, -d];
  const g = gcd(n, d) || 1n;
  return { n: n / g, d: d / g };
}

/** "3/4", "1 1/2", "-2 3/4", "0.125" or "5". */
export function parseFrac(text: string): Frac | null {
  const t = text.trim().replace(/\s+/g, " ").replace(/[−–]/g, "-");
  let m = /^([-+]?)(\d+) (\d+)\/(\d+)$/.exec(t);
  if (m) {
    if (m[4] === "0" || /^0+$/.test(m[4])) return null;
    const whole = BigInt(m[2]);
    const f = frac(whole * BigInt(m[4]) + BigInt(m[3]), BigInt(m[4]));
    return m[1] === "-" ? { n: -f.n, d: f.d } : f;
  }
  m = /^([-+]?\d+)\s*\/\s*([-+]?\d+)$/.exec(t);
  if (m) return /^[-+]?0+$/.test(m[2]) ? null : frac(BigInt(m[1]), BigInt(m[2]));
  m = /^([-+]?)(\d*)(?:\.(\d+))?$/.exec(t);
  if (m && (m[2] || m[3])) {
    const dec = m[3] ?? "";
    const f = frac(BigInt((m[2] || "0") + dec), 10n ** BigInt(dec.length));
    return m[1] === "-" ? { n: -f.n, d: f.d } : f;
  }
  return null;
}

export type FracOp = "+" | "-" | "×" | "÷";

export function fracOp(a: Frac, op: FracOp, b: Frac): Frac {
  switch (op) {
    case "+":
      return frac(a.n * b.d + b.n * a.d, a.d * b.d);
    case "-":
      return frac(a.n * b.d - b.n * a.d, a.d * b.d);
    case "×":
      return frac(a.n * b.n, a.d * b.d);
    case "÷":
      return frac(a.n * b.d, a.d * b.n);
  }
}

/** "7/4" → "1 3/4". */
export function mixed(f: Frac): string {
  const neg = f.n < 0n;
  const n = babs(f.n);
  const whole = n / f.d;
  const rest = n % f.d;
  const sign = neg ? "−" : "";
  if (f.d === 1n) return `${sign}${whole}`;
  return whole ? `${sign}${whole} ${rest}/${f.d}` : `${sign}${rest}/${f.d}`;
}

/** Exact decimal, with a repeating part in brackets: 1/3 → "0.(3)", 1/6 → "0.1(6)". */
export function fracDecimal(f: Frac, maxDigits = 60): string {
  const neg = f.n < 0n;
  let r = babs(f.n) % f.d;
  const whole = babs(f.n) / f.d;
  const digits: string[] = [];
  const seen = new Map<bigint, number>();
  while (r && !seen.has(r) && digits.length < maxDigits) {
    seen.set(r, digits.length);
    r *= 10n;
    digits.push(String(r / f.d));
    r %= f.d;
  }
  let tail = digits.join("");
  if (r && seen.has(r)) {
    const at = seen.get(r)!;
    tail = `${tail.slice(0, at)}(${tail.slice(at)})`;
  } else if (r) tail += "…";
  return `${neg ? "−" : ""}${whole}${tail ? `.${tail}` : ""}`;
}

// ── Ratios ───────────────────────────────────────────────────────────────

/** 1.5 : 2.25 → 2 : 3. Decimals are scaled to whole numbers first. */
export function simplifyRatio(parts: number[]): number[] | null {
  if (!parts.length || parts.some((p) => !Number.isFinite(p) || p < 0) || parts.every((p) => p === 0)) return null;
  const places = Math.max(...parts.map((p) => (String(clean(p)).split(".")[1] ?? "").length));
  if (places > 9) return null;
  const ints = parts.map((p) => BigInt(Math.round(clean(p) * 10 ** places)));
  const g = ints.reduce((a, b) => gcd(a, b));
  return ints.map((x) => Number(x / g));
}

// ── Roman numerals ───────────────────────────────────────────────────────

const ROMAN: [number, string][] = [
  [1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"],
  [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"],
];

export function toRoman(n: number): string | null {
  if (!Number.isInteger(n) || n < 1 || n > 3999) return null;
  let out = "";
  for (const [v, s] of ROMAN) while (n >= v) (out += s), (n -= v);
  return out;
}

/** Strict: only the standard form is accepted (IIII and IC are rejected, with the reason). */
export function fromRoman(text: string): { value: number } | { error: string } {
  const s = text.trim().toUpperCase();
  if (!s) return { error: "Type a Roman numeral." };
  if (!/^[MDCLXVI]+$/.test(s)) return { error: "Roman numerals use only the letters I, V, X, L, C, D and M." };
  const val: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
  let total = 0;
  for (let i = 0; i < s.length; i++) {
    const v = val[s[i]];
    const next = val[s[i + 1]] ?? 0;
    total += v < next ? -v : v;
  }
  if (total < 1 || total > 3999 || toRoman(total) !== s) return { error: `“${s}” isn't written the standard way${total >= 1 && total <= 3999 ? `; ${total} is ${toRoman(total)}` : ""}.` };
  return { value: total };
}

// ── Numbers in words ─────────────────────────────────────────────────────

const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const SCALES = ["", "thousand", "million", "billion", "trillion", "quadrillion", "quintillion", "sextillion", "septillion", "octillion", "nonillion", "decillion"];

function below1000(n: number, and: boolean): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  const parts: string[] = [];
  if (h) parts.push(`${ONES[h]} hundred`);
  if (r) {
    const t = r < 20 ? ONES[r] : TENS[Math.floor(r / 10)] + (r % 10 ? `-${ONES[r % 10]}` : "");
    parts.push(h && and ? `and ${t}` : t);
  }
  return parts.join(" ");
}

export type WordSystem = "international" | "indian";

/**
 * Whole numbers in words. International: thousand, million, billion…
 * Indian: thousand, lakh, crore, and "lakh crore" beyond (as Indian papers and budgets write it).
 * `and` adds British "and" after hundred.
 */
export function intToWords(n: bigint, system: WordSystem = "international", and = false): string {
  if (n < 0n) return `minus ${intToWords(-n, system, and)}`;
  if (n === 0n) return "zero";
  if (system === "indian") {
    const parts: string[] = [];
    const crore = n / 10_000_000n;
    let r = n % 10_000_000n;
    if (crore) parts.push(`${intToWords(crore, "indian", and)} crore`);
    const lakh = r / 100_000n;
    r %= 100_000n;
    if (lakh) parts.push(`${below1000(Number(lakh), and)} lakh`);
    const thousand = r / 1000n;
    r %= 1000n;
    if (thousand) parts.push(`${below1000(Number(thousand), and)} thousand`);
    if (r) parts.push(below1000(Number(r), and));
    return fixAnd(parts.join(" "), and && parts.length > 1 && r > 0n && r < 100n);
  }
  const groups: number[] = [];
  for (let m = n; m > 0n; m /= 1000n) groups.push(Number(m % 1000n));
  if (groups.length > SCALES.length) return n.toString();
  const parts: string[] = [];
  for (let i = groups.length - 1; i >= 0; i--) if (groups[i]) parts.push(`${below1000(groups[i], and)}${SCALES[i] ? ` ${SCALES[i]}` : ""}`);
  return fixAnd(parts.join(" "), and && groups.length > 1 && groups[0] > 0 && groups[0] < 100);
}

/** British style puts "and" before a final number below 100 (one thousand and five). */
function fixAnd(words: string, needAnd: boolean): string {
  if (!needAnd) return words;
  const i = words.lastIndexOf(" ");
  return i < 0 ? words : `${words.slice(0, i)} and ${words.slice(i + 1)}`.replace(/ and and /, " and ");
}

/** "1234.05" → "one thousand two hundred thirty-four point zero five". */
export function numberToWords(text: string, system: WordSystem = "international", and = false): string | null {
  const t = text.trim().replace(/[,\s_]/g, "").replace(/^−/, "-");
  const m = /^([-+]?)(\d+)(?:\.(\d+))?$/.exec(t);
  if (!m || m[2].length > 36) return null;
  const whole = intToWords(BigInt(m[2]), system, and);
  const dec = m[3] ? ` point ${[...m[3]].map((d) => ONES[Number(d)]).join(" ")}` : "";
  const neg = m[1] === "-" && /[1-9]/.test(m[2] + (m[3] ?? ""));
  return `${neg ? "minus " : ""}${whole}${dec}`;
}

export interface Currency {
  code: string;
  major: [string, string];
  minor: [string, string];
  system: WordSystem;
}

export const WORD_CURRENCIES: Currency[] = [
  { code: "INR", major: ["rupee", "rupees"], minor: ["paisa", "paise"], system: "indian" },
  { code: "USD", major: ["dollar", "dollars"], minor: ["cent", "cents"], system: "international" },
  { code: "EUR", major: ["euro", "euros"], minor: ["cent", "cents"], system: "international" },
  { code: "GBP", major: ["pound", "pounds"], minor: ["penny", "pence"], system: "international" },
  { code: "AED", major: ["dirham", "dirhams"], minor: ["fils", "fils"], system: "international" },
];

export const capitalise = (s: string) => s.replace(/(^|[\s-])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase());

/**
 * An amount the way it's written on a cheque or invoice:
 * INR → "Rupees Twelve Lakh Five Thousand and Fifty Paise Only".
 * The amount is rounded to two decimals (paise / cents).
 */
export function amountInWords(text: string, cur: Currency, system: WordSystem = cur.system): string | null {
  const t = text.trim().replace(/[,\s_₹$€£]/g, "");
  if (!/^\d+(\.\d+)?$/.test(t) || t.split(".")[0].length > 20) return null;
  const [w, f = ""] = t.split(".");
  // Round to two decimals in integer arithmetic so 0.125 can't drift.
  let minorTotal = BigInt(w) * 100n + BigInt((f + "000").slice(0, 2));
  if (Number((f + "000")[2]) >= 5) minorTotal += 1n;
  const major = minorTotal / 100n;
  const minor = Number(minorTotal % 100n);
  const majorWords = intToWords(major, system);
  const minorWords = minor ? intToWords(BigInt(minor), system) : "";
  if (cur.code === "INR") {
    const main = major ? `Rupees ${capitalise(majorWords)}` : "";
    const paise = minor ? `${capitalise(minorWords)} Paise` : "";
    return `${[main, paise].filter(Boolean).join(" and ") || "Rupees Zero"} Only`;
  }
  const main = `${capitalise(majorWords)} ${capitalise(major === 1n ? cur.major[0] : cur.major[1])}`;
  return `${main}${minor ? ` and ${capitalise(minorWords)} ${capitalise(minor === 1 ? cur.minor[0] : cur.minor[1])}` : ""} Only`;
}

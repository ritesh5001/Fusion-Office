/**
 * Secure random values: passwords now; PINs, passphrases, UUIDs and the rest
 * of the random tools later. Uses the browser's cryptographic generator, never
 * Math.random. The generator can be swapped in tests.
 */

/** Uniform integer in [0, max). */
export type RandomInt = (max: number) => number;

/** Unbiased: rejects the top slice of 2^32 that would favour small values. */
export const cryptoInt: RandomInt = (max) => {
  if (!(max > 0) || max > 2 ** 32) throw new RangeError("max must be between 1 and 2^32");
  const limit = 2 ** 32 - (2 ** 32 % max);
  const buf = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(buf);
    if (buf[0] < limit) return buf[0] % max;
  }
};

export const SETS = {
  lower: "abcdefghijklmnopqrstuvwxyz",
  upper: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  digits: "0123456789",
  symbols: "!@#$%^&*()-_=+[]{};:,.?/~",
} as const;
export type SetName = keyof typeof SETS;

/** Characters that are easy to mix up when read or typed (0/O, 1/l/I, quotes). */
export const AMBIGUOUS = "0O1lI|`'\"";

export interface PasswordOptions {
  length: number;
  lower: boolean;
  upper: boolean;
  digits: boolean;
  symbols: boolean;
  avoidAmbiguous: boolean;
}

export function pools(o: PasswordOptions): string[] {
  const out: string[] = [];
  for (const name of Object.keys(SETS) as SetName[]) {
    if (!o[name]) continue;
    const chars = o.avoidAmbiguous ? [...SETS[name]].filter((c) => !AMBIGUOUS.includes(c)).join("") : SETS[name];
    if (chars) out.push(chars);
  }
  return out;
}

/**
 * A password with at least one character from every chosen set (when the
 * length allows), the rest drawn from all of them, then shuffled.
 */
export function generatePassword(o: PasswordOptions, rand: RandomInt = cryptoInt): string {
  const sets = pools(o);
  if (!sets.length) return "";
  const all = sets.join("");
  const length = Math.max(1, Math.min(256, Math.round(o.length)));
  const chars: string[] = sets.slice(0, length).map((s) => s[rand(s.length)]);
  while (chars.length < length) chars.push(all[rand(all.length)]);
  // Fisher–Yates, so the guaranteed characters aren't always at the start.
  for (let i = chars.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

/** Bits of entropy for a random string of `length` from `poolSize` symbols. */
export const entropyBits = (poolSize: number, length: number) => (poolSize > 1 ? length * Math.log2(poolSize) : 0);

export interface Strength {
  bits: number;
  /** 0 (very weak) – 4 (very strong). */
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  /** Time to try every possibility at 10 billion guesses a second, in words. */
  crackTime: string;
}

export function strength(bits: number): Strength {
  const score = bits < 28 ? 0 : bits < 45 ? 1 : bits < 60 ? 2 : bits < 80 ? 3 : 4;
  const label = ["Very weak", "Weak", "Fair", "Strong", "Very strong"][score];
  return { bits, score, label, crackTime: duration(2 ** bits / 1e10) };
}

function duration(seconds: number): string {
  if (seconds < 1) return "less than a second";
  const units: [number, string][] = [
    [60, "second"],
    [60, "minute"],
    [24, "hour"],
    [365, "day"],
    [1000, "year"],
    [1000, "thousand years"],
    [1000, "million years"],
  ];
  let v = seconds;
  for (const [size, name] of units) {
    if (v < size) return `about ${Math.floor(v)} ${name}${Math.floor(v) === 1 || name.includes(" ") ? "" : "s"}`;
    v /= size;
  }
  return "more than a billion years";
}

// ── Bytes, IDs and keys ──────────────────────────────────────────────────

export type RandomBytes = (n: number) => Uint8Array;
export const cryptoBytes: RandomBytes = (n) => crypto.getRandomValues(new Uint8Array(n));

const hexOf = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");

export function bytesTo(b: Uint8Array, enc: "hex" | "base64" | "base64url"): string {
  if (enc === "hex") return hexOf(b);
  let bin = "";
  for (const x of b) bin += String.fromCharCode(x);
  const s = btoa(bin);
  return enc === "base64" ? s : s.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** RFC 9562 version 4: 122 random bits. */
export function uuidV4(bytes: RandomBytes = cryptoBytes): string {
  const b = bytes(16);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = hexOf(b);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** RFC 9562 version 7: a 48-bit Unix millisecond timestamp, then random bits, so IDs sort by creation time. */
export function uuidV7(now = Date.now(), bytes: RandomBytes = cryptoBytes): string {
  const b = bytes(16);
  let t = now;
  for (let i = 5; i >= 0; i--) {
    b[i] = t % 256;
    t = Math.floor(t / 256);
  }
  b[6] = (b[6] & 0x0f) | 0x70;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = hexOf(b);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** The creation time inside a v7 UUID. */
export function uuidV7Time(id: string): number | null {
  const h = id.replace(/-/g, "");
  return /^[0-9a-f]{12}7/i.test(h) ? parseInt(h.slice(0, 12), 16) : null;
}

export const NANOID_ALPHABET = "useandom-26T198340PX75pxJACKVERYMINDBUSHWOLF_GQZbfghjklqvwyzrict";

/** A random string of `size` characters from `alphabet` (unbiased; works for any alphabet size). */
export function randomFrom(alphabet: string, size: number, rand: RandomInt = cryptoInt): string {
  const chars = [...new Set([...alphabet])];
  if (!chars.length) return "";
  let out = "";
  for (let i = 0; i < size; i++) out += chars[rand(chars.length)];
  return out;
}

/** How many IDs until a 1% chance of any two being the same (birthday bound). */
export function idsForOnePercentCollision(alphabetSize: number, length: number): number {
  const space = length * Math.log(alphabetSize);
  // n ≈ sqrt(2 · N · ln(1 / (1 − p))) with p = 0.01
  return Math.exp(0.5 * (Math.log(2 * 0.01005) + space));
}

// ── Numbers, choices, dice ───────────────────────────────────────────────

/** Uniform integer in [min, max], for ranges wider than 2^32 too. */
export function randomIntBetween(min: number, max: number, rand: RandomInt = cryptoInt): number {
  const span = max - min + 1;
  if (span <= 2 ** 32) return min + rand(span);
  // Two draws for spans up to 2^53.
  for (;;) {
    const v = rand(2 ** 21) * 2 ** 32 + rand(2 ** 32);
    if (v < Math.floor(2 ** 53 / span) * span) return min + (v % span);
  }
}

export interface NumberOptions {
  min: number;
  max: number;
  count: number;
  unique: boolean;
  sort: boolean;
  decimals: number;
}

/** Random numbers in a range. Unique draws use a partial shuffle, so they're fair and fast. */
export function randomNumbers(o: NumberOptions, rand: RandomInt = cryptoInt): number[] | { error: string } {
  const scale = 10 ** Math.max(0, Math.min(6, o.decimals));
  const lo = Math.ceil(Math.min(o.min, o.max) * scale);
  const hi = Math.floor(Math.max(o.min, o.max) * scale);
  if (hi - lo > 2 ** 53 - 1) return { error: "That range is too wide." };
  const size = hi - lo + 1;
  if (size < 1) return { error: "There are no numbers in that range at that precision." };
  if (o.unique && o.count > size) return { error: `There are only ${size.toLocaleString("en-IN")} different numbers in that range.` };
  let out: number[];
  if (o.unique) {
    const picked = new Set<number>();
    while (picked.size < o.count) picked.add(randomIntBetween(lo, hi, rand));
    out = [...picked];
  } else out = Array.from({ length: o.count }, () => randomIntBetween(lo, hi, rand));
  out = out.map((v) => v / scale);
  if (o.sort) out.sort((a, b) => a - b);
  return out;
}

/** Fisher–Yates shuffle (a copy). */
export function shuffle<T>(xs: T[], rand: RandomInt = cryptoInt): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** "3d6+2", "d20", "2d10-1". */
export function parseDice(s: string): { count: number; sides: number; mod: number } | null {
  const m = /^\s*(\d*)\s*d\s*(\d+)\s*(?:([+-])\s*(\d+))?\s*$/i.exec(s);
  if (!m) return null;
  const count = m[1] ? Number(m[1]) : 1;
  const sides = Number(m[2]);
  if (count < 1 || count > 100 || sides < 2 || sides > 1000) return null;
  return { count, sides, mod: m[3] ? (m[3] === "-" ? -1 : 1) * Number(m[4]) : 0 };
}

export function rollDice(d: { count: number; sides: number; mod: number }, rand: RandomInt = cryptoInt) {
  const rolls = Array.from({ length: d.count }, () => 1 + rand(d.sides));
  return { rolls, total: rolls.reduce((a, b) => a + b, 0) + d.mod };
}

// ── Colours and names ────────────────────────────────────────────────────

export function hslToHex(h: number, s: number, l: number): string {
  s /= 100;
  l /= 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)))).toString(16).padStart(2, "0");
  return `#${f(0)}${f(8)}${f(4)}`;
}

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export type ColorMood = "any" | "pastel" | "vivid" | "dark" | "muted";
const MOOD: Record<ColorMood, { s: [number, number]; l: [number, number] }> = {
  any: { s: [0, 100], l: [0, 100] },
  pastel: { s: [45, 90], l: [78, 90] },
  vivid: { s: [75, 100], l: [45, 60] },
  dark: { s: [30, 80], l: [12, 30] },
  muted: { s: [10, 35], l: [35, 65] },
};

export function randomColor(mood: ColorMood, rand: RandomInt = cryptoInt): { hex: string; h: number; s: number; l: number } {
  if (mood === "any") {
    const hex = `#${rand(2 ** 24).toString(16).padStart(6, "0")}`;
    const [r, g, b] = hexToRgb(hex).map((x) => x / 255);
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    const d = max - min;
    const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
    let h = 0;
    if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return { hex, h: Math.round((h * 60 + 360) % 360), s: Math.round(s * 100), l: Math.round(l * 100) };
  }
  const m = MOOD[mood];
  const h = rand(360);
  const s = m.s[0] + rand(m.s[1] - m.s[0] + 1);
  const l = m.l[0] + rand(m.l[1] - m.l[0] + 1);
  return { hex: hslToHex(h, s, l), h, s, l };
}

/** Made-up names for test data: common first and last names from several regions, combined at random. */
export const FIRST_NAMES = {
  indian: ["Aarav", "Aditi", "Ananya", "Arjun", "Diya", "Ishaan", "Kavya", "Meera", "Neha", "Nikhil", "Priya", "Rahul", "Rohan", "Saanvi", "Sneha", "Tanvi", "Vihaan", "Vikram", "Zoya", "Kabir", "Farhan", "Harpreet", "Lakshmi", "Manoj", "Pooja", "Ritu", "Sameer", "Divya", "Karthik", "Anjali"],
  western: ["Oliver", "Emma", "Liam", "Olivia", "Noah", "Ava", "James", "Sophia", "Lucas", "Mia", "Henry", "Amelia", "Ethan", "Grace", "Jack", "Chloe", "Leo", "Isla", "Daniel", "Ella", "Samuel", "Ruby", "Thomas", "Lily", "Max", "Hannah", "Adam", "Nora", "Ben", "Clara"],
  global: ["Yuki", "Hiro", "Mei", "Wei", "Amara", "Kwame", "Fatima", "Omar", "Sofia", "Mateo", "Lucia", "Diego", "Aisha", "Yusuf", "Ingrid", "Lars", "Chen", "Ji-woo", "Thandiwe", "Tariq", "Nadia", "Ivan", "Elif", "Kemal", "Ana", "João", "Leila", "Ravi", "Sana", "Aleksander"],
};
export const LAST_NAMES = {
  indian: ["Sharma", "Verma", "Gupta", "Patel", "Iyer", "Reddy", "Nair", "Singh", "Kumar", "Das", "Mehta", "Joshi", "Rao", "Menon", "Kapoor", "Chopra", "Banerjee", "Mukherjee", "Pillai", "Desai", "Khan", "Shah", "Agarwal", "Bose", "Kulkarni", "Malhotra", "Saxena", "Chauhan", "Fernandes", "Gill"],
  western: ["Smith", "Johnson", "Williams", "Brown", "Jones", "Miller", "Davis", "Wilson", "Taylor", "Clark", "Walker", "Hall", "Allen", "Young", "King", "Wright", "Scott", "Green", "Baker", "Adams", "Nelson", "Hill", "Campbell", "Mitchell", "Roberts", "Carter", "Turner", "Parker", "Evans", "Collins"],
  global: ["Tanaka", "Sato", "Wang", "Li", "Okafor", "Mensah", "Hassan", "Ali", "García", "Rossi", "Silva", "Santos", "Kim", "Park", "Nguyen", "Novak", "Kowalski", "Petrov", "Yilmaz", "Haddad", "Andersen", "Larsen", "Dubois", "Müller", "Costa", "Ahmed", "Mbeki", "Ivanova", "Moreau", "Schmidt"],
};
export type NameRegion = keyof typeof FIRST_NAMES | "mixed";

export function randomName(region: NameRegion, rand: RandomInt = cryptoInt): { first: string; last: string } {
  const pick = <T,>(xs: T[]) => xs[rand(xs.length)];
  const regions = Object.keys(FIRST_NAMES) as (keyof typeof FIRST_NAMES)[];
  const r = region === "mixed" ? pick(regions) : region;
  return { first: pick(FIRST_NAMES[r]), last: pick(LAST_NAMES[region === "mixed" ? pick(regions) : r]) };
}

/** "priya.sharma", "priya_sharma42", "psharma" for usernames. */
export function usernameFor(n: { first: string; last: string }, rand: RandomInt = cryptoInt): string {
  const f = n.first.normalize("NFD").replace(/[^\w]/g, "").toLowerCase();
  const l = n.last.normalize("NFD").replace(/[^\w]/g, "").toLowerCase();
  const styles = [`${f}.${l}`, `${f}_${l}${10 + rand(90)}`, `${f[0]}${l}`, `${f}${l[0]}${rand(1000)}`];
  return styles[rand(styles.length)];
}

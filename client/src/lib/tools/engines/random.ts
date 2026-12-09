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

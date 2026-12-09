/**
 * A small, safe expression evaluator for the scientific calculator: no eval,
 * just a tokenizer, a Pratt parser and a tree walker. Supports + − × ÷ ^,
 * implicit multiplication (2π, 3(4+1)), postfix ! and %, functions, constants
 * and the previous answer (ans). Trigonometry works in degrees or radians.
 */

export type Angle = "deg" | "rad";

type Node =
  | { t: "num"; v: number }
  | { t: "var"; name: string }
  | { t: "neg"; a: Node }
  | { t: "bin"; op: string; a: Node; b: Node }
  | { t: "post"; op: "!" | "%"; a: Node }
  | { t: "call"; name: string; args: Node[] };

type Tok = { k: "num"; v: number } | { k: "id"; v: string } | { k: "op"; v: string };

export class ExprError extends Error {}

const MAX_LENGTH = 500;

function tokenize(src: string): Tok[] {
  const s = src
    .replace(/[×·]/g, "*")
    .replace(/÷/g, "/")
    .replace(/[−–]/g, "-")
    .replace(/√/g, " sqrt ")
    .replace(/∛/g, " cbrt ")
    .replace(/π/g, " pi ")
    .replace(/τ/g, " tau ")
    .replace(/\*\*/g, "^");
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    const num = /^(\d+\.?\d*|\.\d+)(e[-+]?\d+)?/i.exec(s.slice(i));
    if (num) {
      out.push({ k: "num", v: Number(num[0]) });
      i += num[0].length;
      continue;
    }
    const id = /^[a-z][a-z0-9]*/i.exec(s.slice(i));
    if (id) {
      out.push({ k: "id", v: id[0].toLowerCase() });
      i += id[0].length;
      continue;
    }
    if ("+-*/^()!%,".includes(c)) {
      out.push({ k: "op", v: c });
      i++;
      continue;
    }
    throw new ExprError(`Unexpected “${c}”`);
  }
  return out;
}

const FUNCS: Record<string, { args: [number, number]; f: (x: number[], angle: Angle) => number }> = {
  sin: { args: [1, 1], f: ([x], a) => snap(Math.sin(toRad(x, a))) },
  cos: { args: [1, 1], f: ([x], a) => snap(Math.cos(toRad(x, a))) },
  tan: { args: [1, 1], f: ([x], a) => tanExact(x, a) },
  asin: { args: [1, 1], f: ([x], a) => fromRad(Math.asin(x), a) },
  acos: { args: [1, 1], f: ([x], a) => fromRad(Math.acos(x), a) },
  atan: { args: [1, 1], f: ([x], a) => fromRad(Math.atan(x), a) },
  sinh: { args: [1, 1], f: ([x]) => Math.sinh(x) },
  cosh: { args: [1, 1], f: ([x]) => Math.cosh(x) },
  tanh: { args: [1, 1], f: ([x]) => Math.tanh(x) },
  asinh: { args: [1, 1], f: ([x]) => Math.asinh(x) },
  acosh: { args: [1, 1], f: ([x]) => Math.acosh(x) },
  atanh: { args: [1, 1], f: ([x]) => Math.atanh(x) },
  sqrt: { args: [1, 1], f: ([x]) => Math.sqrt(x) },
  cbrt: { args: [1, 1], f: ([x]) => Math.cbrt(x) },
  root: { args: [2, 2], f: ([x, n]) => nthRoot(x, n) },
  ln: { args: [1, 1], f: ([x]) => Math.log(x) },
  log: { args: [1, 2], f: ([x, b]) => (b === undefined ? Math.log10(x) : Math.log(x) / Math.log(b)) },
  log2: { args: [1, 1], f: ([x]) => Math.log2(x) },
  log10: { args: [1, 1], f: ([x]) => Math.log10(x) },
  exp: { args: [1, 1], f: ([x]) => Math.exp(x) },
  abs: { args: [1, 1], f: ([x]) => Math.abs(x) },
  floor: { args: [1, 1], f: ([x]) => Math.floor(x) },
  ceil: { args: [1, 1], f: ([x]) => Math.ceil(x) },
  round: { args: [1, 2], f: ([x, d = 0]) => Math.round(x * 10 ** d) / 10 ** d },
  sign: { args: [1, 1], f: ([x]) => Math.sign(x) },
  min: { args: [1, 50], f: (x) => Math.min(...x) },
  max: { args: [1, 50], f: (x) => Math.max(...x) },
  mod: { args: [2, 2], f: ([a, n]) => a - n * Math.floor(a / n) },
  ncr: { args: [2, 2], f: ([n, r]) => choose(n, r) },
  npr: { args: [2, 2], f: ([n, r]) => (Number.isInteger(n) && Number.isInteger(r) && r >= 0 && r <= n ? choose(n, r) * fact(r) : NaN) },
  fact: { args: [1, 1], f: ([x]) => fact(x) },
};

const CONSTS: Record<string, number> = { pi: Math.PI, e: Math.E, tau: 2 * Math.PI, phi: (1 + Math.sqrt(5)) / 2 };

export const FUNCTION_NAMES = Object.keys(FUNCS);

/** sin(180°) is 1.2 × 10⁻¹⁶ in floating point; it should be 0. */
const snap = (v: number) => (Math.abs(v) < 1e-15 ? 0 : v);
const toRad = (x: number, a: Angle) => (a === "deg" ? (x * Math.PI) / 180 : x);
const fromRad = (x: number, a: Angle) => (a === "deg" ? (x * 180) / Math.PI : x);

/** tan(90°) is undefined, not 1.6 × 10¹⁶. */
function tanExact(x: number, a: Angle): number {
  if (a === "deg" && Math.abs(x % 180) === 90) return NaN;
  return snap(Math.tan(toRad(x, a)));
}

function nthRoot(x: number, n: number): number {
  if (x < 0 && Number.isInteger(n) && n % 2 === 1) return -Math.pow(-x, 1 / n);
  return Math.pow(x, 1 / n);
}

function choose(n: number, r: number): number {
  if (!Number.isInteger(n) || !Number.isInteger(r) || r < 0 || r > n) return NaN;
  r = Math.min(r, n - r);
  let out = 1;
  for (let i = 1; i <= r; i++) out = (out * (n - r + i)) / i;
  return Math.round(out);
}

/** n! for whole numbers; the gamma function (Lanczos) otherwise, so 0.5! = √π / 2. */
export function fact(x: number): number {
  if (Number.isInteger(x)) {
    if (x < 0) return NaN;
    if (x > 170) return Infinity;
    let r = 1;
    for (let i = 2; i <= x; i++) r *= i;
    return r;
  }
  return gamma(x + 1);
}

function gamma(z: number): number {
  if (z < 0.5) return Math.PI / (Math.sin(Math.PI * z) * gamma(1 - z));
  const g = 7;
  const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  z -= 1;
  let x = c[0];
  for (let i = 1; i < g + 2; i++) x += c[i] / (z + i);
  const t = z + g + 0.5;
  return Math.sqrt(2 * Math.PI) * t ** (z + 0.5) * Math.exp(-t) * x;
}

// Binding powers: + − 10, × ÷ (and implicit ×) 20, unary − 30, ^ 40 (right), postfix ! % 50.
function parse(tokens: Tok[]): Node {
  let i = 0;
  const peek = () => tokens[i];
  const next = () => tokens[i++];
  const isOp = (v: string) => peek()?.k === "op" && peek().v === v;

  const startsOperand = (t: Tok | undefined) => !!t && (t.k === "num" || t.k === "id" || (t.k === "op" && t.v === "("));

  function prefix(): Node {
    const t = next();
    if (!t) throw new ExprError("The expression ends too early");
    if (t.k === "num") return { t: "num", v: t.v };
    if (t.k === "op" && t.v === "-") return { t: "neg", a: expr(30) };
    if (t.k === "op" && t.v === "+") return expr(30);
    if (t.k === "op" && t.v === "(") {
      const e = expr(0);
      if (!isOp(")")) throw new ExprError("A bracket isn't closed");
      next();
      return e;
    }
    if (t.k === "id") {
      if (FUNCS[t.v]) {
        // sin x and sin(x) both work; without brackets the function takes the next factor.
        if (isOp("(")) {
          next();
          const args: Node[] = [];
          if (!isOp(")")) {
            args.push(expr(0));
            while (isOp(",")) {
              next();
              args.push(expr(0));
            }
          }
          if (!isOp(")")) throw new ExprError(`A bracket after ${t.v} isn't closed`);
          next();
          const [lo, hi] = FUNCS[t.v].args;
          if (args.length < lo || args.length > hi) throw new ExprError(`${t.v} takes ${lo === hi ? lo : `${lo} to ${hi}`} value${hi > 1 ? "s" : ""}`);
          return { t: "call", name: t.v, args };
        }
        return { t: "call", name: t.v, args: [expr(30)] };
      }
      if (t.v in CONSTS || t.v === "ans") return { t: "var", name: t.v };
      throw new ExprError(`Unknown name “${t.v}”`);
    }
    throw new ExprError(`Unexpected “${t.v}”`);
  }

  function expr(min: number): Node {
    let left = prefix();
    for (;;) {
      const t = peek();
      if (!t) break;
      if (t.k === "op" && (t.v === "!" || t.v === "%")) {
        if (50 < min) break;
        next();
        left = { t: "post", op: t.v, a: left };
        continue;
      }
      if (t.k === "op" && "+-*/^".includes(t.v)) {
        const bp = t.v === "^" ? 40 : t.v === "*" || t.v === "/" ? 20 : 10;
        if (bp < min || (bp === min && t.v !== "^")) break;
        next();
        // ^ is right-associative: 2^3^2 = 2^9.
        left = { t: "bin", op: t.v, a: left, b: expr(t.v === "^" ? bp : bp + 1) };
        continue;
      }
      if (startsOperand(t)) {
        // Implicit multiplication: 2π, 3(4), (1+2)(3+4).
        if (20 < min) break;
        left = { t: "bin", op: "*", a: left, b: expr(21) };
        continue;
      }
      break;
    }
    return left;
  }

  const tree = expr(0);
  if (i < tokens.length) {
    const t = tokens[i];
    throw new ExprError(t.k === "op" && t.v === ")" ? "There's a closing bracket without an opening one" : `Unexpected “${t.v}”`);
  }
  return tree;
}

function run(n: Node, angle: Angle, ans: number): number {
  switch (n.t) {
    case "num":
      return n.v;
    case "var":
      return n.name === "ans" ? ans : CONSTS[n.name];
    case "neg":
      return -run(n.a, angle, ans);
    case "post": {
      const a = run(n.a, angle, ans);
      return n.op === "!" ? fact(a) : a / 100;
    }
    case "call":
      return FUNCS[n.name].f(
        n.args.map((x) => run(x, angle, ans)),
        angle,
      );
    case "bin": {
      const a = run(n.a, angle, ans);
      const b = run(n.b, angle, ans);
      switch (n.op) {
        case "+":
          return a + b;
        case "-":
          return a - b;
        case "*":
          return a * b;
        case "/":
          return a / b;
        default:
          return a < 0 && !Number.isInteger(b) ? nthRootPow(a, b) : a ** b;
      }
    }
  }
}

/** (−8)^(1/3) = −2: an odd root of a negative number is real. */
function nthRootPow(a: number, b: number): number {
  const inv = 1 / b;
  if (Math.abs(inv - Math.round(inv)) < 1e-9 && Math.round(inv) % 2 !== 0) return nthRoot(a, Math.round(inv));
  return NaN;
}

/** Evaluates `src`. Throws ExprError with a readable message for bad input. */
export function evaluate(src: string, angle: Angle = "deg", ans = 0): number {
  if (src.length > MAX_LENGTH) throw new ExprError("The expression is too long");
  const tokens = tokenize(src);
  if (!tokens.length) throw new ExprError("Type an expression");
  // Close brackets left open at the end, as handheld calculators do.
  const open = tokens.filter((t) => t.k === "op" && t.v === "(").length - tokens.filter((t) => t.k === "op" && t.v === ")").length;
  for (let k = 0; k < open; k++) tokens.push({ k: "op", v: ")" });
  return run(parse(tokens), angle, ans);
}

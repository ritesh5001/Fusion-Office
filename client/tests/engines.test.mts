// Tool engines: pure logic behind the new-layout tools, checked against known values.
import { test } from "node:test";
import assert from "node:assert/strict";
import { processJson, lineColumn } from "../src/lib/tools/engines/json.ts";
import { amortize, emi, inLakhCrore, rupees } from "../src/lib/tools/engines/finance.ts";
import { AMBIGUOUS, SETS, cryptoInt, entropyBits, generatePassword, pools, strength, type RandomInt } from "../src/lib/tools/engines/random.ts";
import { farthestCorner, gradientCss, linearLine, tailwindClass, type Gradient } from "../src/lib/tools/engines/gradient.ts";
import { grayscale } from "../src/lib/image/effects.ts";
import { formatHash, parseHash } from "../src/components/tools/shells/hashState.ts";

const near = (a: number, b: number, eps = 0.01) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b}`);

// ─── JSON ───────────────────────────────────────────────────────────

const F = { mode: "format", indent: "2", sortKeys: false } as const;

test("JSON is formatted, minified and key-sorted", () => {
  assert.equal(processJson('{"b":1,"a":[1,2]}', F).output, '{\n  "b": 1,\n  "a": [\n    1,\n    2\n  ]\n}');
  assert.equal(processJson('{ "b": 1,\n "a": [1, 2] }', { ...F, mode: "minify" }).output, '{"b":1,"a":[1,2]}');
  assert.equal(processJson('{"b":{"d":1,"c":2},"a":0}', { ...F, mode: "minify", sortKeys: true }).output, '{"a":0,"b":{"c":2,"d":1}}');
  assert.equal(processJson('{"a":1}', { ...F, indent: "tab" }).output, '{\n\t"a": 1\n}');
  assert.equal(processJson("﻿[1]", { ...F, mode: "minify" }).output, "[1]");
  assert.deepEqual(processJson("   ", F), { output: "" });
});

test("JSON stats count keys, leaf values and depth", () => {
  assert.deepEqual(processJson('{"a":{"b":[1,2,{"c":null}]}}', F).stats, { keys: 3, values: 3, depth: 4 });
});

test("broken JSON reports the line, column and a plain reason", () => {
  const trailing = processJson('{\n  "a": 1,\n}', F).error!;
  assert.equal(trailing.line, 3);
  assert.equal(trailing.column, 1);
  assert.match(trailing.message, /trailing comma/);
  assert.match(processJson("{'a': 1}", F).error!.message, /double quotes/);
  assert.match(processJson('{"a": 1', F).error!.message, /ends too early/);
  assert.match(processJson("{a: 1}", F).error!.message, /double quotes/);
  assert.deepEqual(lineColumn("ab\ncd", 4), { line: 2, column: 2 });
});

// ─── Loans ──────────────────────────────────────────────────────────

test("EMI matches the reducing-balance formula banks publish", () => {
  // ₹10 lakh at 8.5% for 20 years: ₹8,678.23 a month (standard bank tables).
  near(emi(1_000_000, 8.5, 240), 8678.23);
  // ₹5 lakh at 10.5% for 5 years: ₹10,746.95 (checked with 40-digit decimal arithmetic).
  near(emi(500_000, 10.5, 60), 10746.95);
  assert.equal(emi(120_000, 0, 12), 10_000);
  assert.equal(emi(0, 9, 12), 0);
  assert.equal(emi(100_000, 9, 0), 0);
});

test("the repayment schedule pays off the loan exactly", () => {
  const a = amortize(1_000_000, 8.5, 240);
  assert.equal(a.rows.length, 240);
  assert.equal(a.years.length, 20);
  assert.equal(a.rows.at(-1)!.balance, 0);
  near(a.rows.reduce((s, r) => s + r.principal, 0), 1_000_000, 1e-6);
  near(a.totalPaid, a.emi * 240, 0.01);
  near(a.totalInterest, a.emi * 240 - 1_000_000, 0.01);
  // First month: interest on the full balance.
  near(a.rows[0].interest, (1_000_000 * 8.5) / 1200);
  assert.ok(a.years[0].interest > a.years[19].interest, "interest falls over time");
});

test("rupees use Indian digit grouping and lakh/crore words", () => {
  assert.equal(rupees(1234567), "₹12,34,567");
  assert.equal(rupees(8678.234, true), "₹8,678.23");
  assert.equal(inLakhCrore(12_500_000), "1.25 crore");
  assert.equal(inLakhCrore(450_000), "4.5 lakh");
  assert.equal(inLakhCrore(95_000), "95,000");
});

// ─── Passwords ──────────────────────────────────────────────────────

/** Deterministic "random" numbers for tests. */
const seq = (): RandomInt => {
  let x = 7;
  return (max) => (x = (x * 1103515245 + 12345) % 2 ** 31) % max;
};
const ALL = { length: 20, lower: true, upper: true, digits: true, symbols: true, avoidAmbiguous: false };

test("passwords have the length asked for and a character from every chosen set", () => {
  for (let i = 0; i < 50; i++) {
    const p = generatePassword(ALL);
    assert.equal(p.length, 20);
    for (const set of Object.values(SETS)) assert.ok([...p].some((c) => set.includes(c)), `${p} lacks one of ${set}`);
  }
  assert.equal(generatePassword({ ...ALL, length: 4 }, seq()).length, 4);
  assert.equal(generatePassword({ ...ALL, lower: false, upper: false, digits: false, symbols: false }), "");
});

test("passwords can leave out look-alike characters", () => {
  const p = Array.from({ length: 40 }, () => generatePassword({ ...ALL, length: 64, avoidAmbiguous: true })).join("");
  for (const c of AMBIGUOUS) assert.ok(!p.includes(c), `contains ${c}`);
});

test("the secure generator stays in range and covers it", () => {
  const seen = new Set<number>();
  for (let i = 0; i < 2000; i++) {
    const n = cryptoInt(10);
    assert.ok(n >= 0 && n < 10);
    seen.add(n);
  }
  assert.equal(seen.size, 10);
});

test("strength is rated from entropy", () => {
  const pool = pools(ALL).join("").length;
  assert.equal(pool, 26 + 26 + 10 + SETS.symbols.length);
  near(entropyBits(pool, 16), 16 * Math.log2(pool));
  assert.equal(strength(entropyBits(10, 4)).label, "Very weak");
  assert.equal(strength(entropyBits(pool, 8)).label, "Fair");
  assert.equal(strength(entropyBits(pool, 16)).label, "Very strong");
  assert.equal(strength(10).crackTime, "less than a second");
});

// ─── Gradients ──────────────────────────────────────────────────────

const g: Gradient = { kind: "linear", angle: 90, shape: "circle", x: 50, y: 50, stops: [{ color: "#fff", at: 100 }, { color: "#000", at: 0 }] };

test("gradient CSS is valid for each kind, with stops in order", () => {
  assert.equal(gradientCss(g), "linear-gradient(90deg, #000 0%, #fff 100%)");
  assert.equal(gradientCss({ ...g, kind: "radial", x: 30, y: 40 }), "radial-gradient(circle at 30% 40%, #000 0%, #fff 100%)");
  assert.equal(gradientCss({ ...g, kind: "conic", angle: 45 }), "conic-gradient(from 45deg at 50% 50%, #000 0%, #fff 100%)");
  assert.equal(tailwindClass(g), "bg-[linear-gradient(90deg,#000_0%,#fff_100%)]");
});

test("canvas geometry matches how CSS sizes the gradient", () => {
  const l = linearLine(90, 200, 100);
  near(l.x0, 0);
  near(l.x1, 200);
  near(l.y0, 50);
  const d = linearLine(180, 200, 100);
  near(d.y0, 0);
  near(d.y1, 100);
  near(farthestCorner(0, 0, 30, 40), 50);
});

// ─── Image effects ──────────────────────────────────────────────────

test("grayscale uses Rec. 709 weights and keeps alpha", () => {
  const px = new Uint8ClampedArray([255, 0, 0, 128, 0, 255, 0, 255]);
  grayscale(px, "luma");
  assert.deepEqual([...px], [54, 54, 54, 128, 182, 182, 182, 255]);
  const avg = grayscale(new Uint8ClampedArray([30, 60, 90, 255]), "average");
  assert.deepEqual([...avg], [60, 60, 60, 255]);
  const none = grayscale(new Uint8ClampedArray([10, 20, 30, 255]), "luma", 0);
  assert.deepEqual([...none], [10, 20, 30, 255]);
});

// ─── Shareable calculator links ─────────────────────────────────────

test("calculator state round-trips through the link, keeping types", () => {
  const d = { amount: 1_000_000, rate: 8.5, unit: "years", fast: false };
  const s = { ...d, amount: 2_500_000, fast: true };
  const hash = formatHash(s, d);
  assert.equal(hash, "#amount=2500000&fast=1");
  assert.deepEqual(parseHash(hash, d), s);
  assert.deepEqual(parseHash("#amount=oops&rate=9", d), { ...d, rate: 9 });
  assert.equal(formatHash(d, d), "");
});

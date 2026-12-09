"use client";

/** Maths calculators (lib/tools/engines/math.ts, expr.ts). */
import { useEffect, useRef, useState } from "react";
import { Delete } from "lucide-react";
import * as M from "@/lib/tools/engines/math";
import { evaluate, ExprError, type Angle } from "@/lib/tools/engines/expr";
import { Segmented } from "../controls";
import { CopyButton, DataTable, Panel } from "../shells/parts";
import { calc, calcWidget, type Computed } from "./calcKit";
import { cn } from "@/lib/cn";

const f = M.fmt;
const SAMPLE = "12, 15, 18, 20, 22, 22, 25, 30, 45";
const listHint = "Separate with commas, spaces or new lines.";

function needNumbers(text: string, min = 1): { values: number[]; note?: string } | { error: string } {
  const { values, skipped } = M.parseNumbers(text);
  if (values.length < min) return { error: min > 1 ? `Enter at least ${min} numbers.` : "Enter some numbers." };
  return { values, note: skipped.length ? `Skipped ${skipped.length} item${skipped.length === 1 ? "" : "s"} that aren't numbers: ${skipped.slice(0, 5).join(", ")}${skipped.length > 5 ? "…" : ""}` : undefined };
}

const skippedNote = (note?: string) => (note ? <p className="text-[12.5px] text-amber-300">{note}</p> : null);

// ── Statistics ───────────────────────────────────────────────────────────

const statistics = calc({
  defaults: { data: SAMPLE },
  fields: [{ type: "text", k: "data", label: "Your numbers", rows: 6, hint: listHint, mono: true }],
  compute: (s): Computed => {
    const n = needNumbers(s.data);
    if ("error" in n) return n;
    const st = M.stats(n.values)!;
    return {
      main: { label: "Mean (average)", value: f(st.mean), copy: String(M.clean(st.mean)) },
      cards: [
        { label: "Median", value: f(st.median) },
        { label: "Mode", value: st.modes.length ? st.modes.map((x) => f(x)).join(", ") : "None", hint: st.modes.length ? `appears ${st.modeCount} times` : "every value appears once" },
        { label: "Standard deviation (sample)", value: f(st.sampleSd), hint: `population: ${f(st.populationSd)}` },
        { label: "Range", value: f(st.range), hint: `${f(st.min)} to ${f(st.max)}` },
      ],
      rows: [
        ["Count", f(st.count)],
        ["Sum", f(st.sum)],
        ["Variance (sample / population)", `${f(st.sampleVariance)} / ${f(st.populationVariance)}`],
        ["Quartiles (Q1, Q3)", `${f(st.q1)}, ${f(st.q3)}`],
        ["Interquartile range", f(st.iqr)],
        ["Outliers (1.5 × IQR)", st.outliers.length ? st.outliers.map((x) => f(x)).join(", ") : "None"],
        ["Standard error of the mean", f(st.standardError)],
        ["Coefficient of variation", Number.isFinite(st.cv) ? `${f(st.cv, 2)}%` : "—"],
        ["Geometric / harmonic mean", Number.isFinite(st.geometricMean) ? `${f(st.geometricMean)} / ${f(st.harmonicMean)}` : "Needs all values above 0"],
        ["Sorted", <span key="s" className="font-mono text-[12.5px]">{st.sorted.slice(0, 60).map((x) => f(x)).join(", ")}{st.sorted.length > 60 ? " …" : ""}</span>],
      ],
      extra: skippedNote(n.note),
      formula: (
        <>
          <p>mean = Σx ÷ n = {f(st.sum)} ÷ {st.count}</p>
          <p className="mt-1">sample SD = √(Σ(x − mean)² ÷ (n − 1)); population SD divides by n</p>
        </>
      ),
      note: <p>Quartiles use the inclusive method (Excel&apos;s QUARTILE.INC). Use the sample SD when your numbers are a sample of a bigger group, the population SD when they are the whole group.</p>,
    };
  },
});

const standardDeviation = calc({
  defaults: { data: SAMPLE, kind: "sample" },
  fields: [
    { type: "text", k: "data", label: "Your numbers", rows: 6, hint: listHint, mono: true },
    { type: "choice", k: "kind", label: "These numbers are", options: [{ value: "sample", label: "A sample" }, { value: "population", label: "The whole population" }] },
  ],
  compute: (s): Computed => {
    const n = needNumbers(s.data, 2);
    if ("error" in n) return n;
    const st = M.stats(n.values)!;
    const sample = s.kind === "sample";
    const sd = sample ? st.sampleSd : st.populationSd;
    const v = sample ? st.sampleVariance : st.populationVariance;
    const devs = n.values.map((x, i) => ({ i: i + 1, x, d: x - st.mean, d2: (x - st.mean) ** 2 }));
    return {
      main: { label: `${sample ? "Sample" : "Population"} standard deviation (${sample ? "s" : "σ"})`, value: f(sd), copy: String(M.clean(sd)) },
      cards: [
        { label: "Variance", value: f(v) },
        { label: "Mean", value: f(st.mean) },
        { label: sample ? "Population SD (σ)" : "Sample SD (s)", value: f(sample ? st.populationSd : st.sampleSd) },
        { label: "Count", value: f(st.count) },
      ],
      extra: skippedNote(n.note),
      below: (
        <Panel title="Step by step">
          <DataTable
            caption="Deviation of each value from the mean"
            csvName="standard-deviation-steps.csv"
            rows={devs}
            columns={[
              { label: "#", value: (r) => r.i },
              { label: "x", value: (r) => r.x },
              { label: "x − mean", value: (r) => M.clean(r.d), render: (r) => f(r.d) },
              { label: "(x − mean)²", value: (r) => M.clean(r.d2), render: (r) => f(r.d2), align: "right" },
            ]}
          />
        </Panel>
      ),
      formula: (
        <>
          <p>{sample ? "s = √(Σ(x − x̄)² ÷ (n − 1))" : "σ = √(Σ(x − μ)² ÷ n)"}</p>
          <p className="mt-1 text-fg-muted">
            = √({f(v * (sample ? st.count - 1 : st.count))} ÷ {sample ? st.count - 1 : st.count}) = <span className="text-fg">{f(sd)}</span>
          </p>
        </>
      ),
    };
  },
});

const percentileCalc = calc({
  defaults: { data: SAMPLE, p: 90, method: "inclusive", value: 0 },
  fields: [
    { type: "text", k: "data", label: "Your numbers", rows: 5, hint: listHint, mono: true },
    { k: "p", label: "Percentile", suffix: "th", min: 0, slider: { min: 0, max: 100, step: 1 }, decimals: 2 },
    { type: "choice", k: "method", label: "Method", options: [{ value: "inclusive", label: "Inclusive" }, { value: "exclusive", label: "Exclusive" }, { value: "nearest", label: "Nearest rank" }] },
    { k: "value", label: "Percentile rank of a value (optional)", decimals: 4 },
  ],
  compute: (s): Computed => {
    const n = needNumbers(s.data);
    if ("error" in n) return n;
    if (s.p < 0 || s.p > 100) return { error: "The percentile must be between 0 and 100." };
    const st = M.stats(n.values)!;
    const method = s.method as M.PercentileMethod;
    const p = M.percentile(st.sorted, s.p, method);
    const table = [10, 25, 50, 75, 90, 95, 99].map((q) => ({ q, v: M.percentile(st.sorted, q, method) }));
    return {
      main: { label: `${f(s.p)}th percentile`, value: Number.isNaN(p) ? "Not defined" : f(p), hint: Number.isNaN(p) ? "The exclusive method needs more values for a percentile this far out." : `${method === "inclusive" ? "PERCENTILE.INC" : method === "exclusive" ? "PERCENTILE.EXC" : "nearest-rank"} method` },
      cards: [
        { label: "Q1 (25th) · Q3 (75th)", value: `${f(st.q1)} · ${f(st.q3)}` },
        { label: "Interquartile range", value: f(st.iqr) },
        ...(s.value ? [{ label: `Percentile rank of ${f(s.value)}`, value: `${f(M.percentileRank(st.sorted, s.value), 2)}%`, hint: "share of values below it (ties count half)" }] : []),
      ],
      rows: table.map((t) => [`P${t.q}`, Number.isNaN(t.v) ? "—" : f(t.v)]),
      extra: skippedNote(n.note),
      note: (
        <p>
          Inclusive matches Excel&apos;s PERCENTILE.INC and Python&apos;s default; exclusive matches PERCENTILE.EXC; nearest rank always returns one of your values. They agree more closely the more numbers you have.
        </p>
      ),
    };
  },
});

const average = calc({
  defaults: { data: SAMPLE },
  fields: [{ type: "text", k: "data", label: "Your numbers", rows: 6, hint: listHint, mono: true }],
  compute: (s): Computed => {
    const n = needNumbers(s.data);
    if ("error" in n) return n;
    const st = M.stats(n.values)!;
    return {
      main: { label: "Average (mean)", value: f(st.mean), copy: String(M.clean(st.mean)) },
      cards: [
        { label: "Sum", value: f(st.sum) },
        { label: "Count", value: f(st.count) },
        { label: "Median", value: f(st.median) },
        { label: "Smallest · largest", value: `${f(st.min)} · ${f(st.max)}` },
      ],
      extra: skippedNote(n.note),
      formula: (
        <p>
          average = sum ÷ count = {f(st.sum)} ÷ {st.count} = <span className="text-fg">{f(st.mean)}</span>
        </p>
      ),
    };
  },
});

const weighted = calc({
  defaults: { data: "Assignments 85 20\nMidterm 78 30\nFinal exam 92 50" },
  fields: [{ type: "text", k: "data", label: "Value and weight, one pair a line", rows: 6, mono: true, hint: "Label (optional), then the value, then its weight." }],
  compute: (s): Computed => {
    const rows: { label: string; v: number; w: number }[] = [];
    const bad: string[] = [];
    for (const line of s.data.split("\n")) {
      if (!line.trim()) continue;
      const nums = [...line.matchAll(/-?\d+(?:\.\d+)?/g)].map((m) => Number(m[0]));
      if (nums.length < 2) {
        bad.push(line.trim());
        continue;
      }
      const label = line.replace(/-?\d+(?:\.\d+)?%?/g, "").replace(/[,;:|\t]/g, " ").trim();
      rows.push({ label: label || `Item ${rows.length + 1}`, v: nums[nums.length - 2], w: nums[nums.length - 1] });
    }
    if (!rows.length) return { error: "Enter at least one line with a value and a weight." };
    const total = rows.reduce((a, r) => a + r.w, 0);
    if (!total) return { error: "The weights add up to zero." };
    const avg = M.weightedAverage(rows.map((r) => [r.v, r.w]));
    const plain = rows.reduce((a, r) => a + r.v, 0) / rows.length;
    return {
      main: { label: "Weighted average", value: f(avg, 4), copy: String(M.clean(avg)) },
      cards: [
        { label: "Total weight", value: f(total) },
        { label: "Plain average (ignoring weights)", value: f(plain, 4) },
      ],
      extra: bad.length ? skippedNote(`Lines without a value and a weight were skipped: ${bad.slice(0, 3).join("; ")}`) : null,
      below: (
        <Panel title="Each item's share">
          <DataTable
            rows={rows}
            columns={[
              { label: "Item", value: (r) => r.label },
              { label: "Value", value: (r) => r.v, align: "right" },
              { label: "Weight", value: (r) => r.w, align: "right" },
              { label: "Share of weight", value: (r) => `${f((r.w / total) * 100, 2)}%`, align: "right" },
              { label: "Value × weight", value: (r) => M.clean(r.v * r.w), render: (r) => f(r.v * r.w), align: "right" },
            ]}
          />
        </Panel>
      ),
      formula: (
        <p>
          Σ(value × weight) ÷ Σweight = {f(rows.reduce((a, r) => a + r.v * r.w, 0))} ÷ {f(total)} = <span className="text-fg">{f(avg, 4)}</span>
        </p>
      ),
      note: <p>Weights don&apos;t have to add up to 100: 20, 30, 50 and 0.2, 0.3, 0.5 give the same answer.</p>,
    };
  },
});

// ── Percentages and ratios ───────────────────────────────────────────────

const percentage = calc({
  defaults: { mode: "of", a: 15, b: 2400 },
  fields: [
    {
      type: "choice",
      k: "mode",
      label: "What do you want to work out?",
      select: true,
      options: [
        { value: "of", label: "What is X% of Y?" },
        { value: "is", label: "X is what % of Y?" },
        { value: "change", label: "% change from X to Y" },
        { value: "add", label: "Y increased by X%" },
        { value: "sub", label: "Y decreased by X%" },
        { value: "whole", label: "X is Y% of what?" },
      ],
    },
    { type: "row", fields: [{ k: "a", label: (s) => (s.mode === "change" ? "From (X)" : s.mode === "is" || s.mode === "whole" ? "X" : "Percent (X)"), decimals: 6 }, { k: "b", label: (s) => (s.mode === "change" ? "To (Y)" : s.mode === "whole" ? "Percent (Y)" : "Y"), decimals: 6 }] },
  ],
  presets: [
    { label: "18% of 2,400", value: { mode: "of", a: 18, b: 2400 } },
    { label: "45 of 60 marks", value: { mode: "is", a: 45, b: 60 } },
    { label: "Price 800 → 950", value: { mode: "change", a: 800, b: 950 } },
    { label: "Add 18% GST to 1,000", value: { mode: "add", a: 18, b: 1000 } },
  ],
  compute: ({ mode, a, b }): Computed => {
    switch (mode) {
      case "of":
        return { main: { label: `${f(a)}% of ${f(b)}`, value: f((a / 100) * b), copy: String(M.clean((a / 100) * b)) }, formula: <p>{f(a)} ÷ 100 × {f(b)} = {f((a / 100) * b)}</p> };
      case "is":
        if (!b) return { error: "Y can't be zero." };
        return { main: { label: `${f(a)} is this percent of ${f(b)}`, value: `${f((a / b) * 100, 4)}%`, copy: String(M.clean((a / b) * 100)) }, formula: <p>{f(a)} ÷ {f(b)} × 100 = {f((a / b) * 100, 4)}%</p> };
      case "change": {
        if (!a) return { error: "The starting value can't be zero (any change from zero is infinite)." };
        const c = ((b - a) / Math.abs(a)) * 100;
        return { main: { label: c >= 0 ? "Increase" : "Decrease", value: `${c >= 0 ? "+" : "−"}${f(Math.abs(c), 4)}%`, copy: String(M.clean(c)) }, cards: [{ label: "Difference", value: f(b - a) }], formula: <p>({f(b)} − {f(a)}) ÷ |{f(a)}| × 100 = {f(c, 4)}%</p> };
      }
      case "add":
        return { main: { label: `${f(b)} plus ${f(a)}%`, value: f(b * (1 + a / 100)), copy: String(M.clean(b * (1 + a / 100))) }, cards: [{ label: "Amount added", value: f((b * a) / 100) }], formula: <p>{f(b)} × (1 + {f(a)} ÷ 100) = {f(b * (1 + a / 100))}</p> };
      case "sub":
        return { main: { label: `${f(b)} minus ${f(a)}%`, value: f(b * (1 - a / 100)), copy: String(M.clean(b * (1 - a / 100))) }, cards: [{ label: "Amount taken off", value: f((b * a) / 100) }], formula: <p>{f(b)} × (1 − {f(a)} ÷ 100) = {f(b * (1 - a / 100))}</p> };
      default:
        if (!b) return { error: "The percent can't be zero." };
        return { main: { label: `${f(a)} is ${f(b)}% of`, value: f((a * 100) / b), copy: String(M.clean((a * 100) / b)) }, formula: <p>{f(a)} × 100 ÷ {f(b)} = {f((a * 100) / b)}</p> };
    }
  },
});

const percentageChange = calc({
  defaults: { from: 800, to: 950 },
  fields: [{ type: "row", fields: [{ k: "from", label: "Old value", decimals: 6 }, { k: "to", label: "New value", decimals: 6 }] }],
  compute: ({ from, to }): Computed => {
    if (!from) return { error: "The old value can't be zero: any change from zero is an infinite percentage." };
    const c = ((to - from) / Math.abs(from)) * 100;
    const diff = Math.abs(to - from);
    const mean = (Math.abs(from) + Math.abs(to)) / 2;
    return {
      main: { label: c === 0 ? "No change" : c > 0 ? "Percentage increase" : "Percentage decrease", value: `${c > 0 ? "+" : c < 0 ? "−" : ""}${f(Math.abs(c), 4)}%`, copy: String(M.clean(c)) },
      cards: [
        { label: "Change", value: `${to >= from ? "+" : "−"}${f(diff)}` },
        { label: "Percentage difference", value: mean ? `${f((diff / mean) * 100, 4)}%` : "—", hint: "compared with the average of the two (order doesn't matter)" },
        { label: "New value as % of old", value: `${f((to / from) * 100, 4)}%` },
        { label: "Multiplier", value: `× ${f(to / from, 6)}` },
      ],
      formula: (
        <p>
          ({f(to)} − {f(from)}) ÷ |{f(from)}| × 100 = <span className="text-fg">{f(c, 4)}%</span>
        </p>
      ),
      note: <p>A rise of 50% followed by a fall of 50% doesn&apos;t get you back where you started: 100 → 150 → 75. Percentage changes are relative to the starting value each time.</p>,
    };
  },
});

const ratio = calc({
  defaults: { a: 16, b: 9, total: 0, scale: 1920 },
  fields: [
    { type: "row", fields: [{ k: "a", label: "A", decimals: 6, min: 0 }, { k: "b", label: "B", decimals: 6, min: 0 }] },
    { k: "scale", label: "Scale: make A equal to", decimals: 6, hint: () => "Finds the matching B (e.g. 1920 for a 16:9 screen)." },
    { k: "total", label: "Share an amount in this ratio", decimals: 2, min: 0 },
  ],
  presets: [
    { label: "16 : 9", value: { a: 16, b: 9, scale: 1920, total: 0 } },
    { label: "4 : 3", value: { a: 4, b: 3, scale: 1024, total: 0 } },
    { label: "1.5 : 2.25", value: { a: 1.5, b: 2.25, scale: 0, total: 0 } },
    { label: "Share 12,000 as 2 : 3", value: { a: 2, b: 3, total: 12000, scale: 0 } },
  ],
  compute: ({ a, b, total, scale }): Computed => {
    const simple = M.simplifyRatio([a, b]);
    if (!simple) return { error: "Enter two numbers of zero or more (not both zero)." };
    const cards = [
      { label: "As a fraction", value: `${simple[0]}/${simple[1]}`, hint: b ? `= ${f(a / b, 6)}` : undefined },
      { label: "As 1 : n", value: a ? `1 : ${f(b / a, 4)}` : "—" },
      { label: "As n : 1", value: b ? `${f(a / b, 4)} : 1` : "—" },
      { label: "Percentages", value: `${f((a / (a + b)) * 100, 2)}% : ${f((b / (a + b)) * 100, 2)}%` },
    ];
    const rows: [string, string][] = [];
    if (scale && a) rows.push([`${f(scale)} : ?`, `${f(scale)} : ${f((scale * b) / a, 4)}`]);
    if (total) rows.push([`${f(total)} shared ${simple[0]} : ${simple[1]}`, `${f((total * a) / (a + b), 2)} and ${f((total * b) / (a + b), 2)}`]);
    return { main: { label: "Simplest form", value: `${simple[0]} : ${simple[1]}`, copy: `${simple[0]}:${simple[1]}` }, cards, rows };
  },
});

const proportion = calc({
  defaults: { a: 3, b: 4, c: 15 },
  fields: [
    { type: "row", fields: [{ k: "a", label: "A", decimals: 6 }, { k: "b", label: "B", decimals: 6 }] },
    { k: "c", label: "C", decimals: 6 },
  ],
  presets: [
    { label: "3 : 4 = 15 : ?", value: { a: 3, b: 4, c: 15 } },
    { label: "Recipe: 2 cups for 4 people → 6 people", value: { a: 4, b: 2, c: 6 } },
    { label: "500 km on 40 L → 650 km", value: { a: 500, b: 40, c: 650 } },
  ],
  compute: ({ a, b, c }): Computed => {
    if (!a) return { error: "A can't be zero." };
    const x = (b * c) / a;
    const simple = M.simplifyRatio([Math.abs(a), Math.abs(b)]);
    return {
      main: { label: `${f(a)} : ${f(b)} = ${f(c)} : x`, value: `x = ${f(x, 6)}`, copy: String(M.clean(x)) },
      cards: [
        { label: "Ratio A : B simplified", value: simple ? `${simple[0]} : ${simple[1]}` : "—" },
        { label: "Multiplier from A to C", value: `× ${f(c / a, 6)}` },
      ],
      formula: (
        <>
          <p>A ÷ B = C ÷ x, so x = B × C ÷ A</p>
          <p className="mt-1 text-fg-muted">
            = {f(b)} × {f(c)} ÷ {f(a)} = <span className="text-fg">{f(x, 6)}</span>
          </p>
        </>
      ),
      note: <p>Cross-multiplying gives the same thing: A × x = B × C. This works whenever the two quantities grow together (direct proportion).</p>,
    };
  },
});

// ── Integers ─────────────────────────────────────────────────────────────

const big = (n: bigint) => n.toLocaleString("en-IN");
const sup = (k: number) => (k === 1 ? "" : String(k).replace(/\d/g, (d) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(d)]));

const prime = calc({
  defaults: { n: "97" },
  fields: [{ type: "text", k: "n", label: "Whole number", placeholder: "e.g. 1001", hint: "Up to 20 digits." }],
  presets: [
    { label: "97", value: { n: "97" } },
    { label: "1001", value: { n: "1001" } },
    { label: "2^61 − 1", value: { n: "2305843009213693951" } },
    { label: "561", value: { n: "561" } },
  ],
  compute: (s): Computed => {
    const n = M.parseBigInt(s.n);
    if (n === null) return { error: "Enter a whole number." };
    if (M.babs(n).toString().length > 20) return { error: "That's more than 20 digits. Try a smaller number." };
    if (n < 2n) return { main: { label: `${big(n)}`, value: "Not prime" }, note: <p>Prime numbers are whole numbers above 1 whose only divisors are 1 and themselves. 0 and 1 are neither prime nor composite.</p> };
    const p = M.isPrime(n);
    const factors = M.factorize(n);
    const divs = M.divisors(factors);
    return {
      main: { label: big(n), value: p ? "Prime" : "Not prime", hint: p ? "Its only divisors are 1 and itself." : `Divisible by ${big(factors[0][0])}.` },
      cards: [
        { label: "Prime factorisation", value: <span className="text-[17px]">{factors.map(([q, k]) => `${big(q)}${sup(k)}`).join(" × ")}</span>, copy: factors.map(([q, k]) => (k > 1 ? `${q}^${k}` : String(q))).join(" × ") },
        { label: "Number of divisors", value: big(factors.reduce((a, [, k]) => a * BigInt(k + 1), 1n)) },
        { label: "Previous prime", value: (() => { const x = M.prevPrime(n); return x ? big(x) : "None"; })() },
        { label: "Next prime", value: big(M.nextPrime(n)) },
      ],
      rows: divs && divs.length <= 200 ? [["Divisors", <span key="d" className="font-mono text-[12.5px]">{divs.map(big).join(", ")}</span>]] : [],
      note: <p>The prime test is Miller–Rabin with 12 fixed bases, which is exact (not probabilistic) for every number below 3.3 × 10²⁴. Factoring uses trial division and Pollard&apos;s rho.</p>,
    };
  },
});

const gcdLcm = calc({
  defaults: { data: "84, 36, 60" },
  fields: [{ type: "text", k: "data", label: "Two or more whole numbers", hint: listHint, mono: true }],
  compute: (s): Computed => {
    const nums = s.data
      .split(/[\s,;]+/)
      .filter(Boolean)
      .map((t) => M.parseBigInt(t));
    if (nums.some((x) => x === null)) return { error: "Use whole numbers only." };
    const xs = nums as bigint[];
    if (xs.length < 2) return { error: "Enter at least two whole numbers." };
    const g = xs.reduce((a, b) => M.gcd(a, b));
    const l = xs.reduce((a, b) => M.lcm(a, b));
    const steps = M.euclidSteps(xs[0], xs[1]);
    return {
      main: { label: "Greatest common divisor (GCD / HCF)", value: big(g), copy: g.toString() },
      cards: [
        { label: "Least common multiple (LCM)", value: big(l), copy: l.toString() },
        { label: "Coprime?", value: g === 1n ? "Yes" : "No", hint: g === 1n ? "They share no factor except 1." : `They share the factor ${big(g)}.` },
      ],
      rows: xs.map((x) => [big(x), M.factorize(x).map(([q, k]) => `${big(q)}${sup(k)}`).join(" × ") || "—"]),
      formula: steps.length ? (
        <>
          <p className="text-fg-muted">Euclid&apos;s algorithm for the first two numbers:</p>
          {steps.slice(0, 20).map((x, i) => (
            <p key={i}>
              {big(x.a)} = {big(x.q)} × {big(x.b)} + {big(x.r)}
            </p>
          ))}
          <p className="mt-1">LCM(a, b) = a × b ÷ GCD(a, b)</p>
        </>
      ) : undefined,
    };
  },
});

const factorialCalc = calc({
  defaults: { n: 20 },
  fields: [{ k: "n", label: "n", min: 0, decimals: 0, slider: { min: 0, max: 100, step: 1 }, hint: () => `Exact up to ${M.FACTORIAL_MAX.toLocaleString("en-IN")}!` }],
  compute: ({ n }): Computed => {
    if (!Number.isInteger(n) || n < 0) return { error: "Factorials are defined here for whole numbers 0 and up." };
    if (n > M.FACTORIAL_MAX) return { error: `Enter ${M.FACTORIAL_MAX.toLocaleString("en-IN")} or less.` };
    const v = M.factorial(n);
    const s = v.toString();
    let zeros = 0;
    for (let k = 5; k <= n; k *= 5) zeros += Math.floor(n / k);
    return {
      main: { label: `${n}!`, value: s.length <= 24 ? big(v) : `${s[0]}.${s.slice(1, 10)} × 10${String(s.length - 1).replace(/\d/g, (d) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(d)])}`, copy: s },
      cards: [
        { label: "Digits", value: s.length.toLocaleString("en-IN") },
        { label: "Trailing zeros", value: zeros.toLocaleString("en-IN") },
      ],
      below: (
        <Panel title="Every digit" actions={<CopyButton text={s} />}>
          <p className="max-h-[320px] overflow-y-auto break-all font-mono text-[13px] leading-relaxed text-fg">{s}</p>
        </Panel>
      ),
      formula: <p>n! = n × (n − 1) × … × 2 × 1, and 0! = 1</p>,
    };
  },
});

// ── Powers, logs, modulo ─────────────────────────────────────────────────

const exponent = calc({
  defaults: { mode: "power", x: 2, y: 10 },
  fields: [
    { type: "choice", k: "mode", label: "Work out", options: [{ value: "power", label: "Power xʸ" }, { value: "root", label: "Root ʸ√x" }] },
    { type: "row", fields: [{ k: "x", label: (s) => (s.mode === "power" ? "Base (x)" : "Number (x)"), decimals: 8 }, { k: "y", label: (s) => (s.mode === "power" ? "Exponent (y)" : "Root (y)"), decimals: 8 }] },
  ],
  compute: ({ mode, x, y }): Computed => {
    if (mode === "root") {
      if (!y) return { error: "The root can't be zero." };
      const odd = Number.isInteger(y) && Math.abs(y) % 2 === 1;
      if (x < 0 && !odd) return { error: "An even root of a negative number isn't a real number." };
      const r = x < 0 ? -Math.pow(-x, 1 / y) : Math.pow(x, 1 / y);
      return { main: { label: `${y === 2 ? "√" : `${f(y)}th root of `}${f(x)}`, value: f(r, 10), copy: String(M.clean(r, 15)) }, cards: [{ label: "Check", value: `${f(r, 10)}^${f(y)} = ${f(r ** y, 8)}` }], formula: <p>ʸ√x = x^(1/y) = {f(x)}^(1/{f(y)})</p> };
    }
    const r = Math.pow(x, y);
    const exact = Number.isInteger(x) && Number.isInteger(y) && y >= 0 && y * Math.log10(Math.abs(x) || 1) < 3000 ? (BigInt(x) ** BigInt(y)).toString() : null;
    return {
      main: { label: `${f(x)}^${f(y)}`, value: exact && exact.length <= 24 ? BigInt(exact).toLocaleString("en-IN") : f(r, 10), copy: exact ?? String(r) },
      cards: exact && exact.length > 24 ? [{ label: "Digits", value: exact.length.toLocaleString("en-IN") }] : [],
      below: exact && exact.length > 24 ? (
        <Panel title="Exact value" actions={<CopyButton text={exact} />}>
          <p className="max-h-[240px] overflow-y-auto break-all font-mono text-[13px] text-fg">{exact}</p>
        </Panel>
      ) : undefined,
      formula: <p>{Number.isInteger(y) && y > 0 && y <= 6 ? `${Array(y).fill(f(x)).join(" × ")} = ${f(r)}` : `xʸ = e^(y · ln x)`}</p>,
      note: <p>A negative exponent means one over the power (2⁻³ = 1/8); a fractional one is a root (8^(1/3) = 2).</p>,
    };
  },
});

const logarithm = calc({
  defaults: { x: 1000, base: 10 },
  fields: [{ type: "row", fields: [{ k: "x", label: "Number (x)", decimals: 10, min: 0 }, { k: "base", label: "Base (b)", decimals: 10, min: 0 }] }],
  presets: [
    { label: "log₁₀ 1000", value: { x: 1000, base: 10 } },
    { label: "log₂ 1024", value: { x: 1024, base: 2 } },
    { label: "ln 20 (base e)", value: { x: 20, base: Math.E } },
  ],
  compute: ({ x, base }): Computed => {
    if (!(x > 0)) return { error: "Logarithms are defined for numbers above 0." };
    if (!(base > 0) || base === 1) return { error: "The base must be above 0 and not 1." };
    const r = Math.log(x) / Math.log(base);
    return {
      main: { label: `log base ${f(base, 6)} of ${f(x)}`, value: f(r, 10), copy: String(M.clean(r, 15)) },
      cards: [
        { label: "ln x (base e)", value: f(Math.log(x), 10) },
        { label: "log₁₀ x", value: f(Math.log10(x), 10) },
        { label: "log₂ x", value: f(Math.log2(x), 10) },
        { label: "Check", value: `${f(base, 6)}^${f(r, 6)} = ${f(base ** r, 8)}` },
      ],
      formula: <p>log_b(x) = ln(x) ÷ ln(b) = {f(Math.log(x), 8)} ÷ {f(Math.log(base), 8)}</p>,
    };
  },
});

const moduloCalc = calc({
  defaults: { a: -7, n: 3 },
  fields: [{ type: "row", fields: [{ k: "a", label: "Dividend (a)", decimals: 8 }, { k: "n", label: "Divisor (n)", decimals: 8 }] }],
  compute: ({ a, n }): Computed => {
    if (!n) return { error: "The divisor can't be zero." };
    const m = M.modulo(a, n);
    return {
      main: { label: `${f(a)} mod ${f(n)}`, value: f(m.floored.r, 8), hint: "floored modulo (Python, Excel MOD, maths)", copy: String(m.floored.r) },
      cards: [
        { label: "Remainder (JavaScript, C, Java %)", value: f(m.truncated.r, 8), hint: `quotient ${m.truncated.q}` },
        { label: "Euclidean (never negative)", value: f(m.euclidean.r, 8), hint: `quotient ${m.euclidean.q}` },
      ],
      formula: (
        <>
          <p>floored: a − n × ⌊a ÷ n⌋ = {f(a)} − {f(n)} × {m.floored.q} = {f(m.floored.r)}</p>
          <p className="mt-1">truncated: a − n × trunc(a ÷ n) = {f(a)} − {f(n)} × {m.truncated.q} = {f(m.truncated.r)}</p>
        </>
      ),
      note: <p>With positive numbers all three agree. They differ when a or n is negative: that&apos;s why −7 % 3 is −1 in JavaScript but 2 in Python.</p>,
    };
  },
});

const quadraticSolver = calc({
  defaults: { a: 1, b: -3, c: 2 },
  fields: [{ type: "row", fields: [{ k: "a", label: "a (x²)", decimals: 8 }, { k: "b", label: "b (x)", decimals: 8 }] }, { k: "c", label: "c (constant)", decimals: 8 }],
  presets: [
    { label: "x² − 3x + 2", value: { a: 1, b: -3, c: 2 } },
    { label: "x² + 2x + 5", value: { a: 1, b: 2, c: 5 } },
    { label: "2x² − 8", value: { a: 2, b: 0, c: -8 } },
  ],
  compute: ({ a, b, c }): Computed => {
    const q = M.quadratic(a, b, c);
    const eq = `${f(a)}x² ${b < 0 ? "−" : "+"} ${f(Math.abs(b))}x ${c < 0 ? "−" : "+"} ${f(Math.abs(c))} = 0`;
    if (q.kind === "linear") return q.root === null ? { error: q.all ? "0 = 0: every x is a solution." : "No solution: the equation says a non-zero number equals 0." } : { main: { label: "a = 0, so it's linear", value: `x = ${f(q.root, 8)}` } };
    const intCoeffs = [a, b, c].every(Number.isInteger);
    const rad = q.disc >= 0 && intCoeffs ? M.simplifySqrt(q.disc) : null;
    const exact = rad && rad.inside !== 1 && rad.inside !== 0 ? `x = (${f(-b)} ± ${rad.outside === 1 ? "" : rad.outside}√${rad.inside}) ÷ ${f(2 * a)}` : null;
    return {
      main:
        q.kind === "real"
          ? { label: q.roots[0] === q.roots[1] ? "One repeated root" : "Two real roots", value: q.roots[0] === q.roots[1] ? `x = ${f(q.roots[0], 8)}` : `x = ${f(q.roots[0], 8)}, ${f(q.roots[1], 8)}`, hint: exact ?? undefined }
          : { label: "Two complex roots", value: `x = ${f(q.re, 8)} ± ${f(q.im, 8)}i` },
      cards: [
        { label: "Discriminant (b² − 4ac)", value: f(q.disc, 8), hint: q.disc > 0 ? "positive: two real roots" : q.disc === 0 ? "zero: one repeated root" : "negative: no real roots" },
        { label: "Vertex", value: `(${f(q.vertex[0], 6)}, ${f(q.vertex[1], 6)})`, hint: a > 0 ? "the lowest point" : "the highest point" },
      ],
      formula: (
        <>
          <p>{eq}</p>
          <p className="mt-1">x = (−b ± √(b² − 4ac)) ÷ 2a</p>
          <p className="mt-1 text-fg-muted">
            = ({f(-b)} ± √{f(q.disc)}) ÷ {f(2 * a)}
          </p>
        </>
      ),
    };
  },
});

// ── Fractions ────────────────────────────────────────────────────────────

const fraction = calc({
  defaults: { a: "1 1/2", op: "+", b: "3/4" },
  fields: [
    { type: "text", k: "a", label: "First fraction", placeholder: "3/4, 1 1/2 or 0.25", mono: true },
    { type: "choice", k: "op", label: "Operation", options: [{ value: "+", label: "+" }, { value: "-", label: "−" }, { value: "×", label: "×" }, { value: "÷", label: "÷" }] },
    { type: "text", k: "b", label: "Second fraction", placeholder: "3/4, 1 1/2 or 0.25", mono: true },
  ],
  compute: (s): Computed => {
    const a = M.parseFrac(s.a);
    const b = M.parseFrac(s.b);
    if (!a || !b) return { error: "Write fractions like 3/4, mixed numbers like 1 1/2, or decimals like 0.25." };
    if (s.op === "÷" && b.n === 0n) return { error: "You can't divide by zero." };
    const r = M.fracOp(a, s.op as M.FracOp, b);
    const show = (x: M.Frac) => (x.d === 1n ? String(x.n) : `${x.n}/${x.d}`);
    return {
      main: { label: `${M.mixed(a)} ${s.op} ${M.mixed(b)}`, value: show(r), copy: show(r) },
      cards: [
        { label: "Mixed number", value: M.mixed(r) },
        { label: "Decimal", value: M.fracDecimal(r), hint: M.fracDecimal(r).includes("(") ? "digits in brackets repeat forever" : undefined },
      ],
      formula: (
        <p>
          {s.op === "+" || s.op === "-"
            ? `${show(a)} ${s.op === "-" ? "−" : "+"} ${show(b)} = (${a.n}×${b.d} ${s.op === "-" ? "−" : "+"} ${b.n}×${a.d}) ÷ (${a.d}×${b.d}) = ${show(r)}`
            : s.op === "×"
              ? `${show(a)} × ${show(b)} = (${a.n}×${b.n}) ÷ (${a.d}×${b.d}) = ${show(r)}`
              : `${show(a)} ÷ ${show(b)} = ${show(a)} × ${b.d}/${b.n} = ${show(r)}`}
        </p>
      ),
      note: <p>Results are always in lowest terms: the numerator and denominator are divided by their greatest common divisor.</p>,
    };
  },
});

// ── Roman numerals and words ─────────────────────────────────────────────

const roman = calc({
  defaults: { input: "2026" },
  fields: [{ type: "text", k: "input", label: "A number (1–3999) or a Roman numeral", placeholder: "2026 or MMXXVI", mono: true }],
  presets: [
    { label: "2026", value: { input: "2026" } },
    { label: "MCMXCIV", value: { input: "MCMXCIV" } },
    { label: "3999", value: { input: "3999" } },
  ],
  compute: (s): Computed => {
    const t = s.input.trim();
    if (!t) return { error: "Type a number or a Roman numeral." };
    if (/^\d+$/.test(t.replace(/,/g, ""))) {
      const n = Number(t.replace(/,/g, ""));
      const r = M.toRoman(n);
      if (!r) return { error: "Standard Roman numerals go from 1 to 3999." };
      const parts = String(n).padStart(4, "0").split("").map((d, i) => [Number(d) * 10 ** (3 - i), M.toRoman(Number(d) * 10 ** (3 - i)) ?? ""] as const).filter(([v]) => v);
      return { main: { label: `${n} in Roman numerals`, value: r, copy: r }, formula: <p>{parts.map(([v, x]) => `${v} = ${x}`).join(" · ")}</p> };
    }
    const r = M.fromRoman(t);
    if ("error" in r) return { error: r.error };
    return { main: { label: `${t.toUpperCase()} as a number`, value: String(r.value), copy: String(r.value) } };
  },
});

const numberWords = calc({
  defaults: { n: "1234567.89", system: "international", and: false, style: "lower" },
  fields: [
    { type: "text", k: "n", label: "Number", mono: true, placeholder: "e.g. 1234567.89" },
    { type: "choice", k: "system", label: "Number system", options: [{ value: "international", label: "Million, billion" }, { value: "indian", label: "Lakh, crore" }] },
    { type: "choice", k: "style", label: "Letters", options: [{ value: "lower", label: "lower" }, { value: "title", label: "Title Case" }, { value: "upper", label: "UPPER" }] },
    { type: "toggle", k: "and", label: "British “and” (one hundred and five)" },
  ],
  compute: (s): Computed => {
    const w = M.numberToWords(s.n, s.system as M.WordSystem, s.and);
    if (!w) return { error: "Enter a number (up to 36 digits before the decimal point)." };
    const styled = (x: string) => (s.style === "upper" ? x.toUpperCase() : s.style === "title" ? M.capitalise(x) : x);
    const other = M.numberToWords(s.n, s.system === "indian" ? "international" : "indian", s.and)!;
    return {
      main: { label: "In words", value: <span className="text-[18px] leading-snug">{styled(w)}</span>, copy: styled(w) },
      cards: [{ label: s.system === "indian" ? "International system" : "Indian system", value: <span className="text-[15px] font-medium leading-snug">{styled(other)}</span>, copy: styled(other) }],
      note: <p>Indian numbering groups digits as 12,34,567 and names them lakh (1,00,000) and crore (1,00,00,000); the international system groups by thousands. Decimals are read digit by digit after “point”.</p>,
    };
  },
});

const amountWords = calc({
  defaults: { amount: "125050.50", cur: "INR", system: "auto" },
  fields: [
    { type: "text", k: "amount", label: "Amount", mono: true, placeholder: "e.g. 125050.50" },
    { type: "choice", k: "cur", label: "Currency", options: M.WORD_CURRENCIES.map((c) => ({ value: c.code, label: c.code })) },
    { type: "choice", k: "system", label: "Number system", options: [{ value: "auto", label: "Usual for currency" }, { value: "indian", label: "Lakh, crore" }, { value: "international", label: "Million" }] },
  ],
  presets: [
    { label: "₹1,25,050.50", value: { amount: "125050.50", cur: "INR" } },
    { label: "₹10 lakh", value: { amount: "1000000", cur: "INR" } },
    { label: "$2,499.99", value: { amount: "2499.99", cur: "USD" } },
  ],
  compute: (s): Computed => {
    const cur = M.WORD_CURRENCIES.find((c) => c.code === s.cur) ?? M.WORD_CURRENCIES[0];
    const w = M.amountInWords(s.amount, cur, s.system === "auto" ? cur.system : (s.system as M.WordSystem));
    if (!w) return { error: "Enter an amount like 125050.50 (no negative amounts)." };
    return {
      main: { label: "Amount in words", value: <span className="text-[18px] leading-snug">{w}</span>, copy: w },
      cards: [{ label: "In capitals (as banks prefer)", value: <span className="text-[14px] font-medium leading-snug">{w.toUpperCase()}</span>, copy: w.toUpperCase() }],
      note: <p>Amounts are rounded to two decimals. On a cheque, write the words close to the left edge and end with “Only” so nothing can be added.</p>,
    };
  },
});

// ── Scientific calculator ────────────────────────────────────────────────

const KEYS: (string | [string, string])[][] = [
  [["sin", "sin("], ["cos", "cos("], ["tan", "tan("], ["(", "("], [")", ")"], ["C", "clear"]],
  [["sin⁻¹", "asin("], ["cos⁻¹", "acos("], ["tan⁻¹", "atan("], ["xʸ", "^"], ["√", "√("], ["⌫", "back"]],
  [["ln", "ln("], ["log", "log("], ["n!", "!"], ["7", "7"], ["8", "8"], ["9", "9"]],
  [["π", "π"], ["e", "e"], ["%", "%"], ["4", "4"], ["5", "5"], ["6", "6"]],
  [["x²", "^2"], ["1/x", "1/("], ["÷", "÷"], ["1", "1"], ["2", "2"], ["3", "3"]],
  [["Ans", "ans"], ["×", "×"], ["−", "−"], ["0", "0"], [".", "."], ["+", "+"]],
];

function ScientificCalculator() {
  const [expr, setExpr] = useState("");
  const [angle, setAngle] = useState<Angle>("deg");
  const [ans, setAns] = useState(0);
  const [history, setHistory] = useState<{ e: string; r: string }[]>([]);
  const input = useRef<HTMLInputElement>(null);

  let preview = "";
  let error = "";
  if (expr.trim()) {
    try {
      const v = evaluate(expr, angle, ans);
      preview = Number.isNaN(v) ? "Undefined" : M.fmt(v, 10);
    } catch (e) {
      error = e instanceof ExprError ? e.message : "Can't work that out";
    }
  }

  const run = () => {
    if (!expr.trim()) return;
    try {
      const v = evaluate(expr, angle, ans);
      if (!Number.isNaN(v)) setAns(v);
      setHistory((h) => [{ e: expr, r: Number.isNaN(v) ? "Undefined" : M.fmt(v, 12) }, ...h].slice(0, 30));
      setExpr(Number.isNaN(v) ? "" : String(M.clean(v, 15)));
    } catch {
      /* the error is already shown under the input */
    }
  };

  const press = (k: string) => {
    if (k === "clear") setExpr("");
    else if (k === "back") setExpr((x) => x.slice(0, -1));
    else setExpr((x) => x + k);
    input.current?.focus();
  };

  useEffect(() => input.current?.focus(), []);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,320px)]">
      <Panel title="Calculator" actions={<div className="w-[180px]"><Segmented label="Angles" value={angle} onChange={setAngle} options={[{ value: "deg", label: "Deg" }, { value: "rad", label: "Rad" }]} /></div>}>
        <div className="rounded-xl bg-sunken px-4 py-3 ring-1 ring-line-strong focus-within:ring-2 focus-within:ring-brand-500">
          <input
            ref={input}
            value={expr}
            onChange={(e) => setExpr(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === "=") {
                e.preventDefault();
                run();
              } else if (e.key === "Escape") setExpr("");
            }}
            aria-label="Expression"
            spellCheck={false}
            autoComplete="off"
            inputMode="text"
            placeholder="e.g. 2sin(30) + √16"
            className="w-full bg-transparent text-right font-mono text-[22px] text-fg outline-none placeholder:text-fg-subtle"
          />
          <output aria-live="polite" className={cn("mt-1 block min-h-[2rem] text-right font-mono text-[26px] font-semibold tabular-nums", error ? "text-[14px] font-normal text-fg-subtle" : "text-fg")}>
            {error || (preview && `= ${preview}`)}
          </output>
        </div>
        <div className="mt-4 grid grid-cols-6 gap-1.5">
          {KEYS.flat().map((k) => {
            const [label, value] = typeof k === "string" ? [k, k] : k;
            const digit = /^[\d.]$/.test(label);
            return (
              <button
                key={label}
                type="button"
                onClick={() => press(value)}
                className={cn("h-11 rounded-lg text-[15px] font-medium ring-1 ring-inset ring-line-strong transition-colors hover:bg-raised", digit ? "bg-raised/60 text-fg" : "text-fg-muted", label === "C" && "text-rose-300")}
                aria-label={label === "⌫" ? "Delete last character" : undefined}
              >
                {label === "⌫" ? <Delete className="mx-auto h-4 w-4" aria-hidden="true" /> : label}
              </button>
            );
          })}
        </div>
        <button type="button" onClick={run} className="btn btn-primary mt-2 h-12 w-full text-[16px]">
          =
        </button>
        <p className="mt-3 text-[12.5px] leading-relaxed text-fg-subtle">
          Type with your keyboard too: Enter for =, Esc to clear. Functions: sin cos tan asin acos atan sinh cosh tanh, sqrt cbrt root(x, n), ln log log(x, base) log2, exp abs floor ceil round, nCr(n, r) nPr(n, r), min max mod(a, n), and n! for factorials.
        </p>
      </Panel>
      <Panel title="History" actions={history.length ? <button type="button" className="btn btn-ghost btn-sm" onClick={() => setHistory([])}>Clear</button> : undefined}>
        {history.length ? (
          <ol className="max-h-[480px] divide-y divide-line overflow-y-auto">
            {history.map((h, i) => (
              <li key={i}>
                <button type="button" onClick={() => setExpr(h.e)} className="w-full py-2 text-right hover:bg-raised/50">
                  <span className="block truncate font-mono text-[12.5px] text-fg-muted">{h.e}</span>
                  <span className="block font-mono text-[16px] text-fg tabular-nums">= {h.r}</span>
                </button>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-[13.5px] leading-relaxed text-fg-muted">Your calculations appear here. Tap one to use it again; Ans is always the last answer.</p>
        )}
      </Panel>
    </div>
  );
}

export default calcWidget({
  "statistics-calculator": statistics,
  "standard-deviation": standardDeviation,
  "percentile-calculator": percentileCalc,
  "percentage-calculator": percentage,
  "percentage-change": percentageChange,
  "ratio-calculator": ratio,
  "scientific-calculator": ScientificCalculator,
  "average-calculator": average,
  "weighted-average": weighted,
  "prime-checker": prime,
  "gcd-lcm": gcdLcm,
  "factorial-calculator": factorialCalc,
  "exponent-calculator": exponent,
  "logarithm-calculator": logarithm,
  "modulo-calculator": moduloCalc,
  "quadratic-solver": quadraticSolver,
  "fraction-calculator": fraction,
  "proportion-calculator": proportion,
  "roman-numerals": roman,
  "number-to-words": numberWords,
  "amount-in-words": amountWords,
});

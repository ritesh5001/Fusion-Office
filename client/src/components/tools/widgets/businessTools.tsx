"use client";

/** Business and marketing calculators: pricing, margins, ads and everyday money splits. */
import { money } from "@/lib/tools/engines/finance";
import { fmt } from "@/lib/tools/engines/math";
import { DataTable, Panel } from "../shells/parts";
import { calc, calcWidget, curPrefix, type Computed } from "./calcKit";

const pct = (n: number, d = 2) => (Number.isFinite(n) ? `${fmt(n, d)}%` : "—");
const m = (cur: string, d?: number) => (n: number) => money(n, cur, d);

// ── Pricing and margins ──────────────────────────────────────────────────

const margin = calc({
  defaults: { cur: "INR", cost: 600, price: 1000 },
  fields: [
    { type: "currency", k: "cur" },
    { type: "row", fields: [{ k: "cost", label: "Cost", prefix: curPrefix, min: 0, decimals: 2 }, { k: "price", label: "Selling price", prefix: curPrefix, min: 0, decimals: 2 }] },
  ],
  compute: (s): Computed => {
    if (!(s.price > 0)) return { error: "Enter a selling price above zero." };
    const profit = s.price - s.cost;
    const $ = m(s.cur, 2);
    return {
      main: { label: "Profit margin", value: pct((profit / s.price) * 100), hint: "profit as a share of the price" },
      cards: [
        { label: "Profit per item", value: $(profit) },
        { label: "Markup", value: s.cost ? pct((profit / s.cost) * 100) : "—", hint: "profit as a share of the cost" },
      ],
      formula: (
        <>
          <p>margin = (price − cost) ÷ price = {$(profit)} ÷ {$(s.price)} = {pct((profit / s.price) * 100)}</p>
          <p className="mt-1">markup = (price − cost) ÷ cost = {$(profit)} ÷ {$(s.cost)} = {s.cost ? pct((profit / s.cost) * 100) : "—"}</p>
        </>
      ),
      note: <p>Margin and markup describe the same profit from different sides. A 50% markup is only a 33.3% margin, which is why mixing them up can under-price a product.</p>,
    };
  },
});

const markup = calc({
  defaults: { cur: "INR", cost: 600, markup: 40, mode: "markup" },
  fields: [
    { type: "currency", k: "cur" },
    { k: "cost", label: "Cost", prefix: curPrefix, min: 0, decimals: 2, slider: false },
    { type: "choice", k: "mode", label: "Price from a target", options: [{ value: "markup", label: "Markup %" }, { value: "margin", label: "Margin %" }] },
    { k: "markup", label: (s) => (s.mode === "markup" ? "Markup" : "Margin"), suffix: "%", min: 0, slider: { min: 0, max: 200, step: 1 } },
  ],
  compute: (s): Computed => {
    if (s.mode === "margin" && s.markup >= 100) return { error: "A margin must be below 100%." };
    const price = s.mode === "markup" ? s.cost * (1 + s.markup / 100) : s.cost / (1 - s.markup / 100);
    const $ = m(s.cur, 2);
    const profit = price - s.cost;
    return {
      main: { label: "Selling price", value: $(price) },
      cards: [
        { label: "Profit per item", value: $(profit) },
        s.mode === "markup" ? { label: "That's a margin of", value: pct(price ? (profit / price) * 100 : NaN) } : { label: "That's a markup of", value: pct(s.cost ? (profit / s.cost) * 100 : NaN) },
      ],
      formula: s.mode === "markup" ? <p>price = cost × (1 + markup) = {$(s.cost)} × {fmt(1 + s.markup / 100, 4)} = {$(price)}</p> : <p>price = cost ÷ (1 − margin) = {$(s.cost)} ÷ {fmt(1 - s.markup / 100, 4)} = {$(price)}</p>,
    };
  },
});

const breakEven = calc({
  defaults: { cur: "INR", fixed: 200_000, price: 500, variable: 300 },
  fields: [
    { type: "currency", k: "cur" },
    { k: "fixed", label: "Fixed costs (rent, salaries…) for the period", prefix: curPrefix, min: 0, decimals: 0, slider: false },
    { type: "row", fields: [{ k: "price", label: "Price per unit", prefix: curPrefix, min: 0, decimals: 2 }, { k: "variable", label: "Variable cost per unit", prefix: curPrefix, min: 0, decimals: 2 }] },
  ],
  compute: (s): Computed => {
    const contrib = s.price - s.variable;
    if (contrib <= 0) return { error: "The price must be above the variable cost per unit, or you lose money on every sale." };
    const units = s.fixed / contrib;
    const $ = m(s.cur);
    return {
      main: { label: "Break-even point", value: `${fmt(Math.ceil(units), 0)} units`, hint: `${fmt(units, 2)} exactly` },
      cards: [
        { label: "Break-even revenue", value: $(Math.ceil(units) * s.price) },
        { label: "Contribution per unit", value: money(contrib, s.cur, 2), hint: `${pct((contrib / s.price) * 100, 1)} of the price` },
      ],
      rows: [0.5, 1, 1.5, 2].map((k) => [`${fmt(Math.round(units * k), 0)} units`, `${k === 1 ? "≈ " : ""}${$(Math.round(units * k) * contrib - s.fixed)} profit`]),
      formula: <p>units = fixed costs ÷ (price − variable cost) = {$(s.fixed)} ÷ {money(contrib, s.cur, 2)} = {fmt(units, 2)}</p>,
    };
  },
});

const revenue = calc({
  defaults: { cur: "INR", units: 1000, price: 499, growth: 5, months: 12 },
  fields: [
    { type: "currency", k: "cur" },
    { type: "row", fields: [{ k: "units", label: "Units sold this month", min: 0, decimals: 0 }, { k: "price", label: "Average price", prefix: curPrefix, min: 0, decimals: 2 }] },
    { k: "growth", label: "Monthly growth", suffix: "%", slider: { min: -20, max: 50, step: 0.5 } },
    { k: "months", label: "Project for", suffix: "months", min: 1, decimals: 0, slider: { min: 1, max: 36, step: 1 } },
  ],
  compute: (s): Computed => {
    const now = s.units * s.price;
    const months = Math.min(120, Math.max(1, Math.round(s.months)));
    const rows = Array.from({ length: months }, (_, i) => ({ month: i + 1, revenue: now * (1 + s.growth / 100) ** i }));
    const total = rows.reduce((a, r) => a + r.revenue, 0);
    const $ = m(s.cur);
    return {
      main: { label: "Revenue this month", value: $(now) },
      cards: [
        { label: `Total over ${months} months`, value: $(total) },
        { label: `Month ${months}`, value: $(rows[months - 1].revenue) },
        { label: "Yearly run rate now", value: $(now * 12) },
      ],
      below: (
        <Panel title="Month by month">
          <DataTable rows={rows} csvName="revenue-projection.csv" columns={[{ label: "Month", value: (r) => r.month }, { label: "Revenue", value: (r) => r.revenue.toFixed(2), render: (r) => $(r.revenue), align: "right" }]} />
        </Panel>
      ),
      formula: <p>revenue = units × price; month n = this month × (1 + growth)^(n − 1)</p>,
    };
  },
});

const commission = calc({
  defaults: { cur: "INR", sales: 500_000, rate: 5, base: 30_000 },
  fields: [
    { type: "currency", k: "cur" },
    { k: "sales", label: "Sales", prefix: curPrefix, min: 0, decimals: 2, slider: false },
    { k: "rate", label: "Commission rate", suffix: "%", min: 0, slider: { min: 0, max: 30, step: 0.25 } },
    { k: "base", label: "Base pay (optional)", prefix: curPrefix, min: 0, decimals: 0, slider: false },
  ],
  compute: (s): Computed => {
    const c = (s.sales * s.rate) / 100;
    const $ = m(s.cur, 2);
    return {
      main: { label: "Commission", value: $(c) },
      cards: [{ label: "Total earnings", value: $(c + s.base), hint: s.base ? `${$(s.base)} base + commission` : undefined }],
      formula: <p>commission = sales × rate = {$(s.sales)} × {fmt(s.rate)}% = {$(c)}</p>,
    };
  },
});

// ── Ads and conversion ───────────────────────────────────────────────────

const roas = calc({
  defaults: { cur: "INR", revenue: 250_000, spend: 50_000, margin: 0 },
  fields: [
    { type: "currency", k: "cur" },
    { type: "row", fields: [{ k: "revenue", label: "Revenue from ads", prefix: curPrefix, min: 0, decimals: 0 }, { k: "spend", label: "Ad spend", prefix: curPrefix, min: 0, decimals: 0 }] },
    { k: "margin", label: "Gross margin (optional)", suffix: "%", min: 0, slider: { min: 0, max: 100, step: 1 }, hint: () => "To see whether the ads actually make a profit." },
  ],
  compute: (s): Computed => {
    if (!(s.spend > 0)) return { error: "Enter the ad spend." };
    const r = s.revenue / s.spend;
    const $ = m(s.cur);
    return {
      main: { label: "ROAS", value: `${fmt(r, 2)}×`, hint: `${pct(r * 100, 0)} · ${$(r)} back for every ${$(1)}` },
      cards: s.margin
        ? [
            { label: "Break-even ROAS", value: `${fmt(100 / s.margin, 2)}×`, hint: `at a ${fmt(s.margin)}% margin` },
            { label: "Profit after ad spend", value: $((s.revenue * s.margin) / 100 - s.spend) },
          ]
        : [],
      formula: <p>ROAS = revenue ÷ ad spend = {$(s.revenue)} ÷ {$(s.spend)} = {fmt(r, 2)}</p>,
      note: <p>ROAS counts revenue, not profit. With a 40% margin you need a ROAS above 2.5× just to cover the ad spend.</p>,
    };
  },
});

const conversion = calc({
  defaults: { visitors: 12_000, conversions: 360 },
  fields: [{ type: "row", fields: [{ k: "visitors", label: "Visitors (or clicks)", min: 0, decimals: 0 }, { k: "conversions", label: "Conversions", min: 0, decimals: 0 }] }],
  compute: (s): Computed => {
    if (!(s.visitors > 0)) return { error: "Enter the number of visitors." };
    const r = (s.conversions / s.visitors) * 100;
    return {
      main: { label: "Conversion rate", value: pct(r, 2) },
      cards: [
        { label: "Visitors per conversion", value: s.conversions ? fmt(s.visitors / s.conversions, 1) : "—" },
        { label: "Conversions at +1 point", value: fmt(Math.round((s.visitors * (r + 1)) / 100), 0), hint: `if the rate rose to ${pct(r + 1, 2)}` },
      ],
      formula: <p>rate = conversions ÷ visitors × 100 = {fmt(s.conversions)} ÷ {fmt(s.visitors)} × 100</p>,
    };
  },
});

const ctr = calc({
  defaults: { impressions: 50_000, clicks: 1_250 },
  fields: [{ type: "row", fields: [{ k: "impressions", label: "Impressions", min: 0, decimals: 0 }, { k: "clicks", label: "Clicks", min: 0, decimals: 0 }] }],
  compute: (s): Computed => {
    if (!(s.impressions > 0)) return { error: "Enter the number of impressions." };
    const r = (s.clicks / s.impressions) * 100;
    return {
      main: { label: "Click-through rate", value: pct(r, 2) },
      cards: [{ label: "Impressions per click", value: s.clicks ? fmt(s.impressions / s.clicks, 1) : "—" }],
      formula: <p>CTR = clicks ÷ impressions × 100 = {fmt(s.clicks)} ÷ {fmt(s.impressions)} × 100</p>,
      note: <p>Typical CTRs vary widely: search ads often get 2–6%, display ads well under 1%. Compare with your own past campaigns first.</p>,
    };
  },
});

const cpm = calc({
  defaults: { cur: "INR", mode: "cpm", cost: 20_000, impressions: 400_000, rate: 50 },
  fields: [
    { type: "currency", k: "cur" },
    { type: "choice", k: "mode", label: "Work out", options: [{ value: "cpm", label: "CPM" }, { value: "cost", label: "Cost" }, { value: "impressions", label: "Impressions" }] },
    { k: "cost", label: "Total cost", prefix: curPrefix, min: 0, decimals: 2, slider: false, show: (s) => s.mode !== "cost" },
    { k: "impressions", label: "Impressions", min: 0, decimals: 0, slider: false, show: (s) => s.mode !== "impressions" },
    { k: "rate", label: "CPM (cost per 1,000)", prefix: curPrefix, min: 0, decimals: 2, slider: false, show: (s) => s.mode !== "cpm" },
  ],
  compute: (s): Computed => {
    const $ = m(s.cur, 2);
    if (s.mode === "cpm") return s.impressions ? { main: { label: "CPM", value: $((s.cost / s.impressions) * 1000) }, formula: <p>CPM = cost ÷ impressions × 1,000</p> } : { error: "Enter impressions." };
    if (s.mode === "cost") return { main: { label: "Total cost", value: $((s.rate * s.impressions) / 1000) }, formula: <p>cost = CPM × impressions ÷ 1,000</p> };
    return s.rate ? { main: { label: "Impressions", value: fmt(Math.round((s.cost / s.rate) * 1000), 0) }, formula: <p>impressions = cost ÷ CPM × 1,000</p> } : { error: "Enter the CPM." };
  },
});

const cpc = calc({
  defaults: { cur: "INR", cost: 20_000, clicks: 1_600, conversions: 0 },
  fields: [
    { type: "currency", k: "cur" },
    { type: "row", fields: [{ k: "cost", label: "Total ad cost", prefix: curPrefix, min: 0, decimals: 2 }, { k: "clicks", label: "Clicks", min: 0, decimals: 0 }] },
    { k: "conversions", label: "Conversions (optional)", min: 0, decimals: 0, slider: false },
  ],
  compute: (s): Computed => {
    if (!(s.clicks > 0)) return { error: "Enter the number of clicks." };
    const $ = m(s.cur, 2);
    return {
      main: { label: "Cost per click", value: $(s.cost / s.clicks) },
      cards: s.conversions ? [{ label: "Cost per conversion (CPA)", value: $(s.cost / s.conversions) }, { label: "Click-to-conversion rate", value: pct((s.conversions / s.clicks) * 100) }] : [],
      formula: <p>CPC = cost ÷ clicks = {$(s.cost)} ÷ {fmt(s.clicks)}</p>,
    };
  },
});

// ── Everyday money ───────────────────────────────────────────────────────

const discount = calc({
  defaults: { cur: "INR", price: 2_499, off: 30, extra: 10, tax: 0 },
  fields: [
    { type: "currency", k: "cur" },
    { k: "price", label: "Original price", prefix: curPrefix, min: 0, decimals: 2, slider: false },
    { k: "off", label: "Discount", suffix: "%", min: 0, slider: { min: 0, max: 90, step: 1 } },
    { k: "extra", label: "Extra discount on top (optional)", suffix: "%", min: 0, slider: { min: 0, max: 50, step: 1 }, hint: () => "Like “extra 10% off sale prices”." },
    { k: "tax", label: "Tax added at checkout (optional)", suffix: "%", min: 0, slider: false },
  ],
  compute: (s): Computed => {
    const after1 = s.price * (1 - s.off / 100);
    const after2 = after1 * (1 - s.extra / 100);
    const final = after2 * (1 + s.tax / 100);
    const total = (1 - after2 / (s.price || 1)) * 100;
    const $ = m(s.cur, 2);
    return {
      main: { label: "You pay", value: $(final), hint: s.tax ? `including ${fmt(s.tax)}% tax` : undefined },
      cards: [
        { label: "You save", value: $(s.price - after2) },
        { label: "Total discount", value: pct(total), hint: s.extra ? `not ${fmt(s.off + s.extra)}%: the extra comes off the sale price` : undefined },
      ],
      formula: <p>{$(s.price)} × (1 − {fmt(s.off)}%){s.extra ? ` × (1 − ${fmt(s.extra)}%)` : ""}{s.tax ? ` × (1 + ${fmt(s.tax)}%)` : ""} = {$(final)}</p>,
    };
  },
});

const tip = calc({
  defaults: { cur: "INR", bill: 2_400, tip: 10, people: 1, roundUp: false },
  fields: [
    { type: "currency", k: "cur" },
    { k: "bill", label: "Bill", prefix: curPrefix, min: 0, decimals: 2, slider: false },
    { k: "tip", label: "Tip", suffix: "%", min: 0, slider: { min: 0, max: 30, step: 1 } },
    { k: "people", label: "People", min: 1, decimals: 0, slider: { min: 1, max: 20, step: 1 } },
    { type: "toggle", k: "roundUp", label: "Round each share up to a whole amount" },
  ],
  presets: [
    { label: "10%", value: { tip: 10 } },
    { label: "15%", value: { tip: 15 } },
    { label: "18%", value: { tip: 18 } },
    { label: "20%", value: { tip: 20 } },
  ],
  compute: (s): Computed => {
    const people = Math.max(1, Math.round(s.people));
    const tipAmt = (s.bill * s.tip) / 100;
    let each = (s.bill + tipAmt) / people;
    if (s.roundUp) each = Math.ceil(each);
    const $ = m(s.cur, 2);
    return {
      main: { label: people > 1 ? "Each person pays" : "Total to pay", value: $(each) },
      cards: [
        { label: "Tip", value: $(tipAmt), hint: people > 1 ? `${$(tipAmt / people)} each` : undefined },
        { label: "Total", value: $(s.roundUp ? each * people : s.bill + tipAmt) },
      ],
      note: <p>In India, restaurants can&apos;t add a service charge to the bill by default (CCPA guidelines, 2022): a tip is up to you.</p>,
    };
  },
});

const splitBill = calc({
  defaults: { cur: "INR", bill: 3_600, tax: 5, service: 0, tip: 0, people: 4 },
  fields: [
    { type: "currency", k: "cur" },
    { k: "bill", label: "Bill before tax", prefix: curPrefix, min: 0, decimals: 2, slider: false },
    { type: "row", fields: [{ k: "tax", label: "Tax", suffix: "%", min: 0, decimals: 2 }, { k: "service", label: "Service charge", suffix: "%", min: 0, decimals: 2 }] },
    { k: "tip", label: "Tip", suffix: "%", min: 0, slider: { min: 0, max: 25, step: 1 } },
    { k: "people", label: "Split between", suffix: "people", min: 1, decimals: 0, slider: { min: 1, max: 20, step: 1 } },
  ],
  compute: (s): Computed => {
    const people = Math.max(1, Math.round(s.people));
    const tax = (s.bill * s.tax) / 100;
    const service = (s.bill * s.service) / 100;
    const tipAmt = (s.bill * s.tip) / 100;
    const total = s.bill + tax + service + tipAmt;
    const each = total / people;
    // Shares in whole paise/cents that add up exactly.
    const cents = Math.round(total * 100);
    const base = Math.floor(cents / people);
    const extra = cents - base * people;
    const $ = m(s.cur, 2);
    return {
      main: { label: "Each person pays", value: $(each) },
      cards: [
        { label: "Total", value: $(total) },
        { label: "Tax + service + tip", value: $(tax + service + tipAmt) },
      ],
      rows: extra ? [[`To make it add up exactly`, `${extra} ${extra === 1 ? "person pays" : "people pay"} ${$((base + 1) / 100)}, the rest ${$(base / 100)}`]] : [],
    };
  },
});

const unitPrice = calc({
  defaults: { cur: "INR", unit: "g", p1: 120, q1: 500, p2: 210, q2: 1000, p3: 0, q3: 0 },
  fields: [
    { type: "currency", k: "cur" },
    { type: "choice", k: "unit", label: "Measured in", options: [{ value: "g", label: "Grams" }, { value: "ml", label: "ml" }, { value: "piece", label: "Pieces" }] },
    { type: "row", fields: [{ k: "p1", label: "Pack A price", prefix: curPrefix, min: 0, decimals: 2 }, { k: "q1", label: "Pack A size", suffix: (s) => s.unit, min: 0, decimals: 2 }] },
    { type: "row", fields: [{ k: "p2", label: "Pack B price", prefix: curPrefix, min: 0, decimals: 2 }, { k: "q2", label: "Pack B size", suffix: (s) => s.unit, min: 0, decimals: 2 }] },
    { type: "row", fields: [{ k: "p3", label: "Pack C price (optional)", prefix: curPrefix, min: 0, decimals: 2 }, { k: "q3", label: "Pack C size", suffix: (s) => s.unit, min: 0, decimals: 2 }] },
  ],
  compute: (s): Computed => {
    const per = s.unit === "piece" ? 1 : s.unit === "g" ? 100 : 100;
    const label = s.unit === "piece" ? "per piece" : `per 100 ${s.unit}`;
    const packs = [
      { name: "A", p: s.p1, q: s.q1 },
      { name: "B", p: s.p2, q: s.q2 },
      { name: "C", p: s.p3, q: s.q3 },
    ]
      .filter((x) => x.p > 0 && x.q > 0)
      .map((x) => ({ ...x, unit: (x.p / x.q) * per }));
    if (packs.length < 2) return { error: "Enter the price and size of at least two packs." };
    const best = packs.reduce((a, b) => (b.unit < a.unit ? b : a));
    const worst = packs.reduce((a, b) => (b.unit > a.unit ? b : a));
    const $ = m(s.cur, 2);
    return {
      main: { label: "Better value", value: `Pack ${best.name}`, hint: `${$(best.unit)} ${label}` },
      cards: packs.map((x) => ({ label: `Pack ${x.name}`, value: `${$(x.unit)} ${label}`, hint: x === best ? "cheapest" : `${pct(((x.unit - best.unit) / best.unit) * 100, 1)} more than ${best.name}` })),
      rows: worst !== best ? [["Saving with the better pack", `${pct(((worst.unit - best.unit) / worst.unit) * 100, 1)} on the same amount`]] : [],
      note: <p>In India, packaged goods must show a unit sale price (per kg, litre or piece) next to the MRP, which makes this comparison easier in shops.</p>,
    };
  },
});

export default calcWidget({
  "profit-margin": margin,
  "markup-calculator": markup,
  "break-even-calculator": breakEven,
  "revenue-calculator": revenue,
  "commission-calculator": commission,
  "roas-calculator": roas,
  "conversion-rate": conversion,
  "ctr-calculator": ctr,
  "cpm-calculator": cpm,
  "cpc-calculator": cpc,
  "discount-calculator": discount,
  "tip-calculator": tip,
  "split-bill": splitBill,
  "unit-price": unitPrice,
});

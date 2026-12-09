"use client";

/** Indian tax calculators (lib/tools/engines/tax.ts): income tax, HRA, gratuity, TDS and GST. */
import { inLakhCrore, rupees } from "@/lib/tools/engines/finance";
import { fmt } from "@/lib/tools/engines/math";
import * as T from "@/lib/tools/engines/tax";
import { DataTable, Panel } from "../shells/parts";
import { calc, calcWidget, type Computed } from "./calcKit";
import { cn } from "@/lib/cn";

const lakh = (n: number) => (n >= 1e5 ? `₹${inLakhCrore(n)}` : undefined);
const YEAR = `Tax year ${T.TAX_YEAR} (FY ${T.TAX_YEAR})`;

// ── Income tax ───────────────────────────────────────────────────────────

const AGE_OPTIONS = [
  { value: "below-60", label: "Below 60" },
  { value: "60-79", label: "60 to 79" },
  { value: "80+", label: "80 or older" },
];

function RegimeColumn({ title, r, best }: { title: string; r: T.TaxResult; best: boolean }) {
  return (
    <div className={cn("rounded-xl border px-4 py-3", best ? "border-accent/40 bg-accent/[0.06]" : "border-line bg-sunken")}>
      <p className="flex items-center justify-between text-[12.5px] font-medium text-fg-muted">
        {title}
        {best && <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-semibold text-accent">Lower tax</span>}
      </p>
      <p className="mt-0.5 font-display text-[24px] font-bold tabular-nums tracking-[-0.02em] text-fg">{rupees(r.total)}</p>
      <p className="text-[12px] text-fg-subtle">
        {rupees(r.monthlyTds)} a month · {fmt(r.effectiveRate, 2)}% of income
      </p>
    </div>
  );
}

function Breakdown({ r, regime }: { r: T.TaxResult; regime: T.Regime }) {
  const rows: [string, number, string?][] = [
    ["Gross income", r.grossIncome],
    ["Standard deduction", -r.standardDeduction],
    ...(r.deductions ? ([[regime === "old" ? "Deductions and exemptions" : "Employer's NPS (80CCD(2))", -r.deductions]] as [string, number][]) : []),
    ["Taxable income", r.taxableIncome, "strong"],
    ...r.lines.map((l) => [`${rupees(l.from)} – ${Number.isFinite(l.to) ? rupees(l.to) : "above"} at ${l.rate}%`, l.tax, "slab"] as [string, number, string]),
    ["Tax on slabs", r.slabTax, "strong"],
    ...(r.rebate ? ([["Rebate (taxable income up to " + rupees(T.REBATE[regime].limit) + ")", -r.rebate]] as [string, number][]) : []),
    ...(r.rebateRelief ? ([["Marginal relief above " + rupees(T.REBATE[regime].limit), -r.rebateRelief]] as [string, number][]) : []),
    ...(r.surchargeRate ? ([[`Surcharge ${r.surchargeRate}%${r.surchargeRelief ? " (after marginal relief)" : ""}`, r.surcharge]] as [string, number][]) : []),
    ["Health and education cess 4%", r.cess],
    ["Total tax", r.total, "strong"],
  ];
  return (
    <table className="w-full text-[13.5px] tabular-nums">
      <tbody className="divide-y divide-line">
        {rows.map(([k, v, kind], i) => (
          <tr key={i} className={cn(kind === "strong" && "font-semibold text-fg", kind === "slab" && "text-fg-muted")}>
            <td className={cn("py-1.5 pr-3", kind === "slab" && "pl-4 text-[12.5px]")}>{k}</td>
            <td className="py-1.5 text-right">{v < 0 ? `− ${rupees(-v)}` : rupees(v)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const incomeTax = calc({
  defaults: { regime: "new", age: "below-60", salary: 1_500_000, otherIncome: 0, employerNps: 0, c80: 150_000, d80: 25_000, nps: 0, homeLoan: 0, hra: 0, otherDed: 0 },
  fields: [
    { type: "choice", k: "regime", label: "Show the details for", options: [{ value: "new", label: "New regime" }, { value: "old", label: "Old regime" }] },
    { type: "choice", k: "age", label: "Your age", options: AGE_OPTIONS },
    { k: "salary", label: "Salary or pension for the year", prefix: "₹", min: 0, decimals: 0, slider: { min: 0, max: 5_000_000, step: 25_000 }, hint: (s) => lakh(s.salary) },
    { k: "otherIncome", label: "Other income (interest, rent, freelance)", prefix: "₹", min: 0, decimals: 0, slider: false, hint: () => "Rent after its 30% standard deduction; business profit after expenses." },
    { k: "employerNps", label: "Employer's NPS contribution", prefix: "₹", min: 0, decimals: 0, slider: false, hint: () => "Deductible in both regimes (up to 14% of basic in the new one)." },
    {
      type: "custom",
      render: () => <p className="border-t border-line pt-4 text-[13px] font-semibold text-fg">Old regime deductions</p>,
    },
    { k: "c80", label: "80C: PPF, EPF, ELSS, life insurance, tuition", prefix: "₹", min: 0, decimals: 0, slider: { min: 0, max: 150_000, step: 5_000 }, hint: (s) => (s.c80 > 150_000 ? "Capped at ₹1.5 lakh." : undefined) },
    { type: "row", fields: [{ k: "d80", label: "80D: health insurance", prefix: "₹", min: 0, decimals: 0, slider: false }, { k: "nps", label: "80CCD(1B): own NPS", prefix: "₹", min: 0, decimals: 0, slider: false, hint: (s) => (s.nps > 50_000 ? "Capped at ₹50,000." : undefined) }] },
    { type: "row", fields: [{ k: "homeLoan", label: "Home loan interest (own home)", prefix: "₹", min: 0, decimals: 0, slider: false, hint: (s) => (s.homeLoan > 200_000 ? "Capped at ₹2 lakh for a home you live in." : undefined) }, { k: "hra", label: "HRA exemption", prefix: "₹", min: 0, decimals: 0, slider: false, hint: () => "Use the HRA calculator to work it out." }] },
    { k: "otherDed", label: "Other deductions (80E, 80G, 80TTA…)", prefix: "₹", min: 0, decimals: 0, slider: false },
  ],
  compute: (s): Computed => {
    const input = (regime: T.Regime): T.TaxInput => ({ regime, age: s.age as T.AgeBand, salary: s.salary, otherIncome: s.otherIncome, deductions80C: s.c80, deductions80D: s.d80, nps80ccd1b: s.nps, homeLoanInterest: s.homeLoan, hraExemption: s.hra, otherDeductions: s.otherDed, employerNps: s.employerNps });
    const n = T.incomeTax(input("new"));
    const o = T.incomeTax(input("old"));
    const r = s.regime === "old" ? o : n;
    const saving = Math.abs(n.total - o.total);
    const better = n.total <= o.total ? "new" : "old";
    return {
      extra: (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <RegimeColumn title="New regime" r={n} best={better === "new" && saving > 0} />
            <RegimeColumn title="Old regime" r={o} best={better === "old" && saving > 0} />
          </div>
          <p className="text-[13.5px] text-fg-muted">
            {saving === 0 ? "Both regimes give the same tax." : <>The <span className="font-semibold text-fg">{better} regime</span> saves you <span className="font-semibold text-fg">{rupees(saving)}</span> a year.</>}
          </p>
          <p className="text-[12px] text-fg-subtle">{YEAR}. Includes 4% cess.</p>
        </div>
      ),
      below: (
        <>
          <Panel title={`How the ${s.regime} regime tax is worked out`}>
            <Breakdown r={r} regime={s.regime as T.Regime} />
          </Panel>
          <Panel title={`Slab rates, ${YEAR}`}>
            <div className="grid gap-6 sm:grid-cols-2">
              <DataTable
                caption="New regime slabs"
                rows={[["Up to ₹4 lakh", "Nil"], ["₹4–8 lakh", "5%"], ["₹8–12 lakh", "10%"], ["₹12–16 lakh", "15%"], ["₹16–20 lakh", "20%"], ["₹20–24 lakh", "25%"], ["Above ₹24 lakh", "30%"]]}
                columns={[{ label: "New regime income", value: (x) => x[0] }, { label: "Rate", value: (x) => x[1], align: "right" }]}
              />
              <DataTable
                caption="Old regime slabs"
                rows={[["Up to ₹2.5 lakh (₹3 lakh at 60+, ₹5 lakh at 80+)", "Nil"], ["₹2.5–5 lakh", "5%"], ["₹5–10 lakh", "20%"], ["Above ₹10 lakh", "30%"]]}
                columns={[{ label: "Old regime income", value: (x) => x[0] }, { label: "Rate", value: (x) => x[1], align: "right" }]}
              />
            </div>
          </Panel>
        </>
      ),
      note: (
        <>
          <p>The new regime is the default: standard deduction ₹75,000, and no tax if taxable income is up to ₹12 lakh (so up to ₹12.75 lakh of salary), with marginal relief just above. The old regime keeps deductions like 80C, 80D, HRA and home loan interest, with a ₹50,000 standard deduction and no tax up to ₹5 lakh of taxable income.</p>
          <p>Surcharge applies above ₹50 lakh (10%), ₹1 crore (15%) and ₹2 crore (25%; 37% above ₹5 crore in the old regime only). Capital gains, lottery winnings and other special-rate income aren&apos;t covered here, and the rebate doesn&apos;t apply to them.</p>
          <p>The Income-tax Act, 2025 replaces the 1961 Act from April 2026 and renumbers sections, but the familiar names (80C, 87A) are used here. This is an estimate: check your Form 16 or a tax professional before filing.</p>
        </>
      ),
    };
  },
});

// ── HRA ──────────────────────────────────────────────────────────────────

const CITY_OPTIONS = [...T.HRA_CITIES_50.map((c) => ({ value: c, label: c })), { value: "Other", label: "Any other city" }];

const hra = calc({
  defaults: { basic: 50_000, hra: 20_000, rent: 25_000, city: "Bengaluru", year: "2026-27" },
  fields: [
    { k: "basic", label: "Monthly basic salary + DA", prefix: "₹", min: 0, decimals: 0, slider: { min: 5_000, max: 300_000, step: 1_000 } },
    { k: "hra", label: "Monthly HRA received", prefix: "₹", min: 0, decimals: 0, slider: false },
    { k: "rent", label: "Monthly rent paid", prefix: "₹", min: 0, decimals: 0, slider: false },
    { type: "choice", k: "city", label: "City you live in", options: CITY_OPTIONS },
    { type: "choice", k: "year", label: "Tax year", options: [{ value: "2026-27", label: "2026-27 onward" }, { value: "2025-26", label: "2025-26" }] },
  ],
  compute: (s): Computed => {
    const r = T.hraExemption({ salary: s.basic * 12, hra: s.hra * 12, rent: s.rent * 12, city: s.city, year: s.year as "2026-27" | "2025-26" });
    const least = Math.min(r.actual, r.rentOverTenPct, r.pctOfSalary);
    const mark = (v: number) => (v === least ? " ← the smallest" : "");
    return {
      main: { label: "Tax-free HRA a year", value: rupees(r.exempt), hint: `${rupees(r.exempt / 12)} a month` },
      cards: [
        { label: "Taxable HRA a year", value: rupees(r.taxable) },
        { label: "Limit used for your city", value: `${r.pct}% of basic + DA` },
      ],
      rows: [
        [`Actual HRA received`, `${rupees(r.actual)}${mark(r.actual)}`],
        [`Rent − 10% of basic + DA`, `${rupees(r.rentOverTenPct)}${mark(r.rentOverTenPct)}`],
        [`${r.pct}% of basic + DA`, `${rupees(r.pctOfSalary)}${mark(r.pctOfSalary)}`],
      ],
      note: (
        <>
          <p>The exemption is the smallest of the three figures. It&apos;s only available in the old tax regime; the new regime doesn&apos;t allow it.</p>
          <p>From tax year 2026-27 the 50% limit covers Mumbai, Delhi, Kolkata, Chennai, Bengaluru, Hyderabad, Pune and Ahmedabad (Income-tax Rules, 2026); for 2025-26 only the first four. Rent above ₹1 lakh a year needs the landlord&apos;s PAN.</p>
        </>
      ),
    };
  },
});

// ── Gratuity ─────────────────────────────────────────────────────────────

const gratuityCalc = calc({
  defaults: { basicDa: 60_000, totalPay: 0, years: 8, months: 7, covered: true, fixedTerm: false },
  fields: [
    { k: "basicDa", label: "Last monthly basic + DA", prefix: "₹", min: 0, decimals: 0, slider: { min: 5_000, max: 400_000, step: 1_000 } },
    { type: "row", fields: [{ k: "years", label: "Years of service", min: 0, decimals: 0 }, { k: "months", label: "and months", min: 0, decimals: 0 }] },
    { type: "toggle", k: "covered", label: "Employer is covered by the gratuity law", hint: "Most employers with 10 or more staff are." },
    { type: "toggle", k: "fixedTerm", label: "Fixed-term employee", hint: "Eligible after 1 year instead of 5.", show: (s) => s.covered },
    { k: "totalPay", label: "Total monthly pay (optional)", prefix: "₹", min: 0, decimals: 0, slider: false, show: (s) => s.covered, hint: () => "If allowances are more than half your pay, the excess counts as wages for gratuity." },
  ],
  compute: (s): Computed => {
    const months = Math.min(11, Math.max(0, Math.round(s.months)));
    const g = T.gratuity({ basicDa: s.basicDa, totalPay: s.totalPay, years: Math.max(0, Math.round(s.years)), months, covered: s.covered, fixedTerm: s.fixedTerm && s.covered });
    if (!g.eligible) return { error: `Gratuity is payable after ${s.fixedTerm && s.covered ? "1 year" : "5 years"} of continuous service (or earlier on death or disability).` };
    return {
      main: { label: "Gratuity", value: rupees(g.amount), hint: lakh(g.amount) },
      cards: [
        { label: "Tax-free", value: rupees(g.taxFree), hint: "up to ₹20 lakh in a lifetime" },
        { label: "Taxable", value: rupees(g.taxable) },
        { label: "Wages used", value: rupees(g.wages), hint: g.wages > s.basicDa ? "raised under the 50% wage rule" : "basic + DA" },
        { label: "Years counted", value: String(g.years), hint: s.covered && months > 6 ? "a part year over 6 months counts as a full year" : undefined },
      ],
      formula: (
        <p>
          {s.covered ? "15 × wages × years ÷ 26" : "15 × average salary × years ÷ 30"} = 15 × {rupees(g.wages)} × {g.years} ÷ {s.covered ? 26 : 30} = <span className="text-fg">{rupees(g.amount)}</span>
        </p>
      ),
      note: (
        <>
          <p>Covered employers follow the Code on Social Security, 2020, in force since 21 November 2025: 15 days&apos; wages for each year, with a month taken as 26 working days. Fixed-term employees qualify after one year.</p>
          <p>Government employees&apos; gratuity is fully tax-free. Your employer may pay more than this under its own scheme.</p>
        </>
      ),
    };
  },
});

// ── TDS ──────────────────────────────────────────────────────────────────

const tds = calc({
  defaults: { section: "professional", amount: 100_000, other: false, noPan: false, senior: false },
  fields: [
    { type: "choice", k: "section", label: "Payment type", select: true, options: T.TDS_SECTIONS.map((x) => ({ value: x.id, label: `${x.label} (${x.old})` })) },
    { k: "amount", label: "Amount (for the year, month or bill, as the limit says)", prefix: "₹", min: 0, decimals: 0, slider: false, hint: (s) => `Limit: ${T.TDS_SECTIONS.find((x) => x.id === s.section)?.threshold}` },
    { type: "toggle", k: "other", label: "Payee is a company or firm", show: (s) => T.TDS_SECTIONS.find((x) => x.id === s.section)?.rateOther != null },
    { type: "toggle", k: "senior", label: "Payee is a senior citizen", show: (s) => s.section === "interest-bank" },
    { type: "toggle", k: "noPan", label: "Payee hasn't given a PAN" },
  ],
  compute: (s): Computed => {
    const sec = T.TDS_SECTIONS.find((x) => x.id === s.section) ?? T.TDS_SECTIONS[0];
    const r = T.tdsOn(s.amount, sec, { other: s.other, noPan: s.noPan, senior: s.senior });
    return {
      main: { label: r.applies ? `TDS at ${r.rate}%` : "No TDS", value: rupees(r.tds), hint: r.applies ? undefined : `${rupees(s.amount)} is within the ${rupees(r.limit)} limit` },
      cards: [
        { label: "Amount paid to the payee", value: rupees(r.net) },
        { label: "Section (old Act)", value: sec.old, hint: "now under section 393 of the Income-tax Act, 2025" },
      ],
      below: (
        <Panel title={`Common TDS rates, ${YEAR}`}>
          <DataTable
            rows={T.TDS_SECTIONS}
            initialRows={20}
            columns={[
              { label: "Payment", value: (x) => x.label },
              { label: "Old section", value: (x) => x.old },
              { label: "Rate", value: (x) => (x.rateOther != null ? `${x.rate}% / ${x.rateOther}%` : `${x.rate}%`), align: "right" },
              { label: "Deduct above", value: (x) => x.threshold },
            ]}
          />
        </Panel>
      ),
      note: (
        <>
          <p>Rates are for resident payees with a PAN. Without a PAN, TDS is 20% (or the normal rate if higher). For contractors the lower rate is for individuals and HUFs; for insurance commission the higher one is for companies. Senior citizens and others with no taxable income can give Form 15G/15H to banks.</p>
          <p>TDS on salary is worked out from your yearly tax: see the income tax calculator. Rates and limits change with budgets; check the current chart before filing returns.</p>
        </>
      ),
    };
  },
});

// ── GST ──────────────────────────────────────────────────────────────────

const gst = calc({
  defaults: { amount: 10_000, rate: 18, inclusive: false, interState: false },
  fields: [
    { k: "amount", label: "Amount", prefix: "₹", min: 0, decimals: 2, slider: false },
    { type: "choice", k: "rate", label: "GST rate", options: T.GST_SLABS.map((r) => ({ value: r, label: `${r}%` })) },
    { type: "custom", render: (s, set) => <CustomRate rate={s.rate} onChange={(rate) => set({ rate })} /> },
    { type: "toggle", k: "inclusive", label: "The amount already includes GST", hint: "Turn on to take GST out of a price." },
    { type: "toggle", k: "interState", label: "Inter-state supply (IGST)", hint: "Off: CGST + SGST for a sale within the same state." },
  ],
  compute: (s): Computed => {
    const r = T.gstOn(s.amount, s.rate, s.inclusive, s.interState);
    const rp = (n: number) => rupees(n, true);
    return {
      main: { label: s.inclusive ? "Price before GST" : "Price with GST", value: rp(s.inclusive ? r.net : r.gross) },
      cards: [
        { label: `GST at ${fmt(s.rate)}%`, value: rp(r.gst) },
        { label: s.inclusive ? "Price with GST" : "Price before GST", value: rp(s.inclusive ? r.gross : r.net) },
        ...(s.interState ? [{ label: "IGST", value: rp(r.igst) }] : [{ label: `CGST ${fmt(s.rate / 2)}% + SGST ${fmt(s.rate / 2)}%`, value: `${rp(r.cgst)} + ${rp(r.sgst)}` }]),
      ],
      formula: s.inclusive ? <p>GST = price × rate ÷ (100 + rate) = {rp(s.amount)} × {fmt(s.rate)} ÷ {fmt(100 + s.rate)} = {rp(r.gst)}</p> : <p>GST = amount × rate ÷ 100 = {rp(s.amount)} × {fmt(s.rate)} ÷ 100 = {rp(r.gst)}</p>,
      note: (
        <>
          <p>Since 22 September 2025 most goods and services are taxed at 5% or 18%, with 40% for luxury and sin goods; 12% and 28% were removed. Gold is 3% and rough diamonds 0.25%. Many essentials are nil-rated.</p>
          <p>Within a state, GST is split equally into CGST and SGST (UTGST in union territories); between states it&apos;s charged as IGST.</p>
        </>
      ),
    };
  },
});

function CustomRate({ rate, onChange }: { rate: number; onChange: (v: number) => void }) {
  const known = (T.GST_SLABS as readonly number[]).includes(rate);
  return (
    <label className="flex items-center gap-2 text-[13px] text-fg-muted">
      Another rate:
      <input
        type="number"
        min={0}
        max={100}
        step={0.25}
        value={known ? "" : rate}
        placeholder="e.g. 12"
        onChange={(e) => e.target.value !== "" && onChange(Math.max(0, Number(e.target.value)))}
        className="h-9 w-24 rounded-lg bg-sunken px-2 text-[14px] tabular-nums text-fg ring-1 ring-line-strong outline-none focus:ring-2 focus:ring-brand-500"
      />
      %
    </label>
  );
}

export default calcWidget({
  "income-tax-calculator": incomeTax,
  "hra-calculator": hra,
  "gratuity-calculator": gratuityCalc,
  "tds-calculator": tds,
  "gst-calculator": gst,
});

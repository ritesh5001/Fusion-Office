"use client";

/** Finance calculators (lib/tools/engines/finance.ts): loans, growth, deposits and pay. */
import { useMemo, useState } from "react";
import * as F from "@/lib/tools/engines/finance";
import { amortize, inLakhCrore, money, rupees } from "@/lib/tools/engines/finance";
import { fmt } from "@/lib/tools/engines/math";
import { Segmented, Select } from "../controls";
import { CalcShell, Formula, NumberInput, PresetChips } from "../shells/CalcShell";
import { useHashState } from "../shells/hashState";
import { DataTable, Donut, Panel, ResultCard, StackedBars } from "../shells/parts";
import { calc, calcWidget, curPrefix, type Computed } from "./calcKit";

const PRINCIPAL = "#80a6ff";
const INTEREST = "#ffa365";

const DEFAULTS = { amount: 2_500_000, rate: 8.5, tenure: 20, unit: "years", cur: "INR", price: 0, downPct: 20, taxPct: 0, insurance: 0, extra: 0 };
const MORTGAGE_DEFAULTS = { ...DEFAULTS, amount: 0, cur: "USD", price: 400_000, downPct: 20, rate: 6.5, tenure: 30, taxPct: 1.1, insurance: 1_500, extra: 0 };
const LOAN_DEFAULTS = { ...DEFAULTS, amount: 500_000, rate: 10.5, tenure: 5 };

const PRESETS = [
  { label: "Home loan", value: { amount: 5_000_000, rate: 8.5, tenure: 20, unit: "years" } },
  { label: "Car loan", value: { amount: 800_000, rate: 9.5, tenure: 5, unit: "years" } },
  { label: "Personal loan", value: { amount: 300_000, rate: 12, tenure: 36, unit: "months" } },
  { label: "Education loan", value: { amount: 1_000_000, rate: 10, tenure: 7, unit: "years" } },
];

type LoanKind = "emi" | "loan" | "mortgage";

function LoanCalculator({ kind }: { kind: LoanKind }) {
  const [s, set, reset] = useHashState(kind === "mortgage" ? MORTGAGE_DEFAULTS : kind === "loan" ? LOAN_DEFAULTS : DEFAULTS);
  const [view, setView] = useState<"years" | "months">("years");
  const cur = kind === "emi" ? "INR" : s.cur;
  const indian = cur === "INR";
  const m$ = (n: number, paise = false) => (indian ? rupees(n, paise) : money(n, cur, paise ? 2 : 0));
  const sym = F.currencySymbol(cur);
  const principal = kind === "mortgage" ? Math.max(0, s.price * (1 - s.downPct / 100)) : s.amount;
  const months = Math.max(1, Math.round(s.unit === "years" ? s.tenure * 12 : s.tenure));
  const a = useMemo(() => amortize(Math.max(0, principal), Math.max(0, s.rate), Math.min(months, 600)), [principal, s.rate, months]);
  const valid = principal > 0 && months <= 600;
  const r = s.rate / 12 / 100;
  const tax = kind === "mortgage" ? (s.price * s.taxPct) / 100 / 12 : 0;
  const ins = kind === "mortgage" ? s.insurance / 12 : 0;
  const monthlyAll = a.emi + tax + ins + (kind === "mortgage" ? s.extra : 0);
  const lakh = (n: number) => (indian && n >= 1e5 ? `₹${inLakhCrore(n)}` : undefined);

  return (
    <CalcShell
      onReset={reset}
      inputs={
        <>
          {kind === "loan" && <Select label="Currency" value={s.cur} onChange={(c) => set({ cur: c })} options={F.CURRENCIES.map((c) => ({ value: c.code, label: c.label }))} />}
          {kind === "mortgage" ? (
            <>
              <Select label="Currency" value={s.cur} onChange={(c) => set({ cur: c })} options={F.CURRENCIES.map((c) => ({ value: c.code, label: c.label }))} />
              <NumberInput label="Home price" prefix={sym} value={s.price} onChange={(price) => set({ price })} min={0} slider={{ min: 50_000, max: 2_000_000, step: 5_000 }} decimals={0} hint={lakh(s.price)} />
              <NumberInput label="Down payment" suffix={`% · ${m$((s.price * s.downPct) / 100)}`} value={s.downPct} onChange={(downPct) => set({ downPct })} min={0} slider={{ min: 0, max: 60, step: 1 }} decimals={1} />
            </>
          ) : (
            <NumberInput label="Loan amount" prefix={sym} value={s.amount} onChange={(amount) => set({ amount })} min={0} slider={indian ? { min: 50_000, max: 20_000_000, step: 50_000 } : { min: 1_000, max: 1_000_000, step: 1_000 }} decimals={0} hint={lakh(s.amount)} />
          )}
          <NumberInput label="Interest rate" suffix="% a year" value={s.rate} onChange={(rate) => set({ rate })} min={0} slider={{ min: 1, max: 24, step: 0.05 }} />
          <div className="space-y-3">
            <NumberInput
              label="Loan tenure"
              suffix={s.unit}
              value={s.tenure}
              onChange={(tenure) => set({ tenure })}
              min={0}
              slider={s.unit === "years" ? { min: 1, max: 30, step: 1 } : { min: 3, max: 360, step: 1 }}
              decimals={1}
            />
            <Segmented
              label="Tenure in"
              value={s.unit as "years" | "months"}
              onChange={(unit) => set({ unit, tenure: unit === s.unit ? s.tenure : unit === "months" ? Math.round(s.tenure * 12) : Math.round((s.tenure / 12) * 10) / 10 })}
              options={[
                { value: "years", label: "Years" },
                { value: "months", label: "Months" },
              ]}
            />
          </div>
          {kind === "mortgage" && (
            <>
              <NumberInput label="Property tax" suffix="% of price a year" value={s.taxPct} onChange={(taxPct) => set({ taxPct })} min={0} slider={{ min: 0, max: 3, step: 0.05 }} />
              <NumberInput label="Home insurance" prefix={sym} suffix="a year" value={s.insurance} onChange={(insurance) => set({ insurance })} min={0} slider={false} decimals={0} />
              <NumberInput label="HOA or maintenance" prefix={sym} suffix="a month" value={s.extra} onChange={(extra) => set({ extra })} min={0} slider={false} decimals={0} />
            </>
          )}
          {kind === "emi" && <PresetChips label="Start from a typical loan" items={PRESETS} onPick={(v) => set(v)} />}
        </>
      }
      results={
        valid ? (
          <div className="space-y-4">
            <ResultCard emphasis label={kind === "mortgage" ? "Monthly payment" : kind === "emi" ? "Monthly EMI" : "Monthly payment"} value={m$(kind === "mortgage" ? monthlyAll : a.emi)} hint={kind === "mortgage" ? `${m$(a.emi)} loan + ${m$(tax)} tax + ${m$(ins)} insurance${s.extra ? ` + ${m$(s.extra)} HOA` : ""}` : `for ${months} months (${Math.floor(months / 12)} yr${months % 12 ? ` ${months % 12} mo` : ""})`} />
            <div className="grid gap-3 sm:grid-cols-2">
              {kind === "mortgage" && <ResultCard label="Loan amount" value={m$(principal)} hint={`after a ${m$((s.price * s.downPct) / 100)} down payment`} />}
              <ResultCard label="Total interest" value={m$(a.totalInterest)} hint={lakh(a.totalInterest)} />
              <ResultCard label={kind === "mortgage" ? "Total of loan payments" : "Total amount paid"} value={m$(a.totalPaid)} hint={lakh(a.totalPaid)} />
            </div>
            <Donut
              label="Share of principal and interest in what you repay"
              format={(n) => m$(n)}
              slices={[
                { label: "Principal", value: principal, color: PRINCIPAL },
                { label: "Interest", value: a.totalInterest, color: INTEREST },
              ]}
            />
          </div>
        ) : (
          <p className="text-[14px] text-fg-muted">{months > 600 ? "Enter a tenure of up to 50 years (600 months)." : kind === "mortgage" ? "Enter a home price above the down payment." : "Enter a loan amount to see the monthly payment."}</p>
        )
      }
    >
      {valid && (
        <>
          <Panel title="Principal and interest, year by year">
            <StackedBars
              label="Principal and interest paid each year"
              format={(n) => m$(n)}
              series={[
                { label: "Principal", color: PRINCIPAL },
                { label: "Interest", color: INTEREST },
              ]}
              bars={a.years.map((y) => ({ label: `Year ${y.year}`, values: [y.principal, y.interest] }))}
            />
            <p className="mt-3 text-[13px] leading-relaxed text-fg-muted">
              Early EMIs are mostly interest; as the balance falls, more of each EMI repays the loan. That's why prepaying in the first few years saves the most interest.
            </p>
          </Panel>

          <Panel
            title="Repayment schedule"
            actions={
              <div className="w-[220px]">
                <Segmented
                  label="Show by"
                  value={view}
                  onChange={setView}
                  options={[
                    { value: "years", label: "Year" },
                    { value: "months", label: "Month" },
                  ]}
                />
              </div>
            }
          >
            {view === "years" ? (
              <DataTable
                caption="Yearly repayment schedule"
                csvName={`${kind}-schedule-yearly.csv`}
                rows={a.years}
                columns={[
                  { label: "Year", value: (y) => y.year },
                  { label: "Principal paid", value: (y) => y.principal.toFixed(2), render: (y) => m$(y.principal), align: "right" },
                  { label: "Interest paid", value: (y) => y.interest.toFixed(2), render: (y) => m$(y.interest), align: "right" },
                  { label: "Balance at year end", value: (y) => y.balance.toFixed(2), render: (y) => m$(y.balance), align: "right" },
                ]}
              />
            ) : (
              <DataTable
                caption="Monthly repayment schedule"
                csvName={`${kind}-schedule-monthly.csv`}
                rows={a.rows}
                columns={[
                  { label: "Month", value: (m) => m.month },
                  { label: "Payment", value: (m) => m.payment.toFixed(2), render: (m) => m$(m.payment, true), align: "right" },
                  { label: "Principal", value: (m) => m.principal.toFixed(2), render: (m) => m$(m.principal, true), align: "right" },
                  { label: "Interest", value: (m) => m.interest.toFixed(2), render: (m) => m$(m.interest, true), align: "right" },
                  { label: "Balance", value: (m) => m.balance.toFixed(2), render: (m) => m$(m.balance, true), align: "right" },
                ]}
              />
            )}
          </Panel>

          <Formula
            note={
              <>
                <p>P is the loan amount, r the monthly interest rate (yearly rate ÷ 12 ÷ 100) and n the number of monthly instalments. Each month&apos;s interest is charged on the balance still owed, which is why it falls over time.</p>
                <p>{kind === "mortgage" ? "Your lender's figure can differ slightly because of rounding, fees, private mortgage insurance (often required with less than 20% down) and how property tax is escrowed." : "Your lender's figure can differ slightly because of rounding, processing fees or the date the first payment is due."}</p>
              </>
            }
          >
            <p>{kind === "emi" ? "EMI" : "Payment"} = P × r × (1 + r)ⁿ ÷ ((1 + r)ⁿ − 1)</p>
            <p className="mt-2 text-fg-muted">
              = {m$(principal)} × {(r * 100).toFixed(4)}% × (1 + {r.toFixed(6)})^{months} ÷ ((1 + {r.toFixed(6)})^{months} − 1) = <span className="text-fg">{m$(a.emi, true)}</span>
            </p>
          </Formula>
        </>
      )}
    </CalcShell>
  );
}


// ── Growth: shared chart and table ───────────────────────────────────────

const DEPOSIT = "#80a6ff";
const GROWTH = "#7ee0a1";

function GrowthBreakdown({ g, m$, title = "Growth, year by year", csv }: { g: F.GrowthResult; m$: (n: number) => string; title?: string; csv: string }) {
  return (
    <>
      <Panel title={title}>
        <StackedBars
          label="Money put in and interest earned, by year"
          format={m$}
          series={[
            { label: "Money put in", color: DEPOSIT },
            { label: "Interest earned", color: GROWTH },
          ]}
          bars={g.years.map((y) => ({ label: `Year ${y.year}`, values: [y.totalDeposited, Math.max(0, y.balance - y.totalDeposited)] }))}
        />
      </Panel>
      <Panel title="Yearly table">
        <DataTable
          caption="Balance at the end of each year"
          csvName={csv}
          rows={g.years}
          columns={[
            { label: "Year", value: (y) => y.year },
            { label: "Put in", value: (y) => y.deposited.toFixed(2), render: (y) => m$(y.deposited), align: "right" },
            { label: "Interest", value: (y) => y.interest.toFixed(2), render: (y) => m$(y.interest), align: "right" },
            { label: "Total put in", value: (y) => y.totalDeposited.toFixed(2), render: (y) => m$(y.totalDeposited), align: "right" },
            { label: "Balance", value: (y) => y.balance.toFixed(2), render: (y) => m$(y.balance), align: "right" },
          ]}
        />
      </Panel>
    </>
  );
}

const growthDonut = (g: F.GrowthResult, m$: (n: number) => string) => (
  <Donut
    label="Money put in and interest earned"
    format={m$}
    slices={[
      { label: "Money put in", value: g.totalDeposited, color: DEPOSIT },
      { label: "Interest earned", value: Math.max(0, g.totalInterest), color: GROWTH },
    ]}
  />
);

const mOf = (cur: string) => (n: number) => money(n, cur);
const lakhHint = (cur: string, n: number) => (cur === "INR" && n >= 1e5 ? `₹${inLakhCrore(n)}` : undefined);
const pct = (n: number, d = 2) => `${fmt(n, d)}%`;

// ── Interest and growth ──────────────────────────────────────────────────

const compound = calc({
  defaults: { cur: "INR", principal: 100_000, monthly: 0, rate: 8, years: 10, perYear: 4 },
  fields: [
    { type: "currency", k: "cur" },
    { k: "principal", label: "Starting amount", prefix: curPrefix, min: 0, decimals: 0, slider: { min: 0, max: 5_000_000, step: 10_000 }, hint: (s) => lakhHint(s.cur, s.principal) },
    { k: "monthly", label: "Added every month", prefix: curPrefix, min: 0, decimals: 0, slider: false },
    { k: "rate", label: "Interest rate", suffix: "% a year", min: 0, slider: { min: 0, max: 20, step: 0.1 } },
    { k: "years", label: "Years", min: 0, slider: { min: 1, max: 40, step: 1 }, decimals: 1 },
    { type: "choice", k: "perYear", label: "Compounded", select: true, options: [{ value: 1, label: "Yearly" }, { value: 2, label: "Half-yearly" }, { value: 4, label: "Quarterly" }, { value: 12, label: "Monthly" }, { value: 365, label: "Daily" }] },
  ],
  compute: (s): Computed => {
    if (s.years <= 0 || s.years > 100) return { error: "Enter between 1 and 100 years." };
    if (!s.principal && !s.monthly) return { error: "Enter a starting amount or a monthly addition." };
    const g = F.compoundGrowth({ principal: s.principal, rate: s.rate, years: s.years, perYear: s.perYear, monthly: s.monthly, atStart: false });
    const m$ = mOf(s.cur);
    const eff = ((1 + s.rate / 100 / s.perYear) ** s.perYear - 1) * 100;
    return {
      main: { label: `Balance after ${fmt(s.years)} years`, value: m$(g.finalBalance), hint: lakhHint(s.cur, g.finalBalance) },
      cards: [
        { label: "Total put in", value: m$(g.totalDeposited) },
        { label: "Interest earned", value: m$(g.totalInterest) },
        { label: "Effective yearly rate", value: pct(eff, 3), hint: `${fmt(s.rate)}% compounded ${s.perYear}× a year` },
      ],
      extra: growthDonut(g, m$),
      below: <GrowthBreakdown g={g} m$={m$} csv="compound-interest.csv" />,
      formula: (
        <>
          <p>A = P × (1 + r/n)^(n × t){s.monthly ? " + monthly additions, each compounding from the month it's added" : ""}</p>
          <p className="mt-1 text-fg-muted">
            = {m$(s.principal)} × (1 + {fmt(s.rate / 100, 6)}/{s.perYear})^({s.perYear} × {fmt(s.years)}){s.monthly ? " + …" : ""} = <span className="text-fg">{m$(g.finalBalance)}</span>
          </p>
        </>
      ),
      note: <p>Monthly additions are made at the end of each month. Tax on interest isn&apos;t taken off.</p>,
    };
  },
});

const simple = calc({
  defaults: { cur: "INR", principal: 100_000, rate: 8, years: 3 },
  fields: [
    { type: "currency", k: "cur" },
    { k: "principal", label: "Principal", prefix: curPrefix, min: 0, decimals: 0, slider: { min: 1_000, max: 2_000_000, step: 1_000 }, hint: (s) => lakhHint(s.cur, s.principal) },
    { k: "rate", label: "Interest rate", suffix: "% a year", min: 0, slider: { min: 0, max: 30, step: 0.1 } },
    { k: "years", label: "Time", suffix: "years", min: 0, slider: { min: 0.25, max: 30, step: 0.25 } },
  ],
  compute: (s): Computed => {
    const m$ = mOf(s.cur);
    const si = F.simpleInterest(s.principal, s.rate, s.years);
    const ci = s.principal * ((1 + s.rate / 100) ** s.years - 1);
    return {
      main: { label: "Simple interest", value: m$(si) },
      cards: [
        { label: "Total amount", value: m$(s.principal + si), hint: lakhHint(s.cur, s.principal + si) },
        { label: "Interest per year", value: m$(si / (s.years || 1)) },
        { label: "Compound interest instead (yearly)", value: m$(ci), hint: `${m$(ci - si)} more` },
      ],
      formula: (
        <p>
          SI = P × R × T ÷ 100 = {m$(s.principal)} × {fmt(s.rate)} × {fmt(s.years)} ÷ 100 = <span className="text-fg">{m$(si)}</span>
        </p>
      ),
      note: <p>Simple interest is charged only on the original amount, so it grows in a straight line. Most bank deposits and loans compound instead.</p>,
    };
  },
});

const sipCalc = calc({
  defaults: { monthly: 10_000, rate: 12, years: 10, stepUp: 0 },
  fields: [
    { k: "monthly", label: "Monthly investment", prefix: "₹", min: 0, decimals: 0, slider: { min: 500, max: 200_000, step: 500 } },
    { k: "rate", label: "Expected return", suffix: "% a year", min: 0, slider: { min: 1, max: 30, step: 0.5 } },
    { k: "years", label: "Time period", suffix: "years", min: 0, slider: { min: 1, max: 40, step: 1 }, decimals: 0 },
    { k: "stepUp", label: "Increase the SIP every year by", suffix: "%", min: 0, slider: { min: 0, max: 25, step: 1 } },
  ],
  presets: [
    { label: "₹5,000 for 15 years", value: { monthly: 5000, rate: 12, years: 15, stepUp: 0 } },
    { label: "₹10,000 with 10% step-up", value: { monthly: 10000, rate: 12, years: 20, stepUp: 10 } },
    { label: "₹25,000 for 10 years", value: { monthly: 25000, rate: 11, years: 10, stepUp: 0 } },
  ],
  compute: (s): Computed => {
    if (!s.monthly || s.years <= 0 || s.years > 60) return { error: "Enter a monthly amount and up to 60 years." };
    const g = F.sip(s.monthly, s.rate, Math.round(s.years), s.stepUp);
    return {
      main: { label: "Estimated value", value: rupees(g.finalBalance), hint: `₹${inLakhCrore(g.finalBalance)}` },
      cards: [
        { label: "Total invested", value: rupees(g.totalDeposited), hint: `₹${inLakhCrore(g.totalDeposited)}` },
        { label: "Estimated returns", value: rupees(g.totalInterest), hint: `₹${inLakhCrore(g.totalInterest)}` },
      ],
      extra: growthDonut(g, rupees),
      below: <GrowthBreakdown g={g} m$={(n) => rupees(n)} csv="sip-growth.csv" />,
      formula: (
        <>
          <p>FV = P × ((1 + i)ⁿ − 1) ÷ i × (1 + i){s.stepUp ? ", with P raised each year" : ""}</p>
          <p className="mt-1 text-fg-muted">
            i = {fmt(s.rate)}% ÷ 12 = {fmt(s.rate / 12, 4)}% a month, n = {Math.round(s.years) * 12} instalments
          </p>
        </>
      ),
      note: (
        <>
          <p>Each instalment is assumed to be invested at the start of the month, which is how mutual fund companies show SIP returns.</p>
          <p>Mutual fund returns aren&apos;t fixed: this shows what a steady return would give. Real returns vary year to year, and past returns don&apos;t guarantee future ones.</p>
        </>
      ),
    };
  },
});

const cagrCalc = calc({
  defaults: { cur: "INR", start: 100_000, end: 250_000, years: 5 },
  fields: [
    { type: "currency", k: "cur" },
    { k: "start", label: "Starting value", prefix: curPrefix, min: 0, decimals: 2, slider: false },
    { k: "end", label: "Ending value", prefix: curPrefix, min: 0, decimals: 2, slider: false },
    { k: "years", label: "Years", min: 0, slider: { min: 1, max: 30, step: 0.5 } },
  ],
  compute: (s): Computed => {
    if (!(s.start > 0) || !(s.years > 0)) return { error: "Enter a starting value above 0 and a number of years." };
    const c = F.cagr(s.start, s.end, s.years);
    const m$ = mOf(s.cur);
    return {
      main: { label: "CAGR", value: pct(c, 2), copy: String(fmt(c, 4)) },
      cards: [
        { label: "Total growth", value: pct(((s.end - s.start) / s.start) * 100, 2), hint: `${m$(s.end - s.start)}` },
        { label: "Growth multiple", value: `${fmt(s.end / s.start, 3)}×` },
      ],
      rows: Array.from({ length: Math.min(Math.ceil(s.years), 30) }, (_, i) => [`Year ${i + 1}`, m$(s.start * (1 + c / 100) ** (i + 1))]),
      formula: (
        <p>
          CAGR = (end ÷ start)^(1 ÷ years) − 1 = ({m$(s.end)} ÷ {m$(s.start)})^(1 ÷ {fmt(s.years)}) − 1 = <span className="text-fg">{pct(c, 2)}</span>
        </p>
      ),
      note: <p>CAGR is the steady yearly rate that would turn the start value into the end value. It smooths out the ups and downs along the way.</p>,
    };
  },
});

const inflationCalc = calc({
  defaults: { cur: "INR", amount: 100_000, rate: 6, years: 10 },
  fields: [
    { type: "currency", k: "cur" },
    { k: "amount", label: "Amount today", prefix: curPrefix, min: 0, decimals: 0, slider: false, hint: (s) => lakhHint(s.cur, s.amount) },
    { k: "rate", label: "Inflation rate", suffix: "% a year", min: 0, slider: { min: 0, max: 15, step: 0.1 } },
    { k: "years", label: "Years from now", min: 0, slider: { min: 1, max: 40, step: 1 }, decimals: 0 },
  ],
  compute: (s): Computed => {
    const r = F.inflation(s.amount, s.rate, s.years);
    const m$ = mOf(s.cur);
    return {
      main: { label: `What ${m$(s.amount)} of things will cost in ${fmt(s.years)} years`, value: m$(r.futureCost), hint: lakhHint(s.cur, r.futureCost) },
      cards: [
        { label: `What ${m$(s.amount)} will buy then, in today's money`, value: m$(r.purchasingPower) },
        { label: "Purchasing power lost", value: pct(r.lossPct, 1) },
      ],
      formula: (
        <p>
          future cost = amount × (1 + inflation)^years = {m$(s.amount)} × {fmt(1 + s.rate / 100, 4)}^{fmt(s.years)} = <span className="text-fg">{m$(r.futureCost)}</span>
        </p>
      ),
      note: <p>India&apos;s retail inflation has averaged roughly 5–6% a year over the past decade; your own costs (school fees, healthcare) can rise faster.</p>,
    };
  },
});

const savingsGoal = calc({
  defaults: { cur: "INR", target: 1_000_000, current: 100_000, mode: "time", monthly: 15_000, years: 5, rate: 7 },
  fields: [
    { type: "currency", k: "cur" },
    { k: "target", label: "Goal", prefix: curPrefix, min: 0, decimals: 0, slider: false, hint: (s) => lakhHint(s.cur, s.target) },
    { k: "current", label: "Saved already", prefix: curPrefix, min: 0, decimals: 0, slider: false },
    { type: "choice", k: "mode", label: "Work out", options: [{ value: "time", label: "How long it takes" }, { value: "monthly", label: "Monthly saving needed" }] },
    { k: "monthly", label: "Saving each month", prefix: curPrefix, min: 0, decimals: 0, slider: false, show: (s) => s.mode === "time" },
    { k: "years", label: "Reach it in", suffix: "years", min: 0, slider: { min: 1, max: 30, step: 0.5 }, show: (s) => s.mode === "monthly" },
    { k: "rate", label: "Return on savings", suffix: "% a year", min: 0, slider: { min: 0, max: 15, step: 0.1 } },
  ],
  compute: (s): Computed => {
    const m$ = mOf(s.cur);
    if (s.target <= 0) return { error: "Enter a goal above zero." };
    if (s.mode === "time") {
      const n = F.monthsToGoal(s.target, s.current, s.monthly, s.rate);
      if (!Number.isFinite(n)) return { error: "At this saving rate the goal is never reached. Save a little each month or add a return." };
      const g = F.compoundGrowth({ principal: s.current, monthly: s.monthly, rate: s.rate, perYear: 12, years: n / 12, atStart: false });
      return {
        main: { label: "Time to reach your goal", value: n === 0 ? "Already there" : `${Math.floor(n / 12) ? `${Math.floor(n / 12)} yr ` : ""}${n % 12 ? `${n % 12} mo` : ""}`.trim(), hint: n ? `${n} months` : undefined },
        cards: [
          { label: "You'll put in", value: m$(s.current + s.monthly * n) },
          { label: "Interest earned", value: m$(Math.max(0, g.finalBalance - s.current - s.monthly * n)) },
        ],
      };
    }
    const months = Math.round(s.years * 12);
    const need = F.monthlyForGoal(s.target, s.current, months, s.rate);
    return {
      main: { label: "Save each month", value: m$(need), hint: `for ${months} months` },
      cards: [
        { label: "You'll put in", value: m$(s.current + need * months) },
        { label: "Interest earned", value: m$(Math.max(0, s.target - s.current - need * months)) },
      ],
      note: <p>Interest is compounded monthly and savings go in at the end of each month.</p>,
    };
  },
});

const rule72 = calc({
  defaults: { rate: 8 },
  fields: [{ k: "rate", label: "Yearly return or interest", suffix: "%", min: 0, slider: { min: 1, max: 30, step: 0.5 } }],
  compute: ({ rate }): Computed => {
    if (!(rate > 0)) return { error: "Enter a rate above 0." };
    const d = F.doubling(rate);
    return {
      main: { label: "Years to double (rule of 72)", value: fmt(d.rule72, 1), copy: String(fmt(d.rule72, 2)) },
      cards: [
        { label: "Exact", value: `${fmt(d.exact, 2)} years`, hint: "ln 2 ÷ ln(1 + r)" },
        { label: "Rule of 70", value: `${fmt(d.rule70, 1)} years`, hint: "often used for inflation" },
        { label: "Years to triple", value: fmt(Math.log(3) / Math.log(1 + rate / 100), 1) },
        { label: "Years to 10×", value: fmt(Math.log(10) / Math.log(1 + rate / 100), 1) },
      ],
      formula: (
        <p>
          years ≈ 72 ÷ rate = 72 ÷ {fmt(rate)} = <span className="text-fg">{fmt(d.rule72, 1)}</span>
        </p>
      ),
      note: <p>The rule of 72 is a mental shortcut that is closest for rates of about 6–10%. It works for inflation too: at 6% inflation, prices double in about 12 years.</p>,
    };
  },
});

const vat = calc({
  defaults: { cur: "INR", amount: 1000, rate: 18, inclusive: false },
  fields: [
    { type: "currency", k: "cur" },
    { k: "amount", label: "Amount", prefix: curPrefix, min: 0, decimals: 2, slider: false },
    { k: "rate", label: "Tax rate", suffix: "%", min: 0, slider: { min: 0, max: 30, step: 0.5 } },
    { type: "toggle", k: "inclusive", label: "The amount already includes tax", hint: "Turn on to take the tax out of a price." },
  ],
  presets: [
    { label: "GST 18%", value: { rate: 18 } },
    { label: "UK VAT 20%", value: { rate: 20, cur: "GBP" } },
    { label: "UAE VAT 5%", value: { rate: 5, cur: "AED" } },
    { label: "EU 21%", value: { rate: 21, cur: "EUR" } },
  ],
  compute: (s): Computed => {
    const r = F.addTax(s.amount, s.rate, s.inclusive);
    const m$ = (n: number) => money(n, s.cur, 2);
    return {
      main: { label: s.inclusive ? "Price before tax" : "Price with tax", value: m$(s.inclusive ? r.net : r.gross) },
      cards: [
        { label: "Tax", value: m$(r.tax) },
        { label: s.inclusive ? "Price with tax" : "Price before tax", value: m$(s.inclusive ? r.gross : r.net) },
      ],
      formula: s.inclusive ? (
        <p>net = gross ÷ (1 + rate) = {m$(s.amount)} ÷ {fmt(1 + s.rate / 100, 4)} = {m$(r.net)}</p>
      ) : (
        <p>gross = net × (1 + rate) = {m$(s.amount)} × {fmt(1 + s.rate / 100, 4)} = {m$(r.gross)}</p>
      ),
      note: <p>To take tax out of a price, divide by (1 + rate). Taking the rate off the gross price (1,180 − 18%) gives the wrong answer.</p>,
    };
  },
});

const salary = calc({
  defaults: { cur: "INR", amount: 1_200_000, per: "year", hours: 40, weeks: 52 },
  fields: [
    { type: "currency", k: "cur" },
    { k: "amount", label: "Pay", prefix: curPrefix, min: 0, decimals: 2, slider: false, hint: (s) => lakhHint(s.cur, s.amount) },
    { type: "choice", k: "per", label: "Per", select: true, options: [{ value: "hour", label: "Hour" }, { value: "day", label: "Day" }, { value: "week", label: "Week" }, { value: "month", label: "Month" }, { value: "year", label: "Year" }] },
    { type: "row", fields: [{ k: "hours", label: "Hours a week", min: 0, decimals: 1 }, { k: "weeks", label: "Weeks a year", min: 0, decimals: 1 }] },
  ],
  compute: (s): Computed => {
    if (!(s.hours > 0) || !(s.weeks > 0)) return { error: "Enter hours a week and weeks a year." };
    const days = (s.weeks * 5) as number;
    const annual = { hour: s.amount * s.hours * s.weeks, day: s.amount * days, week: s.amount * s.weeks, month: s.amount * 12, year: s.amount }[s.per] ?? s.amount;
    const p = F.payPeriods(annual, s.hours, s.weeks);
    const m$ = (n: number) => money(n, s.cur, n < 1000 ? 2 : 0);
    return {
      main: { label: "Yearly", value: m$(p.annual), hint: lakhHint(s.cur, p.annual) },
      cards: [
        { label: "Monthly", value: m$(p.monthly) },
        { label: "Weekly", value: m$(p.weekly) },
        { label: "Daily (5-day week)", value: m$(p.daily) },
        { label: "Hourly", value: m$(p.hourly) },
      ],
      note: <p>Before tax. 52 weeks is a full year; use fewer weeks to leave out unpaid leave. In India, a monthly CTC also includes PF and other parts that don&apos;t reach your bank account.</p>,
    };
  },
});

const roiCalc = calc({
  defaults: { cur: "INR", invested: 100_000, returned: 150_000, years: 3 },
  fields: [
    { type: "currency", k: "cur" },
    { k: "invested", label: "Amount invested", prefix: curPrefix, min: 0, decimals: 2, slider: false },
    { k: "returned", label: "Amount returned (or value now)", prefix: curPrefix, min: 0, decimals: 2, slider: false },
    { k: "years", label: "Over how many years", min: 0, decimals: 2, slider: { min: 0, max: 30, step: 0.5 }, hint: () => "For the yearly (annualised) return. 0 to skip." },
  ],
  compute: (s): Computed => {
    if (!(s.invested > 0)) return { error: "Enter the amount invested." };
    const r = F.roi(s.invested, s.returned, s.years);
    const m$ = mOf(s.cur);
    return {
      main: { label: "Return on investment", value: pct(r.roi, 2), hint: `${r.gain >= 0 ? "gain" : "loss"} of ${m$(Math.abs(r.gain))}` },
      cards: s.years > 0 ? [{ label: "Annualised return", value: pct(r.annualized, 2), hint: `over ${fmt(s.years)} years (CAGR)` }] : [],
      formula: (
        <p>
          ROI = (returned − invested) ÷ invested × 100 = ({m$(s.returned)} − {m$(s.invested)}) ÷ {m$(s.invested)} × 100 = <span className="text-fg">{pct(r.roi, 2)}</span>
        </p>
      ),
      note: <p>ROI ignores time: 50% over 1 year and 50% over 10 years look the same. The annualised return makes them comparable.</p>,
    };
  },
});

const freelance = calc({
  defaults: { cur: "INR", income: 1_800_000, costs: 200_000, taxPct: 20, weeksOff: 6, hoursPerWeek: 40, billablePct: 60 },
  fields: [
    { type: "currency", k: "cur" },
    { k: "income", label: "Take-home pay you want a year", prefix: curPrefix, min: 0, decimals: 0, slider: false, hint: (s) => lakhHint(s.cur, s.income) },
    { k: "costs", label: "Business costs a year", prefix: curPrefix, min: 0, decimals: 0, slider: false, hint: () => "Software, equipment, insurance, accountant…" },
    { k: "taxPct", label: "Tax", suffix: "% of income", min: 0, slider: { min: 0, max: 50, step: 1 } },
    { type: "row", fields: [{ k: "weeksOff", label: "Weeks off a year", min: 0, decimals: 0 }, { k: "hoursPerWeek", label: "Hours worked a week", min: 0, decimals: 0 }] },
    { k: "billablePct", label: "Share of hours you can bill", suffix: "%", min: 0, slider: { min: 10, max: 100, step: 5 } },
  ],
  compute: (s): Computed => {
    const r = F.freelanceRate(s);
    if (!Number.isFinite(r.hourly)) return { error: "Enter hours, weeks and a billable share above zero." };
    const m$ = mOf(s.cur);
    return {
      main: { label: "Minimum hourly rate", value: m$(r.hourly) },
      cards: [
        { label: "Day rate (8 hours)", value: m$(r.hourly * 8) },
        { label: "Billable hours a year", value: fmt(r.billableHours, 0) },
        { label: "You need to bill a year", value: m$(r.gross), hint: lakhHint(s.cur, r.gross) },
        { label: "Per month", value: m$(r.gross / 12) },
      ],
      formula: (
        <p>
          rate = (take-home + costs) ÷ (1 − tax) ÷ billable hours = ({m$(s.income)} + {m$(s.costs)}) ÷ {fmt(1 - s.taxPct / 100, 2)} ÷ {fmt(r.billableHours, 0)}
        </p>
      ),
      note: <p>Freelancers rarely bill every hour they work: sales, admin and learning take time. 50–70% billable is common. Add a margin for slow months.</p>,
    };
  },
});

// ── India: deposits and number names ─────────────────────────────────────

const ppfCalc = calc({
  defaults: { yearly: 150_000, rate: 7.1, years: 15 },
  fields: [
    { k: "yearly", label: "Yearly deposit", prefix: "₹", min: 0, decimals: 0, slider: { min: 500, max: 150_000, step: 500 }, hint: (s) => (s.yearly > 150_000 ? "The PPF limit is ₹1.5 lakh a year." : s.yearly && s.yearly < 500 ? "The minimum is ₹500 a year." : undefined) },
    { k: "rate", label: "Interest rate", suffix: "% a year", min: 0, slider: { min: 5, max: 9, step: 0.05 } },
    { type: "choice", k: "years", label: "Term", options: [{ value: 15, label: "15 years" }, { value: 20, label: "20 years" }, { value: 25, label: "25 years" }] },
  ],
  compute: (s): Computed => {
    const deposit = Math.min(Math.max(0, s.yearly), 150_000);
    if (!deposit) return { error: "Enter a yearly deposit (₹500 to ₹1.5 lakh)." };
    const g = F.ppf(deposit, s.rate, s.years);
    return {
      main: { label: "Maturity value", value: rupees(g.finalBalance), hint: `₹${inLakhCrore(g.finalBalance)}, tax-free` },
      cards: [
        { label: "Total deposited", value: rupees(g.totalDeposited) },
        { label: "Total interest", value: rupees(g.totalInterest) },
      ],
      extra: growthDonut(g, rupees),
      below: <GrowthBreakdown g={g} m$={(n) => rupees(n)} csv="ppf-growth.csv" />,
      note: (
        <>
          <p>7.1% is the PPF rate for October–December 2026; the government reviews it every quarter, and this assumes it stays the same. Interest is worked out on the lowest balance between the 5th and the end of each month, so deposit before 5 April to earn the full year&apos;s interest (as assumed here).</p>
          <p>PPF matures after 15 years and can be extended in 5-year blocks. Deposits qualify for the 80C deduction in the old tax regime; interest and maturity are tax-free.</p>
        </>
      ),
    };
  },
});

const fdCalc = calc({
  defaults: { principal: 100_000, rate: 7, months: 12, payout: "cumulative" },
  fields: [
    { k: "principal", label: "Deposit", prefix: "₹", min: 0, decimals: 0, slider: { min: 1_000, max: 5_000_000, step: 1_000 }, hint: (s) => (s.principal >= 1e5 ? `₹${inLakhCrore(s.principal)}` : undefined) },
    { k: "rate", label: "Interest rate", suffix: "% a year", min: 0, slider: { min: 3, max: 10, step: 0.05 } },
    { k: "months", label: "Tenure", suffix: "months", min: 0, decimals: 0, slider: { min: 3, max: 120, step: 1 } },
    { type: "choice", k: "payout", label: "Interest", select: true, options: [{ value: "cumulative", label: "Reinvested (paid at maturity)" }, { value: "monthly", label: "Paid out monthly" }, { value: "quarterly", label: "Paid out quarterly" }] },
  ],
  compute: (s): Computed => {
    if (!(s.principal > 0) || !(s.months > 0)) return { error: "Enter a deposit and a tenure." };
    if (s.payout !== "cumulative") {
      const per = s.payout === "monthly" ? 12 : 4;
      const pay = F.fdPayout(s.principal, s.rate, per);
      return {
        main: { label: `Interest paid ${s.payout === "monthly" ? "each month" : "each quarter"}`, value: rupees(pay, true) },
        cards: [
          { label: "Total interest", value: rupees((s.principal * s.rate * s.months) / 1200) },
          { label: "You get back at maturity", value: rupees(s.principal) },
        ],
        note: <p>Banks pay monthly interest at a slightly lower (discounted) rate than the quarterly figure; check your bank&apos;s exact payout. Interest is taxable at your slab rate; TDS applies above ₹50,000 a year (₹1 lakh for senior citizens).</p>,
      };
    }
    const r = F.fixedDeposit(s.principal, s.rate, s.months);
    return {
      main: { label: "Maturity amount", value: rupees(r.maturity), hint: r.maturity >= 1e5 ? `₹${inLakhCrore(r.maturity)}` : undefined },
      cards: [
        { label: "Interest earned", value: rupees(r.interest) },
        { label: "Effective yearly yield", value: pct(r.effectiveYield, 3), hint: "with quarterly compounding" },
      ],
      formula: (
        <p>
          A = P × (1 + r/4)^(4t) = {rupees(s.principal)} × (1 + {fmt(s.rate / 400, 5)})^{fmt((4 * s.months) / 12, 2)} = <span className="text-fg">{rupees(r.maturity)}</span>
        </p>
      ),
      note: <p>Indian banks compound FD interest quarterly. Interest is taxable at your slab rate; banks deduct 10% TDS once interest passes ₹50,000 in a year (₹1 lakh for senior citizens).</p>,
    };
  },
});

const rdCalc = calc({
  defaults: { monthly: 5_000, rate: 7, months: 24 },
  fields: [
    { k: "monthly", label: "Monthly deposit", prefix: "₹", min: 0, decimals: 0, slider: { min: 100, max: 100_000, step: 100 } },
    { k: "rate", label: "Interest rate", suffix: "% a year", min: 0, slider: { min: 3, max: 10, step: 0.05 } },
    { k: "months", label: "Tenure", suffix: "months", min: 0, decimals: 0, slider: { min: 6, max: 120, step: 3 } },
  ],
  compute: (s): Computed => {
    if (!(s.monthly > 0) || !(s.months > 0)) return { error: "Enter a monthly deposit and a tenure." };
    const r = F.recurringDeposit(s.monthly, s.rate, Math.round(s.months));
    return {
      main: { label: "Maturity amount", value: rupees(r.maturity), hint: r.maturity >= 1e5 ? `₹${inLakhCrore(r.maturity)}` : undefined },
      cards: [
        { label: "Total deposited", value: rupees(r.deposited) },
        { label: "Interest earned", value: rupees(r.interest) },
      ],
      formula: <p>M = Σ R × (1 + r/4)^(months left ÷ 3), one term for each monthly deposit</p>,
      note: <p>Banks compound RD interest quarterly, so the first deposit earns interest for the whole tenure and the last for one month. Post office RDs run for 5 years at a rate set each quarter.</p>,
    };
  },
});

const lakhCrore = calc({
  defaults: { value: 25, unit: "lakh" },
  fields: [
    { k: "value", label: "Number", decimals: 6 },
    { type: "choice", k: "unit", label: "In", select: true, options: [{ value: "one", label: "Ones (plain number)" }, { value: "thousand", label: "Thousand" }, { value: "lakh", label: "Lakh" }, { value: "crore", label: "Crore" }, { value: "million", label: "Million" }, { value: "billion", label: "Billion" }, { value: "trillion", label: "Trillion" }] },
  ],
  presets: [
    { label: "1 crore", value: { value: 1, unit: "crore" } },
    { label: "10 million", value: { value: 10, unit: "million" } },
    { label: "5 billion", value: { value: 5, unit: "billion" } },
    { label: "1 lakh crore", value: { value: 100000, unit: "crore" } },
  ],
  compute: (s): Computed => {
    const mult: Record<string, number> = { one: 1, thousand: 1e3, lakh: 1e5, crore: 1e7, million: 1e6, billion: 1e9, trillion: 1e12 };
    const n = s.value * (mult[s.unit] ?? 1);
    const x = F.indianAndWestern(n);
    const plainIn = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(n);
    const plainUs = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(n);
    return {
      main: { label: "Indian system", value: plainIn, hint: n >= 1e5 ? inLakhCrore(n) : undefined, copy: plainIn },
      cards: [
        { label: "International system", value: plainUs, copy: plainUs },
        { label: "In lakh", value: fmt(x.lakh, 4) },
        { label: "In crore", value: fmt(x.crore, 6) },
        { label: "In million", value: fmt(x.million, 4) },
        { label: "In billion", value: fmt(x.billion, 6) },
        { label: "Zeros", value: n >= 1 && Number.isInteger(Math.log10(n)) ? String(Math.log10(n)) : `${String(Math.floor(n)).length} digits` },
      ],
      note: <p>1 lakh = 1,00,000 = 100 thousand. 1 crore = 100 lakh = 10 million. 1 billion = 100 crore. 1 lakh crore = 1 trillion.</p>,
    };
  },
});

export default calcWidget({
  "emi-calculator": () => <LoanCalculator kind="emi" />,
  "loan-calculator": () => <LoanCalculator kind="loan" />,
  "mortgage-calculator": () => <LoanCalculator kind="mortgage" />,
  "compound-interest": compound,
  "simple-interest": simple,
  "sip-calculator": sipCalc,
  "cagr-calculator": cagrCalc,
  "inflation-calculator": inflationCalc,
  "savings-goal": savingsGoal,
  "rule-of-72": rule72,
  "vat-calculator": vat,
  "salary-calculator": salary,
  "roi-calculator": roiCalc,
  "freelance-rate-calculator": freelance,
  "ppf-calculator": ppfCalc,
  "fd-calculator": fdCalc,
  "rd-calculator": rdCalc,
  "lakh-crore-converter": lakhCrore,
});

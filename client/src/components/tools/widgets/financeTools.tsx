"use client";

/** Finance calculators (lib/tools/engines/finance.ts). EMI first; loan, SIP and the rest reuse this module. */
import { useMemo, useState } from "react";
import { amortize, inLakhCrore, rupees } from "@/lib/tools/engines/finance";
import type { ToolDef } from "@/lib/tools/registry";
import { Segmented } from "../controls";
import { CalcShell, Formula, NumberInput, PresetChips } from "../shells/CalcShell";
import { useHashState } from "../shells/hashState";
import { DataTable, Donut, Panel, ResultCard, StackedBars } from "../shells/parts";

const PRINCIPAL = "#80a6ff";
const INTEREST = "#ffa365";

const DEFAULTS = { amount: 2_500_000, rate: 8.5, tenure: 20, unit: "years" };

const PRESETS = [
  { label: "Home loan", value: { amount: 5_000_000, rate: 8.5, tenure: 20, unit: "years" } },
  { label: "Car loan", value: { amount: 800_000, rate: 9.5, tenure: 5, unit: "years" } },
  { label: "Personal loan", value: { amount: 300_000, rate: 12, tenure: 36, unit: "months" } },
  { label: "Education loan", value: { amount: 1_000_000, rate: 10, tenure: 7, unit: "years" } },
];

function EmiCalculator() {
  const [s, set, reset] = useHashState(DEFAULTS);
  const [view, setView] = useState<"years" | "months">("years");
  const months = Math.max(1, Math.round(s.unit === "years" ? s.tenure * 12 : s.tenure));
  const a = useMemo(() => amortize(Math.max(0, s.amount), Math.max(0, s.rate), Math.min(months, 600)), [s.amount, s.rate, months]);
  const valid = s.amount > 0 && months <= 600;
  const r = s.rate / 12 / 100;

  return (
    <CalcShell
      onReset={reset}
      inputs={
        <>
          <NumberInput label="Loan amount" prefix="₹" value={s.amount} onChange={(amount) => set({ amount })} min={0} slider={{ min: 50_000, max: 20_000_000, step: 50_000 }} decimals={0} hint={s.amount >= 1e5 ? `₹${inLakhCrore(s.amount)}` : undefined} />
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
          <PresetChips label="Start from a typical loan" items={PRESETS} onPick={(v) => set(v)} />
        </>
      }
      results={
        valid ? (
          <div className="space-y-4">
            <ResultCard emphasis label="Monthly EMI" value={rupees(a.emi)} hint={`for ${months} months (${Math.floor(months / 12)} yr${months % 12 ? ` ${months % 12} mo` : ""})`} />
            <div className="grid gap-3 sm:grid-cols-2">
              <ResultCard label="Total interest" value={rupees(a.totalInterest)} hint={`₹${inLakhCrore(a.totalInterest)}`} />
              <ResultCard label="Total amount paid" value={rupees(a.totalPaid)} hint={`₹${inLakhCrore(a.totalPaid)}`} />
            </div>
            <Donut
              label="Share of principal and interest in what you repay"
              format={(n) => rupees(n)}
              slices={[
                { label: "Principal", value: s.amount, color: PRINCIPAL },
                { label: "Interest", value: a.totalInterest, color: INTEREST },
              ]}
            />
          </div>
        ) : (
          <p className="text-[14px] text-fg-muted">{months > 600 ? "Enter a tenure of up to 50 years (600 months)." : "Enter a loan amount to see the EMI."}</p>
        )
      }
    >
      {valid && (
        <>
          <Panel title="Principal and interest, year by year">
            <StackedBars
              label="Principal and interest paid each year"
              format={(n) => rupees(n)}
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
                csvName="emi-schedule-yearly.csv"
                rows={a.years}
                columns={[
                  { label: "Year", value: (y) => y.year },
                  { label: "Principal paid", value: (y) => y.principal.toFixed(2), render: (y) => rupees(y.principal), align: "right" },
                  { label: "Interest paid", value: (y) => y.interest.toFixed(2), render: (y) => rupees(y.interest), align: "right" },
                  { label: "Balance at year end", value: (y) => y.balance.toFixed(2), render: (y) => rupees(y.balance), align: "right" },
                ]}
              />
            ) : (
              <DataTable
                caption="Monthly repayment schedule"
                csvName="emi-schedule-monthly.csv"
                rows={a.rows}
                columns={[
                  { label: "Month", value: (m) => m.month },
                  { label: "EMI", value: (m) => m.payment.toFixed(2), render: (m) => rupees(m.payment, true), align: "right" },
                  { label: "Principal", value: (m) => m.principal.toFixed(2), render: (m) => rupees(m.principal, true), align: "right" },
                  { label: "Interest", value: (m) => m.interest.toFixed(2), render: (m) => rupees(m.interest, true), align: "right" },
                  { label: "Balance", value: (m) => m.balance.toFixed(2), render: (m) => rupees(m.balance, true), align: "right" },
                ]}
              />
            )}
          </Panel>

          <Formula
            note={
              <>
                <p>P is the loan amount, r the monthly interest rate (yearly rate ÷ 12 ÷ 100) and n the number of monthly instalments. Each month&apos;s interest is charged on the balance still owed, which is why it falls over time.</p>
                <p>Your bank&apos;s EMI can differ by a few rupees because of rounding, processing fees or the date the first EMI is due.</p>
              </>
            }
          >
            <p>EMI = P × r × (1 + r)ⁿ ÷ ((1 + r)ⁿ − 1)</p>
            <p className="mt-2 text-fg-muted">
              = {rupees(s.amount)} × {(r * 100).toFixed(4)}% × (1 + {r.toFixed(6)})^{months} ÷ ((1 + {r.toFixed(6)})^{months} − 1) = <span className="text-fg">{rupees(a.emi, true)}</span>
            </p>
          </Formula>
        </>
      )}
    </CalcShell>
  );
}

const CALCULATORS: Record<string, () => React.JSX.Element> = {
  "emi-calculator": EmiCalculator,
};

export default function FinanceTools({ tool }: { tool: ToolDef }) {
  const Calc = CALCULATORS[tool.slug];
  return Calc ? <Calc /> : null;
}

/**
 * Loan maths: EMI on a reducing balance and the repayment schedule, the way
 * Indian banks calculate home, car and personal loans. Pure (tests in
 * tests/engines.test.mts). Later calculators (loan, mortgage, SIP…) add here.
 */

/** Monthly instalment for principal `p`, yearly rate `annualRate` (%), over `months`. */
export function emi(p: number, annualRate: number, months: number): number {
  if (!(p > 0) || !(months > 0)) return 0;
  const r = annualRate / 12 / 100;
  if (r === 0) return p / months;
  const f = (1 + r) ** months;
  return (p * r * f) / (f - 1);
}

export interface ScheduleRow {
  /** 1-based month number. */
  month: number;
  payment: number;
  principal: number;
  interest: number;
  /** Balance left after this payment. */
  balance: number;
}

export interface YearRow {
  /** 1-based loan year. */
  year: number;
  principal: number;
  interest: number;
  balance: number;
}

export interface Amortization {
  emi: number;
  totalInterest: number;
  totalPaid: number;
  rows: ScheduleRow[];
  years: YearRow[];
}

/** Month-by-month schedule. The last payment absorbs rounding so the balance ends at exactly zero. */
export function amortize(p: number, annualRate: number, months: number): Amortization {
  const n = Math.round(months);
  const e = emi(p, annualRate, n);
  const r = annualRate / 12 / 100;
  const rows: ScheduleRow[] = [];
  let balance = p;
  for (let m = 1; m <= n && p > 0; m++) {
    const interest = balance * r;
    const principal = m === n ? balance : Math.min(balance, e - interest);
    balance = Math.max(0, balance - principal);
    rows.push({ month: m, payment: principal + interest, principal, interest, balance });
  }
  const years: YearRow[] = [];
  for (let i = 0; i < rows.length; i += 12) {
    const slice = rows.slice(i, i + 12);
    years.push({
      year: i / 12 + 1,
      principal: slice.reduce((a, x) => a + x.principal, 0),
      interest: slice.reduce((a, x) => a + x.interest, 0),
      balance: slice[slice.length - 1].balance,
    });
  }
  const totalInterest = rows.reduce((a, x) => a + x.interest, 0);
  return { emi: e, totalInterest, totalPaid: p + totalInterest, rows, years };
}

const INR = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const INR_PAISE = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** ₹12,34,567 (Indian digit grouping). */
export const rupees = (n: number, paise = false) => (paise ? INR_PAISE : INR).format(Number.isFinite(n) ? n : 0);

/** 1,25,00,000 → "1.25 crore"; 4,50,000 → "4.5 lakh"; smaller amounts in full. */
export function inLakhCrore(n: number): string {
  const trim = (x: number) => String(Math.round(x * 100) / 100);
  if (Math.abs(n) >= 1e7) return `${trim(n / 1e7)} crore`;
  if (Math.abs(n) >= 1e5) return `${trim(n / 1e5)} lakh`;
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(n);
}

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

// ── Money in other currencies ────────────────────────────────────────────

export const CURRENCIES = [
  { code: "INR", label: "₹ Indian rupee", locale: "en-IN" },
  { code: "USD", label: "$ US dollar", locale: "en-US" },
  { code: "EUR", label: "€ Euro", locale: "de-DE" },
  { code: "GBP", label: "£ Pound sterling", locale: "en-GB" },
  { code: "AED", label: "AED UAE dirham", locale: "en-AE" },
  { code: "SGD", label: "S$ Singapore dollar", locale: "en-SG" },
  { code: "AUD", label: "A$ Australian dollar", locale: "en-AU" },
  { code: "CAD", label: "C$ Canadian dollar", locale: "en-CA" },
  { code: "JPY", label: "¥ Japanese yen", locale: "ja-JP" },
] as const;

const moneyFormats = new Map<string, Intl.NumberFormat>();

/** A currency amount with that currency's grouping (₹12,34,567 or $1,234,567). Unknown codes fall back to rupees. */
export function money(n: number, code = "INR", decimals?: number): string {
  const c = CURRENCIES.find((x) => x.code === code) ?? CURRENCIES[0];
  const d = decimals ?? (Math.abs(n) < 100 && n % 1 !== 0 ? 2 : 0);
  const key = `${c.code}-${d}`;
  let f = moneyFormats.get(key);
  if (!f) {
    f = new Intl.NumberFormat(c.locale, { style: "currency", currency: c.code, minimumFractionDigits: d, maximumFractionDigits: d });
    moneyFormats.set(key, f);
  }
  return f.format(Number.isFinite(n) ? n : 0);
}

/** The symbol alone, for input prefixes. */
export function currencySymbol(code = "INR"): string {
  return money(0, code, 0).replace(/[\d\s.,]/g, "").trim() || code;
}

// ── Growth ───────────────────────────────────────────────────────────────

export interface GrowthYear {
  year: number;
  /** Money put in this year (the starting amount counts in year 1). */
  deposited: number;
  interest: number;
  /** Balance at the end of the year. */
  balance: number;
  /** All money put in so far. */
  totalDeposited: number;
}

export interface GrowthResult {
  finalBalance: number;
  totalDeposited: number;
  totalInterest: number;
  years: GrowthYear[];
}

/**
 * Compound growth simulated month by month: a starting amount plus a regular
 * monthly contribution, compounded `perYear` times a year (1, 2, 4, 12 or 365).
 * Contributions go in at the start of each month (`atStart`) or the end.
 */
export function compoundGrowth(o: { principal: number; rate: number; years: number; perYear: number; monthly: number; atStart?: boolean; stepUp?: number }): GrowthResult {
  const months = Math.max(0, Math.round(o.years * 12));
  // Effective monthly rate equivalent to compounding perYear times a year.
  const m = (1 + o.rate / 100 / o.perYear) ** (o.perYear / 12) - 1;
  let balance = o.principal;
  let total = o.principal;
  let monthly = o.monthly;
  const years: GrowthYear[] = [];
  let yDeposit = o.principal;
  let yInterest = 0;
  for (let i = 1; i <= months; i++) {
    if (o.atStart !== false) {
      balance += monthly;
      total += monthly;
      yDeposit += monthly;
    }
    const interest = balance * m;
    balance += interest;
    yInterest += interest;
    if (o.atStart === false) {
      balance += monthly;
      total += monthly;
      yDeposit += monthly;
    }
    if (i % 12 === 0 || i === months) {
      years.push({ year: Math.ceil(i / 12), deposited: yDeposit, interest: yInterest, balance, totalDeposited: total });
      yDeposit = 0;
      yInterest = 0;
      if (o.stepUp) monthly *= 1 + o.stepUp / 100;
    }
  }
  return { finalBalance: balance, totalDeposited: total, totalInterest: balance - total, years };
}

/**
 * SIP: a fixed monthly investment at an expected yearly return, with a
 * monthly rate of (yearly ÷ 12) and each instalment invested at the start of
 * the month: FV = P × ((1 + i)ⁿ − 1) ÷ i × (1 + i), the convention AMCs and
 * most Indian SIP calculators use. Optional yearly step-up %.
 */
export const sip = (monthly: number, rate: number, years: number, stepUp = 0) => compoundGrowth({ principal: 0, rate, perYear: 12, years, monthly, atStart: true, stepUp });

/** Lump sum invested once at a yearly return (compounded yearly). */
export const lumpsum = (amount: number, rate: number, years: number) => compoundGrowth({ principal: amount, rate, years, perYear: 1, monthly: 0 });

export const simpleInterest = (p: number, rate: number, years: number) => (p * rate * years) / 100;

/** Compound annual growth rate, in %. */
export const cagr = (start: number, end: number, years: number) => (start > 0 && end >= 0 && years > 0 ? ((end / start) ** (1 / years) - 1) * 100 : NaN);

/** What `amount` today costs after `years` of `rate`% inflation, and what it's worth in today's money then. */
export function inflation(amount: number, rate: number, years: number) {
  const f = (1 + rate / 100) ** years;
  return { futureCost: amount * f, purchasingPower: amount / f, lossPct: (1 - 1 / f) * 100 };
}

/** Years to double: the rule of 72 estimate and the exact figure. */
export function doubling(rate: number) {
  return { rule72: 72 / rate, rule70: 70 / rate, exact: Math.log(2) / Math.log(1 + rate / 100) };
}

/** Months to reach `target` from `current`, saving `monthly` at `rate`% a year (compounded monthly). Infinity if never. */
export function monthsToGoal(target: number, current: number, monthly: number, rate: number): number {
  if (current >= target) return 0;
  const r = rate / 12 / 100;
  if (r === 0) return monthly > 0 ? Math.ceil((target - current) / monthly) : Infinity;
  // FV = C(1+r)^n + M((1+r)^n − 1)/r  →  solve for n.
  const num = target * r + monthly;
  const den = current * r + monthly;
  if (den <= 0) return Infinity;
  return Math.ceil(Math.log(num / den) / Math.log(1 + r));
}

/** Monthly saving needed to reach `target` in `months` from `current` at `rate`% a year. */
export function monthlyForGoal(target: number, current: number, months: number, rate: number): number {
  if (months <= 0) return NaN;
  const r = rate / 12 / 100;
  const grown = current * (1 + r) ** months;
  if (grown >= target) return 0;
  return r === 0 ? (target - current) / months : ((target - grown) * r) / ((1 + r) ** months - 1);
}

/** Return on investment, and the yearly rate that gives the same result over `years`. */
export function roi(invested: number, returned: number, years: number) {
  const gain = returned - invested;
  return { gain, roi: invested ? (gain / invested) * 100 : NaN, annualized: years > 0 ? cagr(invested, returned, years) : NaN };
}

/** Price with tax added, or the tax inside a tax-inclusive price. */
export function addTax(amount: number, rate: number, inclusive: boolean) {
  if (inclusive) {
    const net = amount / (1 + rate / 100);
    return { net, tax: amount - net, gross: amount };
  }
  const tax = (amount * rate) / 100;
  return { net: amount, tax, gross: amount + tax };
}

// ── India: small savings and deposits ─────────────────────────────────────

/**
 * PPF: yearly deposits (₹500 to ₹1.5 lakh) made by 5 April, interest
 * compounded yearly. Rate is set each quarter by the government; we assume it
 * stays the same for the whole term.
 */
export function ppf(yearly: number, rate: number, years = 15): GrowthResult {
  const r = rate / 100;
  let balance = 0;
  let total = 0;
  const rows: GrowthYear[] = [];
  for (let y = 1; y <= years; y++) {
    balance += yearly;
    total += yearly;
    const interest = balance * r;
    balance += interest;
    rows.push({ year: y, deposited: yearly, interest, balance, totalDeposited: total });
  }
  return { finalBalance: balance, totalDeposited: total, totalInterest: balance - total, years: rows };
}

/** Fixed deposit: maturity value with interest compounded `perYear` times (Indian banks: quarterly). */
export function fixedDeposit(p: number, rate: number, months: number, perYear = 4) {
  const years = months / 12;
  const maturity = p * (1 + rate / 100 / perYear) ** (perYear * years);
  return { maturity, interest: maturity - p, effectiveYield: ((1 + rate / 100 / perYear) ** perYear - 1) * 100 };
}

/** Monthly payout on a non-cumulative FD (simple interest paid out). */
export const fdPayout = (p: number, rate: number, perYear: 12 | 4 | 1) => (p * rate) / 100 / perYear;

/**
 * Recurring deposit the way Indian banks calculate it: each monthly
 * instalment earns interest compounded quarterly for the months it stays in.
 */
export function recurringDeposit(monthly: number, rate: number, months: number) {
  let maturity = 0;
  for (let i = 0; i < months; i++) maturity += monthly * (1 + rate / 400) ** ((months - i) / 3);
  const deposited = monthly * months;
  return { maturity, deposited, interest: maturity - deposited };
}

/** Annual salary from an hourly rate and the other way round. */
export function payPeriods(annual: number, hoursPerWeek: number, weeksPerYear: number) {
  return { hourly: annual / (hoursPerWeek * weeksPerYear), daily: annual / (weeksPerYear * 5), weekly: annual / weeksPerYear, monthly: annual / 12, annual };
}

/**
 * The hourly rate a freelancer needs: take-home goal plus business costs,
 * grossed up for tax, over the hours that can actually be billed.
 */
export function freelanceRate(o: { income: number; costs: number; taxPct: number; weeksOff: number; hoursPerWeek: number; billablePct: number }) {
  const gross = (o.income + o.costs) / (1 - Math.min(o.taxPct, 95) / 100);
  const hours = (52 - o.weeksOff) * o.hoursPerWeek * (o.billablePct / 100);
  return { gross, billableHours: hours, hourly: hours > 0 ? gross / hours : NaN, daily: hours > 0 ? (gross / hours) * o.hoursPerWeek / 5 : NaN };
}

/** 1,23,45,678 written in lakh/crore and in million/billion. */
export function indianAndWestern(n: number) {
  return {
    lakh: n / 1e5,
    crore: n / 1e7,
    thousand: n / 1e3,
    million: n / 1e6,
    billion: n / 1e9,
  };
}

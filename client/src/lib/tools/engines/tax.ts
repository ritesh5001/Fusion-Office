/**
 * Indian tax rules for the calculators: income tax (old and new regimes),
 * HRA exemption, gratuity, TDS rates and GST. Pure functions (tests in
 * tests/calcEngines.test.mts).
 *
 * Rates are for tax year 2026-27 (the financial year April 2026 to March 2027,
 * called "tax year" under the Income-tax Act, 2025). Budget 2026 left the
 * slabs set by Budget 2025 unchanged, so the same figures apply to FY 2025-26.
 * Update TAX_YEAR and the tables together when a budget changes them.
 */

export const TAX_YEAR = "2026-27";

type Slab = [upTo: number, ratePct: number];

/** New regime (default): Budget 2025 slabs. */
const NEW_SLABS: Slab[] = [
  [400_000, 0],
  [800_000, 5],
  [1_200_000, 10],
  [1_600_000, 15],
  [2_000_000, 20],
  [2_400_000, 25],
  [Infinity, 30],
];

/** Old regime: basic exemption depends on age. */
function oldSlabs(age: AgeBand): Slab[] {
  const exempt = age === "80+" ? 500_000 : age === "60-79" ? 300_000 : 250_000;
  return [
    [exempt, 0],
    ...(exempt < 500_000 ? ([[500_000, 5]] as Slab[]) : []),
    [1_000_000, 20],
    [Infinity, 30],
  ];
}

export type Regime = "new" | "old";
export type AgeBand = "below-60" | "60-79" | "80+";

export const STANDARD_DEDUCTION: Record<Regime, number> = { new: 75_000, old: 50_000 };
/** Rebate (section 87A of the 1961 Act): tax is nil up to this taxable income. */
export const REBATE: Record<Regime, { limit: number; max: number }> = { new: { limit: 1_200_000, max: 60_000 }, old: { limit: 500_000, max: 12_500 } };
export const CESS_PCT = 4;
export const DEDUCTION_CAPS = { c80: 150_000, nps80ccd1b: 50_000, homeLoan: 200_000 };

/** Surcharge bands: [above income, rate %]. The new regime stops at 25%. */
const SURCHARGE: Record<Regime, [number, number][]> = {
  new: [
    [5_000_000, 10],
    [10_000_000, 15],
    [20_000_000, 25],
  ],
  old: [
    [5_000_000, 10],
    [10_000_000, 15],
    [20_000_000, 25],
    [50_000_000, 37],
  ],
};

export interface SlabLine {
  from: number;
  to: number;
  rate: number;
  tax: number;
}

export function slabTax(income: number, slabs: Slab[]): { tax: number; lines: SlabLine[] } {
  let from = 0;
  let tax = 0;
  const lines: SlabLine[] = [];
  for (const [upTo, rate] of slabs) {
    if (income <= from) break;
    const part = Math.min(income, upTo) - from;
    const t = (part * rate) / 100;
    lines.push({ from, to: Math.min(income, upTo), rate, tax: t });
    tax += t;
    from = upTo;
  }
  return { tax, lines };
}

export interface TaxInput {
  regime: Regime;
  age: AgeBand;
  /** Gross salary or pension for the year (0 if none). */
  salary: number;
  /** Other income taxed at slab rates: interest, rent after its 30% deduction, freelance profit… */
  otherIncome: number;
  /** Old regime only. */
  deductions80C: number;
  deductions80D: number;
  nps80ccd1b: number;
  homeLoanInterest: number;
  hraExemption: number;
  otherDeductions: number;
  /** Employer's NPS contribution (80CCD(2)), allowed in both regimes. */
  employerNps: number;
}

export interface TaxResult {
  grossIncome: number;
  standardDeduction: number;
  deductions: number;
  taxableIncome: number;
  slabTax: number;
  lines: SlabLine[];
  rebate: number;
  /** Relief so tax just above the rebate limit is never more than the income above it. */
  rebateRelief: number;
  surcharge: number;
  surchargeRate: number;
  surchargeRelief: number;
  cess: number;
  total: number;
  /** Total tax as a % of gross income. */
  effectiveRate: number;
  monthlyTds: number;
}

/** Taxable income rounded down to the nearest ₹10, tax to the nearest ₹1, as the return does. */
export function incomeTax(i: TaxInput): TaxResult {
  const grossIncome = Math.max(0, i.salary) + Math.max(0, i.otherIncome);
  const standardDeduction = Math.min(Math.max(0, i.salary), STANDARD_DEDUCTION[i.regime]);
  const deductions =
    i.regime === "old"
      ? Math.min(Math.max(0, i.deductions80C), DEDUCTION_CAPS.c80) +
        Math.max(0, i.deductions80D) +
        Math.min(Math.max(0, i.nps80ccd1b), DEDUCTION_CAPS.nps80ccd1b) +
        Math.min(Math.max(0, i.homeLoanInterest), DEDUCTION_CAPS.homeLoan) +
        Math.max(0, i.hraExemption) +
        Math.max(0, i.otherDeductions) +
        Math.max(0, i.employerNps)
      : Math.max(0, i.employerNps);
  const taxableIncome = Math.floor(Math.max(0, grossIncome - standardDeduction - deductions) / 10) * 10;
  const slabs = i.regime === "new" ? NEW_SLABS : oldSlabs(i.age);
  const { tax, lines } = slabTax(taxableIncome, slabs);

  // Rebate, then marginal relief just above the limit (new regime).
  const r = REBATE[i.regime];
  let rebate = 0;
  let rebateRelief = 0;
  if (taxableIncome <= r.limit) rebate = Math.min(tax, r.max);
  else if (i.regime === "new" && tax > taxableIncome - r.limit) rebateRelief = tax - (taxableIncome - r.limit);
  const afterRebate = tax - rebate - rebateRelief;

  // Surcharge, with marginal relief at each threshold.
  let surchargeRate = 0;
  let threshold = 0;
  for (const [above, rate] of SURCHARGE[i.regime]) if (taxableIncome > above) [surchargeRate, threshold] = [rate, above];
  let surcharge = (afterRebate * surchargeRate) / 100;
  let surchargeRelief = 0;
  if (surchargeRate) {
    const lowerRate = SURCHARGE[i.regime].filter(([above]) => above < threshold).pop()?.[1] ?? 0;
    const atThreshold = slabTax(threshold, slabs).tax;
    const cap = atThreshold * (1 + lowerRate / 100) + (taxableIncome - threshold);
    if (afterRebate + surcharge > cap) {
      surchargeRelief = afterRebate + surcharge - cap;
      surcharge -= surchargeRelief;
    }
  }
  const cess = ((afterRebate + surcharge) * CESS_PCT) / 100;
  const total = Math.round(afterRebate + surcharge + cess);
  return {
    grossIncome,
    standardDeduction,
    deductions,
    taxableIncome,
    slabTax: tax,
    lines,
    rebate,
    rebateRelief,
    surcharge,
    surchargeRate,
    surchargeRelief,
    cess,
    total,
    effectiveRate: grossIncome ? (total / grossIncome) * 100 : 0,
    monthlyTds: total / 12,
  };
}

// ── HRA ───────────────────────────────────────────────────────────────────

/** Cities where the 50% limit applies. The last four were added for tax year 2026-27 (Income-tax Rules, 2026). */
export const HRA_CITIES_50 = ["Mumbai", "Delhi", "Kolkata", "Chennai", "Bengaluru", "Hyderabad", "Pune", "Ahmedabad"] as const;
export const HRA_CITIES_ADDED_2026 = ["Bengaluru", "Hyderabad", "Pune", "Ahmedabad"];

export interface HraResult {
  /** The three limits; the exemption is the smallest. */
  actual: number;
  rentOverTenPct: number;
  pctOfSalary: number;
  pct: 40 | 50;
  exempt: number;
  taxable: number;
}

/** Yearly HRA exemption (old regime only): the least of HRA received, rent − 10% of salary, and 50% / 40% of salary. Salary = basic + DA. */
export function hraExemption(o: { salary: number; hra: number; rent: number; city: string; year: "2026-27" | "2025-26" }): HraResult {
  const fifty = o.year === "2025-26" ? HRA_CITIES_50.filter((c) => !HRA_CITIES_ADDED_2026.includes(c)) : HRA_CITIES_50;
  const pct: 40 | 50 = (fifty as readonly string[]).includes(o.city) ? 50 : 40;
  const rentOverTenPct = Math.max(0, o.rent - 0.1 * o.salary);
  const pctOfSalary = (o.salary * pct) / 100;
  const exempt = Math.max(0, Math.min(o.hra, rentOverTenPct, pctOfSalary));
  return { actual: o.hra, rentOverTenPct, pctOfSalary, pct, exempt, taxable: Math.max(0, o.hra - exempt) };
}

// ── Gratuity ─────────────────────────────────────────────────────────────

/** Lifetime tax-free limit for gratuity of non-government employees. */
export const GRATUITY_TAX_FREE = 2_000_000;

export interface GratuityResult {
  wages: number;
  /** Years counted: covered employees round a part year over six months up. */
  years: number;
  amount: number;
  eligible: boolean;
  taxFree: number;
  taxable: number;
}

/**
 * Covered by the gratuity law (Code on Social Security, 2020, in force from
 * 21 Nov 2025): last monthly wages × 15/26 × years. Wages = basic + DA, and if
 * allowances are more than half of total pay, the excess counts as wages too.
 * Not covered: 15/30 × average monthly salary × completed years.
 */
export function gratuity(o: { basicDa: number; totalPay: number; years: number; months: number; covered: boolean; fixedTerm: boolean }): GratuityResult {
  const wages = o.covered && o.totalPay > 0 ? Math.max(o.basicDa, o.totalPay / 2) : o.basicDa;
  const years = o.covered ? o.years + (o.months > 6 ? 1 : 0) : o.years;
  const served = o.years + o.months / 12;
  const eligible = served >= (o.fixedTerm ? 1 : 5);
  const amount = eligible ? (o.covered ? (wages * 15 * years) / 26 : (wages * 15 * years) / 30) : 0;
  const taxFree = Math.min(amount, GRATUITY_TAX_FREE);
  return { wages, years, amount, eligible, taxFree, taxable: amount - taxFree };
}

// ── TDS ───────────────────────────────────────────────────────────────────

export interface TdsSection {
  id: string;
  label: string;
  /** Section in the Income-tax Act, 1961, as most people still know it. */
  old: string;
  rate: number;
  /** A second rate, e.g. for companies or other payees. */
  rateOther?: number;
  otherLabel?: string;
  threshold: string;
  /** Deduct only when the payment (or the year's total) passes this. */
  limit: number;
  limitPer: "year" | "payment" | "month";
}

/** Common TDS rates for resident payees with a PAN, tax year 2026-27 (section 393 of the Income-tax Act, 2025). */
export const TDS_SECTIONS: TdsSection[] = [
  { id: "professional", label: "Professional fees", old: "194J", rate: 10, threshold: "₹50,000 a year", limit: 50_000, limitPer: "year" },
  { id: "technical", label: "Technical services, call centre", old: "194J", rate: 2, threshold: "₹50,000 a year", limit: 50_000, limitPer: "year" },
  { id: "contractor", label: "Contractor, sub-contractor", old: "194C", rate: 1, rateOther: 2, otherLabel: "Company, firm or other", threshold: "₹30,000 a bill or ₹1 lakh a year", limit: 30_000, limitPer: "payment" },
  { id: "commission", label: "Commission or brokerage", old: "194H", rate: 2, threshold: "₹20,000 a year", limit: 20_000, limitPer: "year" },
  { id: "rent-building", label: "Rent: land, building, furniture", old: "194-I", rate: 10, threshold: "₹50,000 a month", limit: 50_000, limitPer: "month" },
  { id: "rent-machinery", label: "Rent: plant and machinery", old: "194-I", rate: 2, threshold: "₹50,000 a month", limit: 50_000, limitPer: "month" },
  { id: "rent-individual", label: "Rent paid by an individual or HUF (no tax audit)", old: "194-IB", rate: 2, threshold: "₹50,000 a month", limit: 50_000, limitPer: "month" },
  { id: "interest-bank", label: "Interest on bank or post office deposits", old: "194A", rate: 10, threshold: "₹50,000 a year (₹1 lakh for senior citizens)", limit: 50_000, limitPer: "year" },
  { id: "interest-other", label: "Interest from others (not a bank)", old: "194A", rate: 10, threshold: "₹10,000 a year", limit: 10_000, limitPer: "year" },
  { id: "dividend", label: "Dividends", old: "194", rate: 10, threshold: "₹10,000 a year", limit: 10_000, limitPer: "year" },
  { id: "insurance-commission", label: "Insurance commission", old: "194D", rate: 2, rateOther: 10, otherLabel: "Company", threshold: "₹20,000 a year", limit: 20_000, limitPer: "year" },
  { id: "property", label: "Buying property (not agricultural land)", old: "194-IA", rate: 1, threshold: "₹50 lakh sale price", limit: 5_000_000, limitPer: "payment" },
  { id: "winnings", label: "Lottery, game show or puzzle winnings", old: "194B", rate: 30, threshold: "₹10,000 a payment", limit: 10_000, limitPer: "payment" },
];

/** No PAN: 20%, or the normal rate if that's higher. */
export const NO_PAN_RATE = 20;

export function tdsOn(amount: number, section: TdsSection, o: { other: boolean; noPan: boolean; senior?: boolean }) {
  const base = o.other && section.rateOther != null ? section.rateOther : section.rate;
  const rate = o.noPan ? Math.max(base, NO_PAN_RATE) : base;
  const limit = section.id === "interest-bank" && o.senior ? 100_000 : section.limit;
  const applies = amount > limit;
  const tds = applies ? (amount * rate) / 100 : 0;
  return { rate, applies, limit, tds, net: amount - tds };
}

// ── GST ───────────────────────────────────────────────────────────────────

/** Rates after the GST Council's 2025 reform (from 22 Sep 2025): two main slabs (5%, 18%), 40% for luxury and sin goods, plus special rates for gold (3%) and rough diamonds (0.25%). */
export const GST_SLABS = [0, 0.25, 3, 5, 18, 40] as const;

export interface GstResult {
  net: number;
  gst: number;
  gross: number;
  /** Intra-state: half CGST, half SGST. Inter-state: all IGST. */
  cgst: number;
  sgst: number;
  igst: number;
}

export function gstOn(amount: number, rate: number, inclusive: boolean, interState: boolean): GstResult {
  const net = inclusive ? amount / (1 + rate / 100) : amount;
  const gst = inclusive ? amount - net : (amount * rate) / 100;
  return { net, gst, gross: net + gst, cgst: interState ? 0 : gst / 2, sgst: interState ? 0 : gst / 2, igst: interState ? gst : 0 };
}

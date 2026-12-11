/**
 * Sums and rules for the simple business documents: expense reports,
 * timesheet invoices and packing slips. Pure; bizPdf.ts draws them.
 */

export const CURRENCIES = [
  { code: "INR", symbol: "₹", pdf: "Rs.", locale: "en-IN" },
  { code: "USD", symbol: "$", pdf: "$", locale: "en-US" },
  { code: "EUR", symbol: "€", pdf: "€", locale: "de-DE" },
  { code: "GBP", symbol: "£", pdf: "£", locale: "en-GB" },
  { code: "AED", symbol: "AED", pdf: "AED", locale: "en-AE" },
  { code: "AUD", symbol: "A$", pdf: "A$", locale: "en-AU" },
  { code: "CAD", symbol: "C$", pdf: "C$", locale: "en-CA" },
  { code: "SGD", symbol: "S$", pdf: "S$", locale: "en-SG" },
] as const;
export type CurrencyCode = (typeof CURRENCIES)[number]["code"];
export const currency = (code: CurrencyCode) => CURRENCIES.find((c) => c.code === code) ?? CURRENCIES[0];

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** 1,23,456.70 for INR, 123,456.70 elsewhere. */
export const money = (n: number, code: CurrencyCode = "INR") =>
  round2(n).toLocaleString(currency(code).code === "INR" ? "en-IN" : "en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const num = (v: unknown) => {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? "").replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
};

// ── Expense report ──────────────────────────────────────────────────────

export const EXPENSE_CATEGORIES = ["Travel", "Lodging", "Meals", "Local transport", "Fuel", "Office supplies", "Software", "Phone and internet", "Client entertainment", "Training", "Other"];

export interface Expense {
  date: string;
  category: string;
  description: string;
  amount: number;
  /** Has a receipt. */
  receipt: boolean;
  /** Paid by the company (not reimbursed). */
  companyPaid?: boolean;
}

export function expenseTotals(items: Expense[], advance = 0) {
  const valid = items.filter((e) => num(e.amount) > 0);
  const total = round2(valid.reduce((s, e) => s + num(e.amount), 0));
  const companyPaid = round2(valid.filter((e) => e.companyPaid).reduce((s, e) => s + num(e.amount), 0));
  const claimable = round2(total - companyPaid);
  const byCategory = new Map<string, number>();
  for (const e of valid) byCategory.set(e.category || "Other", round2((byCategory.get(e.category || "Other") ?? 0) + num(e.amount)));
  const missingReceipts = valid.filter((e) => !e.receipt).length;
  const due = round2(claimable - num(advance));
  return { total, companyPaid, claimable, advance: round2(num(advance)), due, byCategory: [...byCategory.entries()].sort((a, b) => b[1] - a[1]), count: valid.length, missingReceipts };
}

// ── Timesheet → invoice ─────────────────────────────────────────────────

export interface TimeEntry {
  date: string;
  task: string;
  /** "09:30" style, optional: with both, hours come from them. */
  start?: string;
  end?: string;
  /** Break in minutes, taken off start–end. */
  breakMin?: number;
  /** Used when there's no start and end. */
  hours?: number;
  /** Overrides the default rate for this line. */
  rate?: number;
}

const minutesOf = (hhmm: string) => {
  const m = /^\s*(\d{1,2})(?::|\.|h)?(\d{2})?\s*(am|pm)?\s*$/i.exec(hhmm ?? "");
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (m[3]) {
    const pm = m[3].toLowerCase() === "pm";
    if (h === 12) h = pm ? 12 : 0;
    else if (pm) h += 12;
  }
  if (h > 24 || min > 59) return null;
  return h * 60 + min;
};

/** Hours for one entry: from start/end (overnight allowed) less the break, else the typed hours. */
export function entryHours(e: TimeEntry): number {
  if (e.start && e.end) {
    const a = minutesOf(e.start), b = minutesOf(e.end);
    if (a !== null && b !== null) {
      let span = b - a;
      if (span < 0) span += 24 * 60;
      return Math.max(0, (span - num(e.breakMin)) / 60);
    }
  }
  return Math.max(0, num(e.hours));
}

/** Round hours up or to the nearest step (0.25 = quarter hour). */
export const roundHours = (h: number, step: number, mode: "nearest" | "up" = "nearest") => (step > 0 ? (mode === "up" ? Math.ceil(h / step - 1e-9) : Math.round(h / step)) * step : h);

export interface TimesheetOptions {
  rate: number;
  step: number;
  rounding: "nearest" | "up";
  taxRate: number;
  taxLabel: string;
  discount: number;
}

export function timesheetTotals(entries: TimeEntry[], o: TimesheetOptions) {
  const lines = entries
    .map((e) => {
      const raw = entryHours(e);
      const hours = round2(roundHours(raw, o.step, o.rounding));
      const rate = e.rate && e.rate > 0 ? e.rate : o.rate;
      return { ...e, raw, hours, rate, amount: round2(hours * rate) };
    })
    .filter((l) => l.hours > 0);
  const hours = round2(lines.reduce((s, l) => s + l.hours, 0));
  const subtotal = round2(lines.reduce((s, l) => s + l.amount, 0));
  const discount = round2(Math.min(subtotal, num(o.discount)));
  const taxable = round2(subtotal - discount);
  const tax = round2((taxable * num(o.taxRate)) / 100);
  return { lines, hours, subtotal, discount, taxable, tax, total: round2(taxable + tax) };
}

/** 7.5 → "7:30" */
export const hm = (h: number) => {
  const total = Math.round(h * 60);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
};

// ── Packing slip ────────────────────────────────────────────────────────

export interface PackItem {
  sku: string;
  description: string;
  ordered: number;
  shipped: number;
  /** Weight of one unit, in kg. */
  weight?: number;
}

export function packingTotals(items: PackItem[]) {
  const valid = items.filter((i) => i.description.trim() || i.sku.trim());
  const ordered = valid.reduce((s, i) => s + num(i.ordered), 0);
  const shipped = valid.reduce((s, i) => s + num(i.shipped), 0);
  const backordered = valid.reduce((s, i) => s + Math.max(0, num(i.ordered) - num(i.shipped)), 0);
  const weight = round2(valid.reduce((s, i) => s + num(i.shipped) * num(i.weight), 0));
  return { lines: valid.length, ordered, shipped, backordered, weight };
}

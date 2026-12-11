"use client";

/**
 * Packing slip, expense report and timesheet invoice: fill a form, get an
 * A4 PDF. Your own details are remembered on this device between visits.
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { ToolDef } from "@/lib/tools/registry";
import { bizDocPdf, type BizDoc } from "@/lib/tools/bizPdf";
import {
  CURRENCIES,
  currency,
  EXPENSE_CATEGORIES,
  entryHours,
  expenseTotals,
  hm,
  money,
  num,
  packingTotals,
  timesheetTotals,
  type CurrencyCode,
  type Expense,
  type PackItem,
  type TimeEntry,
} from "@/lib/tools/engines/bizdoc";
import { downloadFile } from "@/lib/tools/files";
import { NumberField, Segmented, Select, TextArea, TextInput, Toggle } from "../controls";
import { Panel } from "../shells/parts";
import { ErrorNote } from "./mediaKit";
import { StatGrid } from "./kit";
import { cn } from "@/lib/cn";

const today = () => new Date().toISOString().slice(0, 10);
const fmtDate = (iso: string) => {
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};
const lines = (s: string) => s.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
const cell = "h-9 w-full rounded-md bg-sunken px-2 text-[13px] text-fg ring-1 ring-line-strong outline-none placeholder:text-fg-subtle focus:ring-2 focus:ring-brand-500";

/** State that is saved to localStorage under a key (the sender's details). */
function useSaved<T>(key: string, initial: T): [T, (v: T) => void] {
  const [v, setV] = useState<T>(initial);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw) setV({ ...initial, ...JSON.parse(raw) });
    } catch {
      /* private mode */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return [
    v,
    (next: T) => {
      setV(next);
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        /* full or private */
      }
    },
  ];
}

interface Col<R> {
  label: string;
  className?: string;
  render: (row: R, set: (patch: Partial<R>) => void) => ReactNode;
}

/** An editable table: one row per line item, with add and remove. */
function RowsEditor<R>({ rows, setRows, cols, blank, addLabel }: { rows: R[]; setRows: (r: R[]) => void; cols: Col<R>[]; blank: () => R; addLabel: string }) {
  return (
    <div className="space-y-2">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] border-separate border-spacing-x-1.5 border-spacing-y-1 text-left">
          <thead>
            <tr className="text-[12px] text-fg-subtle">
              {cols.map((c) => (
                <th key={c.label} className={cn("px-1 font-medium", c.className)}>
                  {c.label}
                </th>
              ))}
              <th className="w-8" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                {cols.map((c) => (
                  <td key={c.label} className={c.className}>
                    {c.render(r, (patch) => setRows(rows.map((x, k) => (k === i ? { ...x, ...patch } : x))))}
                  </td>
                ))}
                <td>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRows(rows.filter((_, k) => k !== i))} aria-label={`Remove line ${i + 1}`} disabled={rows.length === 1}>
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setRows([...rows, blank()])}>
        <Plus className="h-3.5 w-3.5" aria-hidden="true" /> {addLabel}
      </button>
    </div>
  );
}

const textCell = <R,>(key: keyof R, label: string, placeholder = "", type = "text"): Col<R>["render"] =>
  function TextCell(row, set) {
    return <input aria-label={label} type={type} className={cell} value={String(row[key] ?? "")} placeholder={placeholder} onChange={(e) => set({ [key]: e.target.value } as Partial<R>)} />;
  };
const numCell = <R,>(key: keyof R, label: string, step = "any"): Col<R>["render"] =>
  function NumCell(row, set) {
    return <input aria-label={label} type="number" inputMode="decimal" min={0} step={step} className={cn(cell, "text-right tabular-nums")} value={row[key] === undefined || row[key] === null ? "" : String(row[key])} onChange={(e) => set({ [key]: e.target.value === "" ? undefined : Number(e.target.value) } as Partial<R>)} />;
  };

function useDownload() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async (doc: BizDoc, filename: string) => {
    setBusy(true);
    setError("");
    try {
      const bytes = await bizDocPdf(doc);
      downloadFile({ name: filename, bytes, type: "application/pdf" });
    } catch (e) {
      setError((e as Error).message || "The PDF couldn't be made.");
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}

function Actions({ onPdf, busy, error, label }: { onPdf: () => void; busy: boolean; error: string; label: string }) {
  return (
    <div className="space-y-2">
      <button type="button" className="btn btn-primary w-full" onClick={onPdf} disabled={busy}>
        {busy ? "Making the PDF…" : label}
      </button>
      {error && <ErrorNote>{error}</ErrorNote>}
      <p className="text-[12px] text-fg-subtle">Made on this device. Your own details are remembered here for next time.</p>
    </div>
  );
}

const fileSafe = (s: string) => s.replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "") || "document";

// ── Packing slip ────────────────────────────────────────────────────────

function PackingSlip() {
  const [from, setFrom] = useSaved("fo:packing-from", { name: "", address: "" });
  const [shipTo, setShipTo] = useState("");
  const [meta, setMeta] = useState({ number: "PS-0001", order: "", date: today(), carrier: "", tracking: "", packages: 1, notes: "" });
  const [items, setItems] = useState<PackItem[]>([{ sku: "", description: "", ordered: 1, shipped: 1 }]);
  const t = packingTotals(items);
  const { busy, error, run } = useDownload();
  const blank = (): PackItem => ({ sku: "", description: "", ordered: 1, shipped: 1 });

  const pdf = () =>
    run(
      {
        title: "PACKING SLIP",
        issuer: from.name || "Your business",
        issuerLines: lines(from.address),
        meta: [["Slip no.", meta.number], ["Date", fmtDate(meta.date)], ...(meta.order ? ([["Order no.", meta.order]] as [string, string][]) : []), ...(meta.carrier ? ([["Carrier", meta.carrier]] as [string, string][]) : []), ...(meta.tracking ? ([["Tracking", meta.tracking]] as [string, string][]) : [])],
        parties: [{ heading: "Ship to", lines: lines(shipTo) }],
        columns: [
          { label: "#", width: 0.06, align: "center" },
          { label: "SKU", width: 0.16 },
          { label: "Item", width: 0.4 },
          { label: "Ordered", width: 0.12, align: "right" },
          { label: "Shipped", width: 0.12, align: "right" },
          { label: "Back-ordered", width: 0.14, align: "right" },
        ],
        rows: items.filter((i) => i.description.trim() || i.sku.trim()).map((i, k) => [String(k + 1), i.sku, i.description, String(num(i.ordered)), String(num(i.shipped)), String(Math.max(0, num(i.ordered) - num(i.shipped)))]),
        totals: [["Items shipped", String(t.shipped)], ...(t.backordered ? ([["Back-ordered", String(t.backordered)]] as [string, string][]) : []), ["Packages", String(meta.packages)], ...(t.weight ? ([["Total weight", `${t.weight} kg`]] as [string, string][]) : [])],
        notes: meta.notes ? [{ heading: "Notes", text: meta.notes }] : [],
        signatures: ["Packed by", "Received by"],
        footer: "This is a packing slip, not an invoice. No payment is due on it.",
        author: from.name,
      },
      `packing-slip-${fileSafe(meta.number)}.pdf`,
    );

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="space-y-4">
        <div className="grid gap-4 md:grid-cols-2">
          <Panel title="From" bodyClassName="space-y-3">
            <TextInput label="Business name" value={from.name} onChange={(name) => setFrom({ ...from, name })} autoComplete="organization" />
            <TextArea label="Address and contact" value={from.address} onChange={(address) => setFrom({ ...from, address })} rows={3} />
          </Panel>
          <Panel title="Ship to" bodyClassName="space-y-3">
            <TextArea label="Name and address" value={shipTo} onChange={setShipTo} rows={5} placeholder={"Customer name\nStreet\nCity, PIN\nPhone"} />
          </Panel>
        </div>
        <Panel title="Items">
          <RowsEditor
            rows={items}
            setRows={setItems}
            blank={blank}
            addLabel="Add item"
            cols={[
              { label: "SKU", className: "w-[16%]", render: textCell<PackItem>("sku", "SKU") },
              { label: "Item", render: textCell<PackItem>("description", "Item", "Item name and size or colour") },
              { label: "Ordered", className: "w-[12%]", render: numCell<PackItem>("ordered", "Ordered", "1") },
              { label: "Shipped", className: "w-[12%]", render: numCell<PackItem>("shipped", "Shipped", "1") },
              { label: "Kg each", className: "w-[12%]", render: numCell<PackItem>("weight", "Weight of one, kg") },
            ]}
          />
        </Panel>
      </div>
      <div className="space-y-4">
        <Panel title="Shipment" bodyClassName="space-y-3">
          <TextInput label="Slip number" value={meta.number} onChange={(number) => setMeta({ ...meta, number })} />
          <TextInput label="Order number" value={meta.order} onChange={(order) => setMeta({ ...meta, order })} />
          <TextInput label="Date" type="date" value={meta.date} onChange={(date) => setMeta({ ...meta, date })} />
          <TextInput label="Carrier" value={meta.carrier} onChange={(carrier) => setMeta({ ...meta, carrier })} placeholder="Delhivery, Blue Dart, DHL…" />
          <TextInput label="Tracking number" value={meta.tracking} onChange={(tracking) => setMeta({ ...meta, tracking })} />
          <NumberField label="Packages" value={meta.packages} onChange={(packages) => setMeta({ ...meta, packages })} min={1} step={1} />
          <TextArea label="Notes" value={meta.notes} onChange={(notes) => setMeta({ ...meta, notes })} rows={2} placeholder="Handle with care. Returns within 7 days." />
        </Panel>
        <StatGrid items={[{ label: "Lines", value: t.lines }, { label: "Shipped", value: t.shipped, strong: true }, { label: "Back-ordered", value: t.backordered }, { label: "Weight", value: t.weight ? `${t.weight} kg` : "–" }]} />
        <Actions onPdf={pdf} busy={busy} error={error} label="Download packing slip PDF" />
      </div>
    </div>
  );
}

// ── Expense report ──────────────────────────────────────────────────────

function ExpenseReport() {
  const [who, setWho] = useSaved("fo:expense-who", { name: "", employeeId: "", department: "", company: "", manager: "", currency: "INR" as CurrencyCode });
  const [meta, setMeta] = useState({ number: "EXP-0001", purpose: "", from: today(), to: today(), advance: 0, notes: "" });
  const [items, setItems] = useState<Expense[]>([{ date: today(), category: "Travel", description: "", amount: 0, receipt: true }]);
  const cur = currency(who.currency);
  const t = useMemo(() => expenseTotals(items, meta.advance), [items, meta.advance]);
  const { busy, error, run } = useDownload();
  const m = (v: number) => `${cur.pdf} ${money(v, who.currency)}`;

  const pdf = () =>
    run(
      {
        title: "EXPENSE REPORT",
        issuer: who.name || "Employee name",
        issuerLines: [who.employeeId && `Employee ID: ${who.employeeId}`, who.department && `Department: ${who.department}`, who.company].filter(Boolean) as string[],
        meta: [["Report no.", meta.number], ["Period", `${fmtDate(meta.from)} – ${fmtDate(meta.to)}`], ["Submitted", fmtDate(today())], ...(who.manager ? ([["Approver", who.manager]] as [string, string][]) : [])],
        parties: meta.purpose ? [{ heading: "Purpose", lines: lines(meta.purpose) }] : [],
        columns: [
          { label: "Date", width: 0.14 },
          { label: "Category", width: 0.18 },
          { label: "Description", width: 0.38 },
          { label: "Receipt", width: 0.12, align: "center" },
          { label: `Amount (${cur.code})`, width: 0.18, align: "right" },
        ],
        rows: items.filter((e) => num(e.amount) > 0).map((e) => [fmtDate(e.date), e.category, `${e.description}${e.companyPaid ? " (company paid)" : ""}`, e.receipt ? "Yes" : "No", money(num(e.amount), who.currency)]),
        totals: [["Total spent", m(t.total)], ...(t.companyPaid ? ([["Paid by company", `- ${m(t.companyPaid)}`]] as [string, string][]) : []), ...(t.advance ? ([["Less advance", `- ${m(t.advance)}`]] as [string, string][]) : []), [t.due < 0 ? "To return to company" : "Amount to reimburse", m(Math.abs(t.due))]],
        grand: true,
        notes: [{ heading: "By category", text: t.byCategory.map(([c, v]) => `${c}: ${m(v)}`).join("   ·   ") }, ...(t.missingReceipts ? [{ heading: "Receipts", text: `${t.missingReceipts} item${t.missingReceipts === 1 ? " has" : "s have"} no receipt.` }] : []), ...(meta.notes ? [{ heading: "Notes", text: meta.notes }] : [])],
        signatures: ["Employee", "Approved by"],
        author: who.name,
      },
      `expense-report-${fileSafe(meta.number)}.pdf`,
    );

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="space-y-4">
        <Panel title="Expenses">
          <RowsEditor
            rows={items}
            setRows={setItems}
            blank={(): Expense => ({ date: items.at(-1)?.date ?? today(), category: "Meals", description: "", amount: 0, receipt: true })}
            addLabel="Add expense"
            cols={[
              { label: "Date", className: "w-[17%]", render: textCell<Expense>("date", "Date", "", "date") },
              {
                label: "Category",
                className: "w-[19%]",
                render: (r, set) => (
                  <select aria-label="Category" className={cell} value={r.category} onChange={(e) => set({ category: e.target.value })}>
                    {EXPENSE_CATEGORIES.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                ),
              },
              { label: "Description", render: textCell<Expense>("description", "Description", "Taxi to client office") },
              { label: `Amount (${cur.symbol})`, className: "w-[15%]", render: numCell<Expense>("amount", "Amount") },
              {
                label: "Receipt",
                className: "w-[8%] text-center",
                render: (r, set) => <input aria-label="Has a receipt" type="checkbox" className="h-4 w-4 accent-brand-500" checked={r.receipt} onChange={(e) => set({ receipt: e.target.checked })} />,
              },
              {
                label: "Co. paid",
                className: "w-[8%] text-center",
                render: (r, set) => <input aria-label="Paid by the company" type="checkbox" className="h-4 w-4 accent-brand-500" checked={!!r.companyPaid} onChange={(e) => set({ companyPaid: e.target.checked })} />,
              },
            ]}
          />
        </Panel>
        <div className="grid gap-4 md:grid-cols-2">
          <Panel title="Employee" bodyClassName="space-y-3">
            <TextInput label="Name" value={who.name} onChange={(name) => setWho({ ...who, name })} autoComplete="name" />
            <TextInput label="Employee ID" value={who.employeeId} onChange={(employeeId) => setWho({ ...who, employeeId })} />
            <TextInput label="Department" value={who.department} onChange={(department) => setWho({ ...who, department })} />
            <TextInput label="Company" value={who.company} onChange={(company) => setWho({ ...who, company })} autoComplete="organization" />
            <TextInput label="Approver" value={who.manager} onChange={(manager) => setWho({ ...who, manager })} />
          </Panel>
          <Panel title="Report" bodyClassName="space-y-3">
            <TextInput label="Report number" value={meta.number} onChange={(number) => setMeta({ ...meta, number })} />
            <TextArea label="Purpose" value={meta.purpose} onChange={(purpose) => setMeta({ ...meta, purpose })} rows={2} placeholder="Client visit to Pune, 3–5 March" />
            <div className="grid grid-cols-2 gap-3">
              <TextInput label="From" type="date" value={meta.from} onChange={(from) => setMeta({ ...meta, from })} />
              <TextInput label="To" type="date" value={meta.to} onChange={(to) => setMeta({ ...meta, to })} />
            </div>
            <Select label="Currency" value={who.currency} onChange={(c) => setWho({ ...who, currency: c })} options={CURRENCIES.map((c) => ({ value: c.code, label: `${c.code} (${c.symbol})` }))} />
            <NumberField label="Advance received" value={meta.advance} onChange={(advance) => setMeta({ ...meta, advance })} min={0} />
            <TextArea label="Notes" value={meta.notes} onChange={(notes) => setMeta({ ...meta, notes })} rows={2} />
          </Panel>
        </div>
      </div>
      <div className="space-y-4">
        <StatGrid items={[{ label: "Total spent", value: `${cur.symbol}${money(t.total, who.currency)}` }, { label: t.due < 0 ? "To return" : "To reimburse", value: `${cur.symbol}${money(Math.abs(t.due), who.currency)}`, strong: true }, { label: "Expenses", value: t.count }, { label: "No receipt", value: t.missingReceipts }]} />
        {t.byCategory.length > 0 && (
          <Panel title="By category" bodyClassName="py-1">
            <table className="w-full text-[13px]">
              <tbody>
                {t.byCategory.map(([c, v]) => (
                  <tr key={c} className="border-b border-line last:border-0">
                    <td className="py-1.5 text-fg">{c}</td>
                    <td className="py-1.5 text-right tabular-nums text-fg-muted">
                      {cur.symbol}
                      {money(v, who.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        )}
        <Actions onPdf={pdf} busy={busy} error={error} label="Download expense report PDF" />
      </div>
    </div>
  );
}

// ── Timesheet invoice ───────────────────────────────────────────────────

function InvoiceHours() {
  const [me, setMe] = useSaved("fo:hours-me", { name: "", details: "", payment: "", currency: "INR" as CurrencyCode, rate: 1500, taxLabel: "GST", taxRate: 0 });
  const [client, setClient] = useState("");
  const [meta, setMeta] = useState({ number: "INV-0001", date: today(), due: "", project: "", discount: 0, notes: "" });
  const [step, setStep] = useState<0 | 0.25 | 0.5 | 1>(0.25);
  const [rounding, setRounding] = useState<"nearest" | "up">("nearest");
  const [useClock, setUseClock] = useState(true);
  const [entries, setEntries] = useState<TimeEntry[]>([{ date: today(), task: "", start: "09:30", end: "13:00", breakMin: 0 }]);
  const cur = currency(me.currency);
  const t = useMemo(() => timesheetTotals(entries, { rate: me.rate, step, rounding, taxRate: me.taxRate, taxLabel: me.taxLabel, discount: meta.discount }), [entries, me.rate, step, rounding, me.taxRate, me.taxLabel, meta.discount]);
  const { busy, error, run } = useDownload();
  const m = (v: number) => `${cur.pdf} ${money(v, me.currency)}`;

  const pdf = () =>
    run(
      {
        title: "INVOICE",
        issuer: me.name || "Your name or business",
        issuerLines: lines(me.details),
        meta: [["Invoice no.", meta.number], ["Date", fmtDate(meta.date)], ...(meta.due ? ([["Due", fmtDate(meta.due)]] as [string, string][]) : []), ...(meta.project ? ([["Project", meta.project]] as [string, string][]) : [])],
        parties: [{ heading: "Bill to", lines: lines(client) }],
        columns: [
          { label: "Date", width: 0.14 },
          { label: "Work done", width: 0.4 },
          { label: "Time", width: 0.14, align: "right" },
          { label: `Rate (${cur.code}/h)`, width: 0.15, align: "right" },
          { label: `Amount (${cur.code})`, width: 0.17, align: "right" },
        ],
        rows: t.lines.map((l) => [fmtDate(l.date), `${l.task}${useClock && l.start && l.end ? ` (${l.start}–${l.end}${l.breakMin ? `, ${l.breakMin} min break` : ""})` : ""}`, `${l.hours} h`, money(l.rate, me.currency), money(l.amount, me.currency)]),
        totals: [["Total hours", `${t.hours} h (${hm(t.hours)})`], ["Subtotal", m(t.subtotal)], ...(t.discount ? ([["Discount", `- ${m(t.discount)}`]] as [string, string][]) : []), ...(me.taxRate ? ([[`${me.taxLabel || "Tax"} ${me.taxRate}%`, m(t.tax)]] as [string, string][]) : []), ["Total due", m(t.total)]],
        grand: true,
        notes: [...(me.payment ? [{ heading: "Payment details", text: me.payment }] : []), ...(meta.notes ? [{ heading: "Notes", text: meta.notes }] : []), ...(step ? [{ heading: "Rounding", text: `Time is rounded ${rounding === "up" ? "up" : "to the nearest"} ${step === 0.25 ? "15 minutes" : step === 0.5 ? "30 minutes" : "hour"} per entry.` }] : [])],
        footer: "Thank you for your business.",
        author: me.name,
      },
      `invoice-${fileSafe(meta.number)}.pdf`,
    );

  const timeCols: Col<TimeEntry>[] = useClock
    ? [
        { label: "Start", className: "w-[12%]", render: textCell<TimeEntry>("start", "Start time", "09:00", "time") },
        { label: "End", className: "w-[12%]", render: textCell<TimeEntry>("end", "End time", "17:30", "time") },
        { label: "Break (min)", className: "w-[10%]", render: numCell<TimeEntry>("breakMin", "Break in minutes", "5") },
      ]
    : [{ label: "Hours", className: "w-[12%]", render: numCell<TimeEntry>("hours", "Hours", "0.25") }];

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="space-y-4">
        <Panel title="Time" actions={<Segmented label="Enter time as" value={useClock ? "clock" : "hours"} onChange={(v) => setUseClock(v === "clock")} options={[{ value: "clock", label: "Start and end" }, { value: "hours", label: "Hours" }]} />}>
          <RowsEditor
            rows={entries}
            setRows={setEntries}
            blank={(): TimeEntry => ({ date: entries.at(-1)?.date ?? today(), task: "", start: "", end: "", breakMin: 0 })}
            addLabel="Add entry"
            cols={[
              { label: "Date", className: "w-[16%]", render: textCell<TimeEntry>("date", "Date", "", "date") },
              { label: "Work done", render: textCell<TimeEntry>("task", "Work done", "Homepage design, revisions") },
              ...timeCols,
              { label: "= Hours", className: "w-[8%] text-right", render: (r) => <span className="block pr-1 text-[13px] tabular-nums text-fg-muted">{hm(useClock ? entryHours(r) : num(r.hours))}</span> },
              { label: "Own rate", className: "w-[11%]", render: numCell<TimeEntry>("rate", "Rate for this line (optional)") },
            ]}
          />
        </Panel>
        <div className="grid gap-4 md:grid-cols-2">
          <Panel title="From" bodyClassName="space-y-3">
            <TextInput label="Your name or business" value={me.name} onChange={(name) => setMe({ ...me, name })} autoComplete="organization" />
            <TextArea label="Address, email, GSTIN" value={me.details} onChange={(details) => setMe({ ...me, details })} rows={3} />
            <TextArea label="Payment details" value={me.payment} onChange={(payment) => setMe({ ...me, payment })} rows={3} placeholder={"Bank, account number, IFSC\nor UPI ID"} />
          </Panel>
          <Panel title="Bill to" bodyClassName="space-y-3">
            <TextArea label="Client name and address" value={client} onChange={setClient} rows={4} />
            <TextInput label="Project" value={meta.project} onChange={(project) => setMeta({ ...meta, project })} />
            <TextArea label="Notes" value={meta.notes} onChange={(notes) => setMeta({ ...meta, notes })} rows={2} placeholder="Payment within 15 days." />
          </Panel>
        </div>
      </div>
      <div className="space-y-4">
        <Panel title="Invoice" bodyClassName="space-y-3">
          <TextInput label="Invoice number" value={meta.number} onChange={(number) => setMeta({ ...meta, number })} />
          <div className="grid grid-cols-2 gap-3">
            <TextInput label="Date" type="date" value={meta.date} onChange={(date) => setMeta({ ...meta, date })} />
            <TextInput label="Due" type="date" value={meta.due} onChange={(due) => setMeta({ ...meta, due })} />
          </div>
          <Select label="Currency" value={me.currency} onChange={(c) => setMe({ ...me, currency: c })} options={CURRENCIES.map((c) => ({ value: c.code, label: `${c.code} (${c.symbol})` }))} />
          <NumberField label="Hourly rate" value={me.rate} onChange={(rate) => setMe({ ...me, rate })} min={0} suffix={`${cur.symbol}/h`} />
          <Segmented label="Round each entry to" value={step} onChange={setStep} options={[{ value: 0, label: "Exact" }, { value: 0.25, label: "15 min" }, { value: 0.5, label: "30 min" }, { value: 1, label: "1 h" }]} />
          {step > 0 && <Toggle label="Always round up" checked={rounding === "up"} onChange={(v) => setRounding(v ? "up" : "nearest")} />}
          <div className="grid grid-cols-2 gap-3">
            <TextInput label="Tax name" value={me.taxLabel} onChange={(taxLabel) => setMe({ ...me, taxLabel })} />
            <NumberField label="Tax rate" value={me.taxRate} onChange={(taxRate) => setMe({ ...me, taxRate })} min={0} max={100} suffix="%" />
          </div>
          <NumberField label="Discount" value={meta.discount} onChange={(discount) => setMeta({ ...meta, discount })} min={0} suffix={cur.symbol} />
        </Panel>
        <StatGrid items={[{ label: "Hours", value: `${t.hours} h`, hint: hm(t.hours) }, { label: "Total due", value: `${cur.symbol}${money(t.total, me.currency)}`, strong: true }]} />
        <Actions onPdf={pdf} busy={busy} error={error} label="Download invoice PDF" />
      </div>
    </div>
  );
}

export default function BizDocTools({ tool }: { tool: ToolDef }) {
  switch (tool.slug) {
    case "packing-slip":
      return <PackingSlip />;
    case "expense-report":
      return <ExpenseReport />;
    case "invoice-hours":
      return <InvoiceHours />;
    default:
      return null;
  }
}
